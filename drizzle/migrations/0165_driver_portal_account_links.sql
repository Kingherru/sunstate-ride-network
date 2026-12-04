CREATE TABLE public.driver_account_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  user_id uuid,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','connected','revoked')),
  invited_email text,
  invited_phone text,
  invited_by uuid,
  invited_at timestamptz NOT NULL DEFAULT now(),
  connected_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_reason text
);
CREATE UNIQUE INDEX driver_account_links_one_open ON public.driver_account_links(driver_id) WHERE status IN ('pending','connected');
CREATE UNIQUE INDEX driver_account_links_one_person_per_provider ON public.driver_account_links(workspace_id, user_id) WHERE status='connected';
GRANT SELECT ON public.driver_account_links TO authenticated;
GRANT ALL ON public.driver_account_links TO service_role;
ALTER TABLE public.driver_account_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Provider managers read driver links" ON public.driver_account_links FOR SELECT TO authenticated USING (public.network_workspace_access(workspace_id, true));
CREATE POLICY "Linked driver reads own links" ON public.driver_account_links FOR SELECT TO authenticated USING (user_id = auth.uid());

ALTER TABLE public.trip_schedule_legs ADD COLUMN review_reason text;
COMMENT ON COLUMN public.trip_schedule_legs.review_reason IS 'Advisory flag, e.g. driver_disconnected after a driver account link was removed.';

CREATE OR REPLACE FUNCTION public.driver_verified_identity_matches(_driver public.drivers) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=auth.uid() AND (
    (u.email_confirmed_at IS NOT NULL AND nullif(lower(trim(_driver.email)),'') IS NOT NULL AND lower(u.email)=lower(trim(_driver.email)))
    OR (u.phone_confirmed_at IS NOT NULL AND nullif(regexp_replace(coalesce(_driver.phone,''),'\D','','g'),'') IS NOT NULL AND right(regexp_replace(coalesce(u.phone,''),'\D','','g'),10)=right(regexp_replace(_driver.phone,'\D','','g'),10))))
$$;
REVOKE EXECUTE ON FUNCTION public.driver_verified_identity_matches(public.drivers) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.invite_driver_account(_driver uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.drivers; l public.driver_account_links;
BEGIN
  SELECT * INTO d FROM public.drivers WHERE id=_driver FOR UPDATE;
  IF d.id IS NULL OR d.workspace_id IS NULL OR NOT public.network_workspace_access(d.workspace_id,true) OR NOT public.business_record_access(d.workspace_id,'drivers',d.id,'manage') THEN RAISE EXCEPTION 'Driver management permission required'; END IF;
  IF nullif(trim(coalesce(d.email,'')),'') IS NULL AND nullif(regexp_replace(coalesce(d.phone,''),'\D','','g'),'') IS NULL THEN RAISE EXCEPTION 'Save the driver''s email or phone first'; END IF;
  SELECT * INTO l FROM public.driver_account_links WHERE driver_id=_driver AND status IN ('pending','connected');
  IF l.id IS NOT NULL THEN RETURN jsonb_build_object('id',l.id,'status',l.status,'already',true); END IF;
  INSERT INTO public.driver_account_links(driver_id,workspace_id,invited_email,invited_phone,invited_by) VALUES(d.id,d.workspace_id,nullif(lower(trim(d.email)),''),nullif(d.phone,''),auth.uid()) RETURNING * INTO l;
  RETURN jsonb_build_object('id',l.id,'status',l.status,'already',false);
END $$;

CREATE OR REPLACE FUNCTION public.my_driver_invitations() RETURNS TABLE(id uuid, provider_name text, driver_name text, invited_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT l.id, coalesce(w.display_name,w.legal_business_name)::text, (d.first_name||' '||coalesce(d.last_name,''))::text, l.invited_at
  FROM public.driver_account_links l JOIN public.drivers d ON d.id=l.driver_id JOIN public.workspaces w ON w.id=l.workspace_id
  WHERE l.status='pending' AND auth.uid() IS NOT NULL AND public.driver_verified_identity_matches(d)
    AND (d.user_id IS NULL OR d.user_id=auth.uid())
    AND NOT EXISTS(SELECT 1 FROM public.driver_account_links c WHERE c.workspace_id=l.workspace_id AND c.user_id=auth.uid() AND c.status='connected')
$$;

CREATE OR REPLACE FUNCTION public.accept_driver_invitation(_link uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.driver_account_links; d public.drivers;
BEGIN
  SELECT * INTO l FROM public.driver_account_links WHERE id=_link FOR UPDATE;
  IF l.id IS NULL THEN RAISE EXCEPTION 'Invitation not available'; END IF;
  IF l.status='connected' AND l.user_id=auth.uid() THEN RETURN jsonb_build_object('ok',true,'already',true); END IF;
  SELECT * INTO d FROM public.drivers WHERE id=l.driver_id FOR UPDATE;
  IF l.status<>'pending' OR NOT public.driver_verified_identity_matches(d) OR (d.user_id IS NOT NULL AND d.user_id<>auth.uid()) THEN RAISE EXCEPTION 'Invitation not available'; END IF;
  IF EXISTS(SELECT 1 FROM public.driver_account_links c WHERE c.workspace_id=l.workspace_id AND c.user_id=auth.uid() AND c.status='connected') THEN RAISE EXCEPTION 'You are already connected to this provider as another driver'; END IF;
  UPDATE public.driver_account_links SET status='connected',user_id=auth.uid(),connected_at=now() WHERE id=l.id;
  UPDATE public.drivers SET user_id=auth.uid() WHERE id=d.id;
  RETURN jsonb_build_object('ok',true,'already',false);
END $$;

CREATE OR REPLACE FUNCTION public.revoke_driver_account(_link uuid, _reason text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.driver_account_links; n int := 0;
BEGIN
  SELECT * INTO l FROM public.driver_account_links WHERE id=_link FOR UPDATE;
  IF l.id IS NULL OR NOT (public.network_workspace_access(l.workspace_id,true) OR (l.user_id IS NOT NULL AND l.user_id=auth.uid())) THEN RAISE EXCEPTION 'Permission required'; END IF;
  IF l.status='revoked' THEN RETURN jsonb_build_object('ok',true,'already',true,'flagged',0); END IF;
  UPDATE public.driver_account_links SET status='revoked',revoked_at=now(),revoked_by=auth.uid(),revoke_reason=left(_reason,300) WHERE id=l.id;
  UPDATE public.drivers SET user_id=NULL WHERE id=l.driver_id AND user_id IS NOT DISTINCT FROM l.user_id;
  UPDATE public.trip_schedule_legs SET review_reason='driver_disconnected',updated_at=now() WHERE driver_id=l.driver_id AND retired_at IS NULL AND status='scheduled' AND leg_date>=current_date;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN jsonb_build_object('ok',true,'already',false,'flagged',n);
END $$;

CREATE OR REPLACE FUNCTION public.clear_leg_review_on_reassign() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN IF NEW.driver_id IS DISTINCT FROM OLD.driver_id THEN NEW.review_reason := NULL; END IF; RETURN NEW; END $$;
CREATE TRIGGER trip_schedule_legs_clear_review BEFORE UPDATE OF driver_id ON public.trip_schedule_legs FOR EACH ROW EXECUTE FUNCTION public.clear_leg_review_on_reassign();

CREATE OR REPLACE FUNCTION public.my_driver_legs(_from date, _to date) RETURNS TABLE(id uuid, trip_id uuid, leg_key text, leg_date date, start_time time, end_time time, status text, completed_at timestamptz, payout_cents integer, payout_kind text, from_address text, from_city text, to_address text, to_city text, patient text, provider_name text, driver_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NULL OR _to < _from OR _to - _from > 400 THEN RAISE EXCEPTION 'Choose a shorter range'; END IF;
  RETURN QUERY SELECT s.id,s.trip_id,s.leg_key,s.leg_date,s.start_time,s.end_time,s.status,s.completed_at,s.payout_cents,s.payout_kind,s.from_address,s.from_city,s.to_address,s.to_city,
    (t.patient_first_name||' '||left(coalesce(t.patient_last_name,''),1)||'.')::text, coalesce(w.display_name,w.legal_business_name)::text, s.driver_id
  FROM public.driver_account_links l JOIN public.drivers d ON d.id=l.driver_id AND d.user_id=auth.uid()
  JOIN public.trip_schedule_legs s ON s.driver_id=d.id AND s.retired_at IS NULL
  JOIN public.trips t ON t.id=s.trip_id JOIN public.workspaces w ON w.id=l.workspace_id
  WHERE l.status='connected' AND l.user_id=auth.uid() AND (s.leg_date BETWEEN _from AND _to OR (s.completed_at::date BETWEEN _from AND _to));
END $$;

CREATE OR REPLACE FUNCTION public.my_driver_profiles() RETURNS TABLE(driver_id uuid, provider_name text, availability jsonb, vacation_start date, vacation_end date, employment_type text, link_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT d.id, coalesce(w.display_name,w.legal_business_name)::text, d.availability, d.vacation_start, d.vacation_end, d.employment_type, l.id
  FROM public.driver_account_links l JOIN public.drivers d ON d.id=l.driver_id AND d.user_id=auth.uid() JOIN public.workspaces w ON w.id=l.workspace_id
  WHERE l.status='connected' AND l.user_id=auth.uid()
$$;

REVOKE EXECUTE ON FUNCTION public.invite_driver_account(uuid), public.my_driver_invitations(), public.accept_driver_invitation(uuid), public.revoke_driver_account(uuid,text), public.my_driver_legs(date,date), public.my_driver_profiles() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.invite_driver_account(uuid), public.my_driver_invitations(), public.accept_driver_invitation(uuid), public.revoke_driver_account(uuid,text), public.my_driver_legs(date,date), public.my_driver_profiles() TO authenticated;