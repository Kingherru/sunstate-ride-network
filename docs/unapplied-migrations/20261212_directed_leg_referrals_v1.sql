-- Version 1. UNAPPLIED: stage through the migration tool only after separate approval.
-- No flags, records, delivery configuration or money operations are changed.
ALTER TABLE public.trip_distributions
 ADD COLUMN referral_mode text NOT NULL DEFAULT 'broad' CHECK(referral_mode IN ('broad','directed')),
 ADD COLUMN intended_receiver_workspace_id uuid REFERENCES public.workspaces(id);
ALTER TABLE public.trip_distributions ADD CONSTRAINT directed_receiver_required
 CHECK ((referral_mode='directed' AND intended_receiver_workspace_id IS NOT NULL) OR (referral_mode='broad' AND intended_receiver_workspace_id IS NULL));
COMMENT ON COLUMN public.trip_distributions.intended_receiver_workspace_id IS 'Immutable intended recipient UUID; never a driver or display identity.';
CREATE INDEX directed_referral_receiver ON public.trip_distributions(intended_receiver_workspace_id) WHERE referral_mode='directed';

CREATE FUNCTION public.referral_target_matches(_distribution uuid,_receiver uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.trip_distributions d WHERE d.id=_distribution AND
 (d.referral_mode='broad' OR (d.referral_mode='directed' AND d.intended_receiver_workspace_id IS NOT NULL AND d.intended_receiver_workspace_id=_receiver))) $$;
CREATE FUNCTION public.directed_offer_access(_offer uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.provider_trip_offers o WHERE o.id=_offer AND public.referral_target_matches(o.distribution_id,o.provider_workspace_id)
 AND (public.network_workspace_access(o.provider_workspace_id,false) OR public.network_source_access(o.distribution_id,false))) $$;
REVOKE ALL ON FUNCTION public.referral_target_matches(uuid,uuid),public.directed_offer_access(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.referral_target_matches(uuid,uuid),public.directed_offer_access(uuid) TO authenticated,service_role;

CREATE FUNCTION public.guard_directed_referral() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.referral_mode,NEW.intended_receiver_workspace_id) IS DISTINCT FROM (OLD.referral_mode,OLD.intended_receiver_workspace_id) THEN RAISE EXCEPTION 'Referral recipient is immutable'; END IF;
 ELSE
  NEW.referral_mode:=coalesce(nullif(current_setting('app.referral_mode',true),''),'broad');
  NEW.intended_receiver_workspace_id:=nullif(current_setting('app.referral_receiver',true),'')::uuid;
  IF NEW.referral_mode='directed' AND (NEW.intended_receiver_workspace_id IS NULL OR NEW.trip_id IS NULL OR cardinality(NEW.leg_ids) IS DISTINCT FROM 1) THEN RAISE EXCEPTION 'Directed send requires one leg and a selected provider'; END IF;
 END IF;
 RETURN NEW;
END $$;
-- After the retained leg-scope BEFORE trigger, alphabetically.
CREATE TRIGGER zz_directed_referral BEFORE INSERT OR UPDATE ON public.trip_distributions FOR EACH ROW EXECUTE FUNCTION public.guard_directed_referral();
CREATE FUNCTION public.guard_directed_offer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.referral_target_matches(NEW.distribution_id,NEW.provider_workspace_id) THEN RAISE EXCEPTION 'Offer recipient does not match selected provider'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zz_directed_offer BEFORE INSERT OR UPDATE ON public.provider_trip_offers FOR EACH ROW EXECUTE FUNCTION public.guard_directed_offer();
REVOKE ALL ON FUNCTION public.guard_directed_referral(),public.guard_directed_offer() FROM PUBLIC,anon,authenticated;

-- Keep one-leg scope even when the source has only one leg; retry identity includes mode/receiver.
DO $patch$ DECLARE f text;n text;before text; BEGIN
 SELECT pg_get_functiondef('public.guard_referral_leg_scope()'::regprocedure) INTO f;
 f:=replace(f,'IF array_length(NEW.leg_ids,1)=total THEN','IF array_length(NEW.leg_ids,1)=total AND coalesce(current_setting(''app.referral_mode'',true),'''')<>''directed'' THEN'); EXECUTE f;
 FOREACH n IN ARRAY ARRAY['prepare_leg_referral(uuid,uuid[],integer,timestamp with time zone,text,text)','prepare_owned_trip_referral(uuid,integer,timestamp with time zone,text,text)'] LOOP
  SELECT pg_get_functiondef(('public.'||n)::regprocedure) INTO f;before:=f;
  f:=replace(f,'IF array_length(want,1)=total THEN','IF array_length(want,1)=total AND coalesce(current_setting(''app.referral_mode'',true),'''')<>''directed'' THEN');
  f:=replace(f,'AND acting_person_id=auth.uid()', 'AND acting_person_id=auth.uid() AND referral_mode=coalesce(nullif(current_setting(''app.referral_mode'',true),''''),''broad'') AND intended_receiver_workspace_id IS NOT DISTINCT FROM nullif(current_setting(''app.referral_receiver'',true),'''')::uuid');
  IF f=before THEN RAISE EXCEPTION 'Referral preparation shape changed: %',n; END IF; EXECUTE f;
 END LOOP;
END $patch$;
CREATE FUNCTION public.prepare_directed_leg_referral(_trip uuid,_legs uuid[],_receiver uuid,_amount integer,_expires timestamptz,_terms text,_refund text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips;l public.trip_schedule_legs;ws uuid;did uuid;pm text;pr text;
BEGIN
 IF _receiver IS NULL OR cardinality(_legs) IS DISTINCT FROM 1 OR _legs[1] IS NULL THEN RAISE EXCEPTION 'Choose exactly one leg and a receiving provider'; END IF;
 SELECT * INTO t FROM public.trips WHERE id=_trip FOR UPDATE;ws:=public.schedule_trip_workspace(t);
 IF t.id IS NULL OR ws IS NULL OR NOT public.network_workspace_access(ws,true) OR ws=_receiver THEN RAISE EXCEPTION 'Owned leg and different partner required'; END IF;
 PERFORM public.reconcile_trip_legs(_trip);
 SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_legs[1] AND trip_id=_trip AND retired_at IS NULL FOR UPDATE;
 IF l.id IS NULL OR l.workspace_id<>ws OR l.status<>'scheduled' OR l.referral_distribution_id IS NOT NULL OR (l.performing_workspace_id IS NOT NULL AND l.performing_workspace_id<>ws) THEN RAISE EXCEPTION 'Owned available leg required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_receiver AND w.account_type='provider' AND w.status='active' AND NOT w.is_test_account)
 OR NOT EXISTS(SELECT 1 FROM public.account_business_connections c WHERE c.active AND ((c.workspace_a=ws AND c.workspace_b=_receiver) OR (c.workspace_b=ws AND c.workspace_a=_receiver)))
 OR NOT EXISTS(SELECT 1 FROM public.driver_availability_shares s WHERE s.owner_workspace_id=_receiver AND s.partner_workspace_id=ws AND s.enabled) THEN RAISE EXCEPTION 'Active sharing partner required'; END IF;
 pm:=coalesce(current_setting('app.referral_mode',true),'');pr:=coalesce(current_setting('app.referral_receiver',true),'');
 PERFORM set_config('app.referral_mode','directed',true);PERFORM set_config('app.referral_receiver',_receiver::text,true);
 did:=public.prepare_leg_referral(_trip,_legs,_amount,_expires,_terms,_refund);
 IF NOT EXISTS(SELECT 1 FROM public.network_acceptance_candidates(did,20,NULL) c WHERE c.workspace=_receiver AND c.excluded='') THEN RAISE EXCEPTION 'Selected partner is not currently eligible'; END IF;
 PERFORM set_config('app.referral_mode',pm,true);PERFORM set_config('app.referral_receiver',pr,true);RETURN did;
END $$;
REVOKE ALL ON FUNCTION public.prepare_directed_leg_referral(uuid,uuid[],uuid,integer,timestamptz,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.prepare_directed_leg_referral(uuid,uuid[],uuid,integer,timestamptz,text,text) TO authenticated;

CREATE FUNCTION public.directed_partner_current(_distribution uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.trip_distributions d WHERE d.id=_distribution AND (d.referral_mode='broad' OR
 (EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=d.intended_receiver_workspace_id AND w.status='active' AND w.account_type='provider' AND NOT w.is_test_account)
 AND EXISTS(SELECT 1 FROM public.account_business_connections c WHERE c.active AND ((c.workspace_a=d.source_workspace_id AND c.workspace_b=d.intended_receiver_workspace_id) OR (c.workspace_b=d.source_workspace_id AND c.workspace_a=d.intended_receiver_workspace_id)))
 AND EXISTS(SELECT 1 FROM public.driver_availability_shares s WHERE s.owner_workspace_id=d.intended_receiver_workspace_id AND s.partner_workspace_id=d.source_workspace_id AND s.enabled)))) $$;
REVOKE ALL ON FUNCTION public.directed_partner_current(uuid) FROM PUBLIC,anon,authenticated;

-- Shared candidate engine: both discovery and acceptance are scoped, not merely UI-filtered.
DO $patch$ DECLARE f text;n text;before text; BEGIN
 FOREACH n IN ARRAY ARRAY['network_matching_candidates(uuid,integer)','network_acceptance_candidates(uuid,integer,uuid)'] LOOP
  SELECT pg_get_functiondef(('public.'||n)::regprocedure) INTO f;before:=f;
  f:=replace(f,'WHERE w.account_type=''provider'' LOOP','WHERE w.account_type=''provider'' AND public.referral_target_matches(d.id,w.id) LOOP');
  IF f=before THEN RAISE EXCEPTION 'Candidate shape changed: %',n; END IF;EXECUTE f;
 END LOOP;
 SELECT pg_get_functiondef('public.network_send_wave(uuid)'::regprocedure) INTO f;
 f:=replace(f,'AND driver_id IS NULL AND vehicle_id IS NULL AND network_provider_workspace_id IS NULL','AND (leg_ids IS NOT NULL OR (driver_id IS NULL AND vehicle_id IS NULL)) AND network_provider_workspace_id IS NULL');
 -- Qualified d is required inside the trip subquery.
 f:=replace(f,'AND (leg_ids IS NOT NULL OR','AND (d.leg_ids IS NOT NULL OR');
 f:=replace(f,'IF NOT public.network_source_access(_distribution,true) THEN', 'IF NOT public.directed_partner_current(d.id) THEN RAISE EXCEPTION ''Active sharing partner required''; END IF; IF d.referral_mode=''directed'' AND (d.intended_receiver_workspace_id IS NULL OR cardinality(d.leg_ids) IS DISTINCT FROM 1) THEN RAISE EXCEPTION ''Directed target missing''; END IF; IF NOT public.network_source_access(_distribution,true) THEN');
 f:=replace(f,'WHERE excluded='''' AND public.pilot_scope_reason', 'WHERE excluded='''' AND public.referral_target_matches(d.id,workspace) AND public.pilot_scope_reason');
 EXECUTE f;
END $patch$;

-- Direct-ID endpoints run as SECURITY DEFINER: each must check the selected receiver independently of RLS.
DO $patch$ DECLARE f text;n text; BEGIN
 FOREACH n IN ARRAY ARRAY['network_accept_offer(uuid,boolean)','pilot_accept_offer(uuid,boolean,integer,timestamp with time zone)','network_respond_offer(uuid,text,integer,text,timestamp with time zone,text)','network_offer_safe_detail(uuid)','network_offer_safe_history(uuid)','open_addressed_offer_conversation(uuid)'] LOOP
  SELECT pg_get_functiondef(('public.'||n)::regprocedure) INTO f;
  f:=regexp_replace(f,'\mBEGIN\M','BEGIN IF NOT public.directed_offer_access(_offer) THEN RAISE EXCEPTION ''Offer unavailable''; END IF;');EXECUTE f;
 END LOOP;
 SELECT pg_get_functiondef('public.network_accept_offer(uuid,boolean)'::regprocedure) INTO f; f:=replace(f,'IF o.id IS NULL OR d.id IS NULL OR', 'IF NOT public.directed_partner_current(d.id) THEN RETURN jsonb_build_object(''ok'',false,''error'',''This offer is no longer available''); END IF; IF o.id IS NULL OR d.id IS NULL OR');EXECUTE f;
 SELECT pg_get_functiondef('public.pilot_accept_offer(uuid,boolean,integer,timestamp with time zone)'::regprocedure) INTO f;
 f:=replace(f,'IF o.id IS NULL OR', 'IF o.id IS NOT NULL AND o.status=''accepted'' AND o.amount_cents=_amount AND EXISTS(SELECT 1 FROM public.trip_distributions d WHERE d.id=o.distribution_id AND d.selected_offer_id=o.id AND d.selected_workspace_id=o.provider_workspace_id) AND public.network_workspace_access(o.provider_workspace_id,true) THEN RETURN jsonb_build_object(''ok'',true,''already'',true); END IF; IF o.id IS NULL OR');EXECUTE f;
 SELECT pg_get_functiondef('public.network_offer_access(uuid)'::regprocedure) INTO f;
 -- Replace its entire body while preserving signature and grants.
 EXECUTE 'CREATE OR REPLACE FUNCTION public.network_offer_access(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $body$ SELECT public.directed_offer_access(_id) $body$';
 FOREACH n IN ARRAY ARRAY['network_list_offers()','offer_read_state(uuid[])'] LOOP
  SELECT pg_get_functiondef(('public.'||n)::regprocedure) INTO f;
  f:=replace(f,'''source_mfn_id'',d.source_mfn_id,','''source_mfn_id'',d.source_mfn_id,''sender_mfn_id'',(SELECT mfn_id FROM public.workspaces WHERE id=d.source_workspace_id),');
  f:=replace(f,'WHERE public.network_workspace_access(o.provider_workspace_id,true)','WHERE public.directed_offer_access(o.id) AND public.network_workspace_access(o.provider_workspace_id,true)');
  f:=replace(f,'WHERE o.id=ANY(_ids)','WHERE public.directed_offer_access(o.id) AND o.id=ANY(_ids)');EXECUTE f;
 END LOOP;
 SELECT pg_get_functiondef('public.mark_offers_read(jsonb)'::regprocedure) INTO f;
 f:=replace(f,'IF o.id IS NULL OR','IF NOT public.directed_offer_access(o.id) OR o.id IS NULL OR');EXECUTE f;
 SELECT pg_get_functiondef('public.network_notify(uuid,text,uuid,boolean)'::regprocedure) INTO f;
 f:=regexp_replace(f,'\mBEGIN\M','BEGIN IF _offer IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.provider_trip_offers o JOIN public.trip_distributions d ON d.id=o.distribution_id WHERE o.id=_offer AND public.referral_target_matches(d.id,o.provider_workspace_id) AND (_ws=o.provider_workspace_id OR _ws=d.source_workspace_id)) THEN RETURN; END IF;');EXECUTE f;
END $patch$;
-- Restrictive policies intersect existing ownership/permission policies (never grant additional rows).
CREATE POLICY directed_offer_scope ON public.provider_trip_offers AS RESTRICTIVE FOR ALL TO authenticated
 USING(public.referral_target_matches(distribution_id,provider_workspace_id)) WITH CHECK(public.referral_target_matches(distribution_id,provider_workspace_id));
CREATE POLICY directed_negotiation_scope ON public.trip_offer_negotiations AS RESTRICTIVE FOR SELECT TO authenticated USING(public.directed_offer_access(offer_id));
CREATE POLICY directed_event_scope ON public.trip_network_events AS RESTRICTIVE FOR SELECT TO authenticated
 USING(public.network_source_access(distribution_id,false) OR (offer_id IS NOT NULL AND public.directed_offer_access(offer_id)));

-- Match completion's lock order to assignment/response: booking first, then re-read locked leg.
DO $patch$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.complete_schedule_leg(uuid)'::regprocedure) INTO f;
 f:=replace(f,'SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_leg AND retired_at IS NULL FOR UPDATE;',
 'SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_leg AND retired_at IS NULL; IF l.id IS NOT NULL THEN PERFORM 1 FROM public.trips WHERE id=l.trip_id FOR UPDATE; END IF; SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_leg AND retired_at IS NULL FOR UPDATE;');EXECUTE f;
END $patch$;

-- Resource placement on the sender's other legs must not withdraw a pending leg referral.
DO $patch$ DECLARE f text;before text; BEGIN
 SELECT pg_get_functiondef('public.matching_source_stop_guard()'::regprocedure) INTO f;before:=f;
 f:=replace(f,'AND selected_workspace_id IS NULL AND status NOT IN', 'AND (TG_TABLE_NAME<>''trips'' OR leg_ids IS NULL OR NEW.status IN (''completed'',''canceled'',''cancelled'',''denied'')) AND selected_workspace_id IS NULL AND status NOT IN');
 IF f=before THEN RAISE EXCEPTION 'Source stop guard shape changed'; END IF;EXECUTE f;
END $patch$;
