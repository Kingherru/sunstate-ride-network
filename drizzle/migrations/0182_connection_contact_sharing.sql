-- Pass 2A: private, per-side contact sharing between connected accounts.
-- Defaults start off; existing connections and existing choices are not changed or backfilled.
ALTER TABLE public.account_relationship_preferences
  ADD COLUMN default_share_email boolean NOT NULL DEFAULT false,
  ADD COLUMN default_share_phone boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.account_relationship_preferences.default_share_email IS 'Applies only to connections accepted after it is set; never a public directory or discovery switch.';
COMMENT ON COLUMN public.account_relationship_preferences.default_share_phone IS 'Applies only to connections accepted after it is set; never a public directory or discovery switch.';

CREATE TABLE public.connection_contact_sharing (
  connection_id uuid NOT NULL REFERENCES public.account_business_connections(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
  share_email boolean NOT NULL DEFAULT false,
  share_phone boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'default' CHECK (source IN ('default','explicit')),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (connection_id, workspace_id)
);
GRANT ALL ON public.connection_contact_sharing TO service_role;
REVOKE ALL ON public.connection_contact_sharing FROM PUBLIC,anon,authenticated;
ALTER TABLE public.connection_contact_sharing ENABLE ROW LEVEL SECURITY;
CREATE INDEX connection_contact_sharing_workspace ON public.connection_contact_sharing(workspace_id);
COMMENT ON TABLE public.connection_contact_sharing IS 'What one side of a connection shares with the other. Read and written only through the connection sharing functions.';

-- A newly accepted (or re-accepted) connection takes each side's current defaults.
-- An explicit per-connection choice is never overwritten.
CREATE FUNCTION public.apply_connection_sharing_defaults() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.active AND (TG_OP='INSERT' OR NOT OLD.active) THEN
    INSERT INTO public.connection_contact_sharing(connection_id,workspace_id,share_email,share_phone,source)
    SELECT NEW.id,s.ws,coalesce(p.default_share_email,false),coalesce(p.default_share_phone,false),'default'
    FROM (VALUES (NEW.workspace_a),(NEW.workspace_b)) s(ws)
    LEFT JOIN public.account_relationship_preferences p ON p.workspace_id=s.ws
    ON CONFLICT (connection_id,workspace_id) DO UPDATE
      SET share_email=EXCLUDED.share_email,share_phone=EXCLUDED.share_phone,updated_at=now()
      WHERE connection_contact_sharing.source='default';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.apply_connection_sharing_defaults() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER connection_sharing_defaults AFTER INSERT OR UPDATE OF active ON public.account_business_connections
  FOR EACH ROW EXECUTE FUNCTION public.apply_connection_sharing_defaults();

CREATE FUNCTION public.set_connection_sharing_defaults(_ws uuid,_email boolean,_phone boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF _email IS NULL OR _phone IS NULL OR NOT public.can_manage_account_connections(_ws) THEN
    RAISE EXCEPTION 'Active account owner or administrator required';
  END IF;
  INSERT INTO public.account_relationship_preferences(workspace_id,default_share_email,default_share_phone,updated_by)
    VALUES(_ws,_email,_phone,auth.uid())
    ON CONFLICT (workspace_id) DO UPDATE SET default_share_email=EXCLUDED.default_share_email,default_share_phone=EXCLUDED.default_share_phone,updated_by=auth.uid(),updated_at=now();
END $$;

CREATE FUNCTION public.set_connection_contact_sharing(_ws uuid,_connection uuid,_email boolean,_phone boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF _email IS NULL OR _phone IS NULL OR NOT public.can_manage_account_connections(_ws) THEN
    RAISE EXCEPTION 'Active account owner or administrator required';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.account_business_connections c WHERE c.id=_connection AND c.active AND _ws IN (c.workspace_a,c.workspace_b)) THEN
    RAISE EXCEPTION 'Active connection required';
  END IF;
  INSERT INTO public.connection_contact_sharing(connection_id,workspace_id,share_email,share_phone,source,updated_by)
    VALUES(_connection,_ws,_email,_phone,'explicit',auth.uid())
    ON CONFLICT (connection_id,workspace_id) DO UPDATE SET share_email=EXCLUDED.share_email,share_phone=EXCLUDED.share_phone,source='explicit',updated_by=auth.uid(),updated_at=now();
END $$;

-- The caller's own choices plus only what each connected account currently shares with the caller.
-- Ended connections disclose nothing.
CREATE FUNCTION public.connection_sharing_view(_ws uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
  IF NOT public.can_manage_account_connections(_ws) THEN
    RAISE EXCEPTION 'Active account owner or administrator required';
  END IF;
  SELECT jsonb_build_object(
    'defaultEmail',coalesce((SELECT p.default_share_email FROM public.account_relationship_preferences p WHERE p.workspace_id=_ws),false),
    'defaultPhone',coalesce((SELECT p.default_share_phone FROM public.account_relationship_preferences p WHERE p.workspace_id=_ws),false),
    'connections',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'connectionId',c.id,'otherWorkspaceId',o.id,
        'shareEmail',coalesce(mine.share_email,false),'sharePhone',coalesce(mine.share_phone,false),
        'theirEmail',CASE WHEN theirs.share_email THEN coalesce(nullif(btrim(n.business_contact_email),''),(
          SELECT lower(u.email) FROM public.workspace_members m JOIN auth.users u ON u.id=m.user_id
          WHERE m.workspace_id=o.id AND m.role='owner' AND m.removed_at IS NULL ORDER BY m.created_at LIMIT 1)) END,
        'theirPhone',CASE WHEN theirs.share_phone THEN coalesce(nullif(btrim(n.business_contact_phone),''),nullif(btrim(o.business_phone),'')) END))
      FROM public.account_business_connections c
      JOIN public.workspaces o ON o.id=CASE WHEN c.workspace_a=_ws THEN c.workspace_b ELSE c.workspace_a END
      LEFT JOIN public.connection_contact_sharing mine ON mine.connection_id=c.id AND mine.workspace_id=_ws
      LEFT JOIN public.connection_contact_sharing theirs ON theirs.connection_id=c.id AND theirs.workspace_id=o.id
      LEFT JOIN public.provider_network_profiles n ON n.workspace_id=o.id
      WHERE c.active AND _ws IN (c.workspace_a,c.workspace_b)),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.set_connection_sharing_defaults(uuid,boolean,boolean),public.set_connection_contact_sharing(uuid,uuid,boolean,boolean),public.connection_sharing_view(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_connection_sharing_defaults(uuid,boolean,boolean),public.set_connection_contact_sharing(uuid,uuid,boolean,boolean),public.connection_sharing_view(uuid) TO authenticated;
