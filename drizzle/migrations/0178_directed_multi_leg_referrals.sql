-- Version 1. Supported migration source: directed referrals for one, several or all selected legs.
-- No flags, historical records, delivery configuration or money operations are changed.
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
  IF NEW.referral_mode='directed' AND (NEW.intended_receiver_workspace_id IS NULL OR NEW.trip_id IS NULL OR coalesce(cardinality(NEW.leg_ids),0)<1) THEN RAISE EXCEPTION 'Directed send requires selected legs and a selected provider'; END IF;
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
 f:=replace(f,'IF array_length(NEW.leg_ids,1)=total THEN','IF array_length(NEW.leg_ids,1)=total AND coalesce(current_setting(''app.referral_mode'',true),'''')<>''directed'' THEN');
 f:=replace(f,'IF array_length(NEW.leg_ids,1)=1 THEN NEW.trip_type := ''one_way''; END IF;',''); EXECUTE f;
 FOREACH n IN ARRAY ARRAY['prepare_leg_referral(uuid,uuid[],integer,timestamp with time zone,text,text)','prepare_owned_trip_referral(uuid,integer,timestamp with time zone,text,text)'] LOOP
  SELECT pg_get_functiondef(('public.'||n)::regprocedure) INTO f;before:=f;
  f:=replace(f,'IF array_length(want,1)=total THEN','IF array_length(want,1)=total AND coalesce(current_setting(''app.referral_mode'',true),'''')<>''directed'' THEN');
  f:=replace(f,'AND acting_person_id=auth.uid()', 'AND acting_person_id=auth.uid() AND referral_mode=coalesce(nullif(current_setting(''app.referral_mode'',true),''''),''broad'') AND intended_receiver_workspace_id IS NOT DISTINCT FROM nullif(current_setting(''app.referral_receiver'',true),'''')::uuid');
  IF f=before THEN RAISE EXCEPTION 'Referral preparation shape changed: %',n; END IF; EXECUTE f;
 END LOOP;
END $patch$;
CREATE FUNCTION public.prepare_directed_leg_referral(_trip uuid,_legs uuid[],_receiver uuid,_amount integer,_expires timestamptz,_terms text,_refund text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips;ws uuid;did uuid;pm text;pr text;eligible integer;
BEGIN
 IF _receiver IS NULL OR coalesce(cardinality(_legs),0)<1 THEN RAISE EXCEPTION 'Choose at least one leg and a receiving provider'; END IF;
 SELECT array_agg(DISTINCT x ORDER BY x) INTO _legs FROM unnest(_legs) x;
 SELECT * INTO t FROM public.trips WHERE id=_trip FOR UPDATE;ws:=public.schedule_trip_workspace(t);
 IF t.id IS NULL OR ws IS NULL OR NOT public.network_workspace_access(ws,true) OR ws=_receiver THEN RAISE EXCEPTION 'Owned legs and a different partner required'; END IF;
 PERFORM public.reconcile_trip_legs(_trip);
 SELECT count(*) INTO eligible FROM public.trip_schedule_legs l WHERE l.id=ANY(_legs) AND l.trip_id=_trip AND l.retired_at IS NULL
  AND l.workspace_id=ws AND l.status='scheduled' AND l.referral_distribution_id IS NULL AND (l.performing_workspace_id IS NULL OR l.performing_workspace_id=ws);
 IF eligible<>cardinality(_legs) THEN RAISE EXCEPTION 'Owned available legs required'; END IF;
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
 f:=replace(f,'IF NOT public.network_source_access(_distribution,true) THEN', 'IF NOT public.directed_partner_current(d.id) THEN RAISE EXCEPTION ''Active sharing partner required''; END IF; IF d.referral_mode=''directed'' AND (d.intended_receiver_workspace_id IS NULL OR coalesce(cardinality(d.leg_ids),0)<1) THEN RAISE EXCEPTION ''Directed target missing''; END IF; IF NOT public.network_source_access(_distribution,true) THEN');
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

-- Sender edits remain part of the existing negotiation lifecycle; original distribution amounts stay immutable.
DO $patch$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.network_respond_offer(uuid,text,integer,text,timestamp with time zone,text)'::regprocedure) INTO f;
 f:=replace(f,'_reason NOT IN (''no_driver'',''no_vehicle'',''schedule'',''distance'',''rate'',''other'')','_reason NOT IN (''no_driver'',''no_vehicle'',''schedule'',''distance'',''rate'',''other'',''no_availability'',''outside_service_area'',''payment_too_low'')');
 f:=replace(f,'IF _action=''revise'' AND o.status<>''countered'' THEN','IF _action=''revise'' AND o.status<>''countered'' AND d.referral_mode<>''directed'' THEN');
 EXECUTE f;
END $patch$;

-- Provider-owned Multi Trip bookings without a request row retain their actual booking type.
DO $patch$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.network_create_distribution(uuid,uuid,integer,timestamp with time zone)'::regprocedure) INTO f;
 f:=replace(f,'typ:=coalesce(r.trip_type,CASE WHEN t.round_trip THEN ''round_trip'' ELSE ''one_way'' END)','typ:=coalesce(r.trip_type,CASE WHEN jsonb_typeof(t.additional_stops)=''array'' AND jsonb_array_length(t.additional_stops)>0 THEN ''multi_trip'' WHEN t.round_trip THEN ''round_trip'' ELSE ''one_way'' END)');
 EXECUTE f;
END $patch$;

-- Structured selected-leg projection. Exact street/unit/building/access fields require an authorized participant;
-- prospective providers receive only general city/state, times, capability and compensation through the outer functions.
CREATE FUNCTION public.network_referral_address(_street text,_city text,_state text,_zip text,_unit text,_building text,_access text,_private boolean)
 RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_object(
  'street',CASE WHEN _private THEN nullif(_street,'') END,
  'city',nullif(_city,''),'state',nullif(_state,''),
  'zip',CASE WHEN _private THEN nullif(_zip,'') END,
  'unit',CASE WHEN _private THEN nullif(_unit,'') END,
  'building',CASE WHEN _private THEN nullif(_building,'') END,
  'accessCode',CASE WHEN _private THEN nullif(_access,'') END)
$$;
CREATE FUNCTION public.network_referral_legs(_distribution uuid,_private boolean)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.trip_distributions;t public.trips;stops jsonb;total integer;
BEGIN
 SELECT * INTO d FROM public.trip_distributions WHERE id=_distribution;
 IF d.id IS NULL OR d.trip_id IS NULL THEN RETURN '[]'::jsonb; END IF;
 SELECT * INTO t FROM public.trips WHERE id=d.trip_id;
 IF t.id IS NULL THEN RETURN '[]'::jsonb; END IF;
 stops:=coalesce(t.additional_stops,'[]'::jsonb);
 IF jsonb_typeof(stops)<>'array' THEN stops:='[]'::jsonb; END IF;
 SELECT count(*) INTO total FROM public.trip_schedule_legs WHERE trip_id=t.id AND retired_at IS NULL;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',l.id,'key',l.leg_key,'sequence',l.sequence,'number',l.sequence+1,'legCount',total,
  'date',l.leg_date,'pickupTime',l.start_time,
  'appointmentTime',CASE WHEN l.sequence=0 THEN t.appointment_time END,
  'estimatedDropoffTime',CASE WHEN l.leg_key='return' THEN coalesce(t.return_dropoff_time,l.end_time) ELSE l.end_time END,
  'estimatedMiles',CASE
   WHEN total=1 THEN coalesce(t.distance_miles,t.estimated_miles)
   WHEN coalesce(ts.e->>'distanceMiles',ts.e->>'distance_miles',ts.e->>'miles','') ~ '^[0-9]+(\.[0-9]+)?$'
   THEN coalesce(ts.e->>'distanceMiles',ts.e->>'distance_miles',ts.e->>'miles')::numeric END,
  'pickup',public.network_referral_address(l.from_address,l.from_city,
   CASE WHEN l.sequence=0 THEN t.pickup_state WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_state ELSE fs.e->>'state' END,
   CASE WHEN l.sequence=0 THEN t.pickup_zip WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_zip ELSE fs.e->>'zip' END,
   CASE WHEN l.sequence=0 THEN t.pickup_address_details WHEN l.leg_key='return' THEN t.return_pickup_suite ELSE coalesce(fs.e->>'addressDetails',fs.e->>'unit',fs.e->>'apartment',fs.e->>'suite') END,
   CASE WHEN l.leg_key='return' THEN t.return_pickup_building ELSE fs.e->>'building' END,
   coalesce(fs.e->>'accessCode',fs.e->>'access_code'),_private),
  'dropoff',public.network_referral_address(l.to_address,l.to_city,
   CASE WHEN l.leg_key='return' THEN t.pickup_state WHEN l.sequence=0 AND jsonb_array_length(stops)=0 THEN t.dropoff_state ELSE ts.e->>'state' END,
   CASE WHEN l.leg_key='return' THEN t.pickup_zip WHEN l.sequence=0 AND jsonb_array_length(stops)=0 THEN t.dropoff_zip ELSE ts.e->>'zip' END,
   CASE WHEN l.leg_key='return' THEN t.pickup_address_details ELSE coalesce(ts.e->>'addressDetails',ts.e->>'unit',ts.e->>'apartment',ts.e->>'suite') END,
   ts.e->>'building',coalesce(ts.e->>'accessCode',ts.e->>'access_code'),_private)
 ) ORDER BY l.sequence),'[]'::jsonb)
 FROM public.trip_schedule_legs l
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence) ts ON true
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence-1) fs ON true
 WHERE l.trip_id=t.id AND l.retired_at IS NULL AND (d.leg_ids IS NULL OR l.id=ANY(d.leg_ids)));
END $$;
REVOKE ALL ON FUNCTION public.network_referral_address(text,text,text,text,text,text,text,boolean),public.network_referral_legs(uuid,boolean) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.network_referral_transportation(_distribution uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce((SELECT CASE WHEN r.service_line='child_care' THEN 'child_care' WHEN r.trip_kind='medical_delivery' THEN 'medical_delivery' ELSE d.service_type END
 FROM public.trip_distributions d LEFT JOIN public.ride_requests r ON r.id=d.request_id WHERE d.id=_distribution), '')
$$;
REVOKE ALL ON FUNCTION public.network_referral_transportation(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.network_list_offers() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',o.id,'wave_id',o.wave_id,'mfn_id',o.mfn_id,'distribution_id',d.id,'source_mfn_id',d.source_mfn_id,
  'sender_mfn_id',(SELECT mfn_id FROM public.workspaces WHERE id=d.source_workspace_id),
  'receiver_business',(SELECT display_name FROM public.workspaces WHERE id=o.provider_workspace_id),
  'receiver_mfn_id',(SELECT mfn_id FROM public.workspaces WHERE id=o.provider_workspace_id),
  'service_type',d.service_type,'transport_type',public.network_referral_transportation(d.id),'pickup_area',d.pickup_area,'destination_area',d.destination_area,
  'pickup_date',d.pickup_date,'pickup_time',d.pickup_time,'trip_type',d.trip_type,'estimated_miles',d.estimated_miles,
  'amount_cents',o.amount_cents,'original_offer_cents',d.amount_cents,'capability',d.capability,'expires_at',o.expires_at,
  'status',CASE WHEN o.status IN ('pending','countered','revised') AND o.expires_at<=now() THEN 'expired' ELSE o.status END,
  'provider_workspace_id',o.provider_workspace_id,'referral_mode',d.referral_mode,
  'referral_legs',public.network_referral_legs(d.id,d.selected_offer_id=o.id)
 ) ORDER BY o.created_at DESC),'[]'::jsonb)
 FROM public.provider_trip_offers o JOIN public.trip_distributions d ON d.id=o.distribution_id
 WHERE public.directed_offer_access(o.id) AND public.network_workspace_access(o.provider_workspace_id,true)
$$;

CREATE OR REPLACE FUNCTION public.network_list_activity() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) FROM (
  SELECT d.id,d.request_id,d.trip_id,d.mfn_id,d.source_mfn_id,d.service_type,d.pickup_area,d.destination_area,d.pickup_date,d.pickup_time,
   d.trip_type,d.estimated_miles,d.capability,d.amount_cents,d.expires_at,d.current_radius,d.created_at,d.referral_mode,d.intended_receiver_workspace_id,
   public.network_referral_legs(d.id,true) referral_legs,public.network_referral_transportation(d.id) transport_type,
   (SELECT display_name FROM public.workspaces WHERE id=coalesce(d.intended_receiver_workspace_id,d.selected_workspace_id)) receiver_business,
   (SELECT mfn_id FROM public.workspaces WHERE id=coalesce(d.intended_receiver_workspace_id,d.selected_workspace_id)) receiver_mfn_id,
   CASE WHEN d.selected_workspace_id IS NULL AND d.status NOT IN ('closed','canceled','unavailable') AND d.created_at<=now()-interval '24 hours' THEN 'needs_attention' ELSE d.status END status,
   (SELECT display_name FROM public.workspaces WHERE id=d.source_workspace_id) source_business,public.network_source_access(d.id,true) can_manage,
   (SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.created_at),'[]'::jsonb) FROM public.provider_trip_offers o WHERE o.distribution_id=d.id) offers,
   (SELECT coalesce(jsonb_agg(to_jsonb(w) ORDER BY w.sent_at),'[]'::jsonb) FROM public.trip_distribution_waves w WHERE w.distribution_id=d.id) waves,
   (SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n.created_at),'[]'::jsonb) FROM public.trip_offer_negotiations n JOIN public.provider_trip_offers o ON o.id=n.offer_id WHERE o.distribution_id=d.id) negotiations,
   (SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.created_at),'[]'::jsonb) FROM public.trip_network_events e WHERE e.distribution_id=d.id) events
  FROM public.trip_distributions d WHERE public.network_source_access(d.id,false)) x
$$;

DO $patch$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.network_offer_safe_detail(uuid)'::regprocedure) INTO f;
 f:=replace(f,'live := d.pilot_wave AND','live := d.pilot_wave AND public.directed_partner_current(d.id) AND');
 f:=replace(f,'''offer_mfn_id'', o.mfn_id,','''offer_mfn_id'',o.mfn_id,''referral_mode'',d.referral_mode,''trip_type'',d.trip_type,''transport_type'',public.network_referral_transportation(d.id),''original_offer_cents'',d.amount_cents,''decline_reason'',o.decline_reason,''receiver_business'',(SELECT display_name FROM public.workspaces WHERE id=o.provider_workspace_id),''receiver_mfn_id'',(SELECT mfn_id FROM public.workspaces WHERE id=o.provider_workspace_id),''referral_legs'',public.network_referral_legs(d.id,is_src OR d.selected_offer_id=o.id AND is_recv),');
 f:=replace(f,'is_src AND o.status=''countered'' AND public.network_source_access(d.id,true)','is_src AND (o.status=''countered'' OR d.referral_mode=''directed'') AND public.network_source_access(d.id,true)');
 EXECUTE f;
END $patch$;

CREATE OR REPLACE FUNCTION public.network_offer_safe_history(_offer uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.directed_offer_access(_offer) THEN RAISE EXCEPTION 'Offer unavailable'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',n.id,'side',n.side,'action',n.action,'amount_cents',n.amount_cents,'business_note',n.business_note,'expires_at',n.expires_at,'created_at',n.created_at,
  'actor_mfn_id',n.actor_mfn_id,
  'actor_business',CASE WHEN n.side='provider' THEN rw.display_name ELSE sw.display_name END,
  'reason',CASE WHEN n.action='decline' THEN o.decline_reason END
 ) ORDER BY n.created_at),'[]'::jsonb)
 FROM public.trip_offer_negotiations n
 JOIN public.provider_trip_offers o ON o.id=n.offer_id
 JOIN public.trip_distributions d ON d.id=o.distribution_id
 LEFT JOIN public.workspaces rw ON rw.id=o.provider_workspace_id
 LEFT JOIN public.workspaces sw ON sw.id=d.source_workspace_id
 WHERE n.offer_id=_offer);
END $$;

REVOKE ALL ON FUNCTION public.network_list_offers(),public.network_list_activity(),public.network_offer_safe_history(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.network_list_offers(),public.network_list_activity(),public.network_offer_safe_history(uuid) TO authenticated;
