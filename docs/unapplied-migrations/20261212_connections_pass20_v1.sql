-- STAGED ONLY for #20 pass 1. Apply after all existing migrations.
-- No rows are backfilled or deleted. Connection status and billing are unchanged.

-- Current Base is $20; the existing approved $15 grandfathered Base remains valid.
-- Course/combined invoice totals are not inferred to be Base payments.
DO $migration$
DECLARE definition text := pg_get_functiondef('public.provider_verification_evidence_internal(uuid)'::regprocedure);
BEGIN
  IF strpos(definition, 's.membership_paid_cents >= 1500') = 0 THEN
    RAISE EXCEPTION 'Expected current qualifying-membership guard not found; no change applied';
  END IF;
  definition := replace(definition, 's.membership_paid_cents >= 1500', 's.membership_paid_cents IN (1500,2000)');
  EXECUTE definition;
END
$migration$;

-- Accepted business contacts and verified linked drivers may see the earned tier,
-- without receiving the provider's private pause reason or evidence details.
CREATE OR REPLACE FUNCTION public.provider_tier_visible(_target uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.network_workspace_access(_target,false)
    OR EXISTS(
      SELECT 1 FROM public.account_business_connections c
      WHERE c.active AND _target IN (c.workspace_a,c.workspace_b)
        AND public.can_manage_account_connections(CASE WHEN c.workspace_a=_target THEN c.workspace_b ELSE c.workspace_a END)
    )
    OR EXISTS(
      SELECT 1 FROM public.driver_account_links l
      JOIN public.drivers d ON d.id=l.driver_id AND d.user_id=auth.uid()
      WHERE l.workspace_id=_target AND l.user_id=auth.uid() AND l.status='connected'
    )
$$;
REVOKE ALL ON FUNCTION public.provider_tier_visible(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.provider_tier_visible(uuid) TO authenticated,service_role;
DO $migration$
DECLARE definition text := pg_get_functiondef('public.provider_verification_badges(uuid[])'::regprocedure);
BEGIN
  IF strpos(definition, 'public.network_workspace_access(w.id,false)') = 0 THEN
    RAISE EXCEPTION 'Expected provider badge visibility guard not found; no change applied';
  END IF;
  definition := replace(definition, 'public.network_workspace_access(w.id,false)', 'public.provider_tier_visible(w.id)');
  EXECUTE definition;
END
$migration$;

-- Driver-specific connection identity. W-2 uses the verified active employer link.
-- W-9 additionally requires an accepted active contractor relationship per provider.
CREATE OR REPLACE FUNCTION public.my_driver_connections()
RETURNS TABLE(
  driver_id uuid, provider_workspace_id uuid, provider_name text,
  employment_type text, link_id uuid, status text, basis text,
  contractor_workspace_id uuid
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT d.id,w.id,coalesce(w.display_name,w.legal_business_name)::text,
    d.employment_type,l.id,
    CASE WHEN d.employment_type='independent_contractor' AND cw.workspace_id IS NULL
      THEN 'connection_required' ELSE 'active' END,
    CASE WHEN d.employment_type='independent_contractor'
      THEN 'W-9 accepted provider connection required'
      ELSE 'W-2 verified employer link' END,
    cw.workspace_id
  FROM public.driver_account_links l
  JOIN public.drivers d ON d.id=l.driver_id AND d.user_id=auth.uid()
  JOIN public.workspaces w ON w.id=l.workspace_id AND w.status='active' AND NOT w.is_test_account
  LEFT JOIN LATERAL (
    SELECT cm.workspace_id FROM public.workspace_members cm
    JOIN public.workspaces c ON c.id=cm.workspace_id
      AND c.account_type='provider' AND c.provider_subtype='independent_contractor'
      AND c.status='active' AND NOT c.is_test_account
    WHERE cm.user_id=auth.uid() AND cm.role IN ('owner','admin') AND cm.removed_at IS NULL
      AND EXISTS(
        SELECT 1 FROM public.account_business_connections bc
        WHERE bc.active AND bc.relationship_kind='contractor'
          AND least(bc.workspace_a,bc.workspace_b)=least(w.id,cm.workspace_id)
          AND greatest(bc.workspace_a,bc.workspace_b)=greatest(w.id,cm.workspace_id)
      )
    ORDER BY cm.created_at LIMIT 1
  ) cw ON d.employment_type='independent_contractor'
  WHERE l.status='connected' AND l.user_id=auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_driver_connections() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_connections() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_driver_connection_invitations()
RETURNS TABLE(id uuid,provider_workspace_id uuid,provider_name text,driver_name text,invited_at timestamptz,employment_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT l.id,w.id,coalesce(w.display_name,w.legal_business_name)::text,
    (d.first_name||' '||coalesce(d.last_name,''))::text,l.invited_at,d.employment_type
  FROM public.driver_account_links l
  JOIN public.drivers d ON d.id=l.driver_id
  JOIN public.workspaces w ON w.id=l.workspace_id AND w.status='active' AND NOT w.is_test_account
  WHERE l.status='pending' AND auth.uid() IS NOT NULL AND public.driver_verified_identity_matches(d)
    AND (d.user_id IS NULL OR d.user_id=auth.uid())
    AND NOT EXISTS(SELECT 1 FROM public.driver_account_links c WHERE c.workspace_id=l.workspace_id AND c.user_id=auth.uid() AND c.status='connected')
$$;
REVOKE ALL ON FUNCTION public.my_driver_connection_invitations() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_connection_invitations() TO authenticated;

-- Scoped administrator read: no personal recipient email, token or private evidence.
CREATE OR REPLACE FUNCTION public.admin_account_connections(_ws uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; names jsonb; connections jsonb; sent jsonb; incoming jsonb; account_type text;
BEGIN
  IF NOT public.admin_can('people','read') OR NOT public.admin_can_account(_ws) THEN
    RAISE EXCEPTION 'Scoped administrator connection permission required';
  END IF;
  SELECT w.account_type INTO account_type FROM public.workspaces w WHERE w.id=_ws AND NOT w.is_test_account;
  IF account_type IS NULL THEN RAISE EXCEPTION 'Account unavailable'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.created_at DESC),'[]'::jsonb) INTO connections
    FROM public.account_business_connections c
    WHERE c.relationship_kind='business' AND _ws IN (c.workspace_a,c.workspace_b);
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'mfn_id',i.mfn_id,'inviter_workspace_id',i.inviter_workspace_id,'recipient_workspace_id',i.recipient_workspace_id,
    'intended_type',i.intended_type,'intended_account_type',i.intended_account_type,'status',i.status,'expires_at',i.expires_at,
    'created_at',i.created_at,'updated_at',i.updated_at,'generation',i.generation,'delivery_status',i.delivery_status,'relationship_kind',i.relationship_kind
  ) ORDER BY i.created_at DESC),'[]'::jsonb) INTO sent
    FROM public.account_connection_invitations i
    WHERE i.relationship_kind='business' AND i.inviter_workspace_id=_ws;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'mfn_id',i.mfn_id,'inviter_workspace_id',i.inviter_workspace_id,'recipient_workspace_id',i.recipient_workspace_id,
    'intended_type',i.intended_type,'intended_account_type',i.intended_account_type,'status',i.status,'expires_at',i.expires_at,
    'created_at',i.created_at,'updated_at',i.updated_at,'generation',i.generation,'delivery_status',i.delivery_status,'relationship_kind',i.relationship_kind
  ) ORDER BY i.created_at DESC),'[]'::jsonb) INTO incoming
    FROM public.account_connection_invitations i
    WHERE i.relationship_kind='business' AND i.recipient_workspace_id=_ws;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'display_name',w.display_name,'mfn_id',w.mfn_id,'account_type',w.account_type)),'[]'::jsonb) INTO names
    FROM public.workspaces w WHERE w.id IN (
      SELECT c.workspace_a FROM public.account_business_connections c WHERE c.relationship_kind='business' AND _ws IN (c.workspace_a,c.workspace_b)
      UNION SELECT c.workspace_b FROM public.account_business_connections c WHERE c.relationship_kind='business' AND _ws IN (c.workspace_a,c.workspace_b)
      UNION SELECT i.inviter_workspace_id FROM public.account_connection_invitations i WHERE i.relationship_kind='business' AND _ws IN (i.inviter_workspace_id,i.recipient_workspace_id)
      UNION SELECT i.recipient_workspace_id FROM public.account_connection_invitations i WHERE i.relationship_kind='business' AND i.recipient_workspace_id IS NOT NULL AND _ws IN (i.inviter_workspace_id,i.recipient_workspace_id)
    );
  RETURN jsonb_build_object('preferences',null,'connections',connections,'sent',sent,'incoming',incoming,'names',names,'accountType',account_type);
END $$;
REVOKE ALL ON FUNCTION public.admin_account_connections(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_account_connections(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_search_connection_businesses(_ws uuid,_mode text,_value text)
RETURNS TABLE(workspace_id uuid,business_name text,mfn_id text,business_type text,location text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.admin_can('people','read') OR NOT public.admin_can_account(_ws)
    OR _mode<>'name' OR length(_value)<2 OR length(_value)>254 THEN
    RAISE EXCEPTION 'Business search unavailable';
  END IF;
  RETURN QUERY SELECT p.workspace_id,p.business_name,p.mfn_id,'provider'::text,array_to_string(p.cities,', ')
    FROM public.list_network_providers() p
    WHERE p.workspace_id<>_ws AND p.business_name ILIKE '%'||_value||'%'
    ORDER BY p.business_name LIMIT 20;
END $$;
REVOKE ALL ON FUNCTION public.admin_search_connection_businesses(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_search_connection_businesses(uuid,text,text) TO authenticated;

-- Administrator actions are recorded as administrator actions. No business session,
-- outbound delivery, membership or record permission is created.
CREATE OR REPLACE FUNCTION public.admin_connection_action(_ws uuid,_action text,_id uuid,_target uuid,_confirmed boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.account_connection_invitations; rid uuid; recipient text; kind text; person text; account text;
BEGIN
  IF NOT coalesce(_confirmed,false) OR NOT public.admin_can('people','manage') OR NOT public.admin_can_account(_ws)
    OR _action NOT IN ('request','accept','decline','cancel','disconnect') THEN
    RAISE EXCEPTION 'Scoped administrator connection permission required';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_ws AND w.status='active' AND NOT w.is_test_account) THEN
    RAISE EXCEPTION 'Active account required';
  END IF;
  SELECT mfn_id INTO person FROM public.user_profiles WHERE user_id=auth.uid();
  SELECT mfn_id INTO account FROM public.workspaces WHERE id=_ws;
  PERFORM pg_advisory_xact_lock(hashtextextended(_ws::text,0));
  IF _action='request' THEN
    IF _target IS NULL OR _target=_ws OR NOT EXISTS(SELECT 1 FROM public.search_business_identities('signed_in','') b WHERE b.workspace_id=_target) THEN
      RAISE EXCEPTION 'Public business unavailable';
    END IF;
    IF EXISTS(SELECT 1 FROM public.account_business_connections c WHERE c.active AND c.relationship_kind='business'
      AND least(c.workspace_a,c.workspace_b)=least(_ws,_target) AND greatest(c.workspace_a,c.workspace_b)=greatest(_ws,_target)) THEN
      RAISE EXCEPTION 'Connection already active';
    END IF;
    SELECT x.id INTO rid FROM public.account_connection_invitations x
      WHERE x.inviter_workspace_id=_ws AND x.recipient_workspace_id=_target AND x.relationship_kind='business'
        AND x.status='pending' AND x.expires_at>now() ORDER BY x.created_at DESC LIMIT 1;
    IF rid IS NOT NULL THEN RETURN rid; END IF;
    IF (SELECT count(*) FROM public.account_connection_invitations x WHERE x.inviter_workspace_id=_ws AND x.created_at>now()-interval '1 hour')>=10 THEN
      RAISE EXCEPTION 'Please wait before requesting more connections';
    END IF;
    SELECT lower(u.email),CASE WHEN w.account_type='provider' THEN 'provider' ELSE 'facility' END INTO recipient,kind
      FROM public.workspace_members m JOIN auth.users u ON u.id=m.user_id
      JOIN public.workspaces w ON w.id=m.workspace_id
      JOIN public.user_profiles p ON p.user_id=m.user_id
      WHERE m.workspace_id=_target AND m.role='owner' AND NOT m.is_contractor AND m.removed_at IS NULL
        AND u.email_confirmed_at IS NOT NULL AND p.status='active' AND NOT p.is_test_account AND p.deleted_at IS NULL
      ORDER BY m.created_at LIMIT 1;
    IF recipient IS NULL THEN RAISE EXCEPTION 'Recipient account unavailable'; END IF;
    INSERT INTO public.account_connection_invitations(
      inviter_workspace_id,recipient_workspace_id,recipient_email,intended_type,intended_account_type,
      token_hash,expires_at,created_by,person_mfn_id,workspace_mfn_id,delivery_status,relationship_kind
    ) VALUES(
      _ws,_target,recipient,kind,kind,encode(extensions.digest(extensions.gen_random_bytes(32),'sha256'),'hex'),
      now()+interval '7 days',auth.uid(),person,account,'not_sent','business'
    ) RETURNING id INTO rid;
  ELSE
    IF _action='disconnect' THEN
      UPDATE public.account_business_connections SET active=false,updated_at=now()
        WHERE id=_id AND relationship_kind='business' AND active AND _ws IN (workspace_a,workspace_b)
        RETURNING invitation_id INTO rid;
      IF rid IS NULL THEN RAISE EXCEPTION 'Active connection unavailable'; END IF;
    ELSE
      SELECT * INTO inv FROM public.account_connection_invitations WHERE id=_id AND relationship_kind='business' FOR UPDATE;
      IF inv.id IS NULL OR inv.status<>'pending' OR inv.expires_at<=now() THEN RAISE EXCEPTION 'Pending request unavailable'; END IF;
      rid:=inv.id;
      IF _action='cancel' THEN
        IF inv.inviter_workspace_id<>_ws THEN RAISE EXCEPTION 'Outgoing request unavailable'; END IF;
        UPDATE public.account_connection_invitations SET status='canceled',token_hash=repeat('0',64),updated_at=now() WHERE id=inv.id;
      ELSIF _action IN ('accept','decline') THEN
        IF inv.recipient_workspace_id<>_ws OR NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=inv.inviter_workspace_id AND w.status='active' AND NOT w.is_test_account) THEN
          RAISE EXCEPTION 'Incoming request unavailable';
        END IF;
        UPDATE public.account_connection_invitations SET status=CASE WHEN _action='accept' THEN 'accepted' ELSE 'declined' END,token_hash=repeat('0',64),updated_at=now() WHERE id=inv.id;
        IF _action='accept' THEN
          INSERT INTO public.account_business_connections(workspace_a,workspace_b,invitation_id,accepted_by,person_mfn_id,relationship_kind)
            VALUES(least(_ws,inv.inviter_workspace_id),greatest(_ws,inv.inviter_workspace_id),inv.id,auth.uid(),person,'business')
            ON CONFLICT(workspace_a,workspace_b) DO UPDATE SET active=true,invitation_id=EXCLUDED.invitation_id,accepted_by=auth.uid(),person_mfn_id=EXCLUDED.person_mfn_id,relationship_kind='business',updated_at=now();
        END IF;
      ELSE RAISE EXCEPTION 'Invalid connection action'; END IF;
    END IF;
  END IF;
  INSERT INTO public.account_relationship_events(workspace_id,record_id,action,actor_id,person_mfn_id,workspace_mfn_id,details)
    VALUES(_ws,rid,'admin_connection_'||_action,auth.uid(),person,account,jsonb_build_object('target',_target,'delivery','off'));
  RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.admin_connection_action(uuid,text,uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_connection_action(uuid,text,uuid,uuid,boolean) TO authenticated;

COMMENT ON FUNCTION public.my_driver_connections() IS 'Verified driver-owned links only. W-2 employer links are automatic; W-9 requires a separate active accepted contractor connection per provider.';
COMMENT ON FUNCTION public.admin_connection_action(uuid,text,uuid,uuid,boolean) IS 'Scoped administrator connection actions with administrator audit attribution. No delivery, membership or unrelated record access.';
