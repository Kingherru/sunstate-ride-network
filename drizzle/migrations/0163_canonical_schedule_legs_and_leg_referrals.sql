-- Canonical persisted legs: stable row ids reconciled from the booking, per-leg status/completion/payout/performing provider, and leg-scoped referrals.
ALTER TABLE public.trip_schedule_legs
  ADD COLUMN sequence integer,
  ADD COLUMN from_address text, ADD COLUMN from_city text, ADD COLUMN to_address text, ADD COLUMN to_city text,
  ADD COLUMN route_signature text,
  ADD COLUMN time_source text NOT NULL DEFAULT 'schedule' CHECK (time_source IN ('booking','schedule')),
  ADD COLUMN status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','canceled')),
  ADD COLUMN completed_at timestamptz, ADD COLUMN completed_by uuid,
  ADD COLUMN performing_workspace_id uuid,
  ADD COLUMN referral_distribution_id uuid REFERENCES public.trip_distributions(id),
  ADD COLUMN referral_amount_cents integer CHECK (referral_amount_cents >= 0),
  ADD COLUMN payout_cents integer CHECK (payout_cents >= 0),
  ADD COLUMN payout_kind text CHECK (payout_kind IN ('w2','w9','referral')),
  ADD COLUMN payout_set_by uuid, ADD COLUMN payout_set_at timestamptz,
  ADD COLUMN booking_date date, ADD COLUMN booking_start time, ADD COLUMN booking_end time,
  ADD COLUMN retired_at timestamptz;
COMMENT ON COLUMN public.trip_schedule_legs.payout_cents IS 'Driver/performer payout for this leg in cents; never the customer fare.';
COMMENT ON COLUMN public.trip_schedule_legs.referral_amount_cents IS 'Share of the accepted referral amount allocated to this leg (cents).';
ALTER TABLE public.trip_schedule_legs DROP CONSTRAINT trip_schedule_legs_trip_id_leg_key_key;
CREATE UNIQUE INDEX trip_schedule_legs_active_key ON public.trip_schedule_legs(trip_id, leg_key) WHERE retired_at IS NULL;
CREATE INDEX trip_schedule_legs_performer ON public.trip_schedule_legs(performing_workspace_id, leg_date) WHERE performing_workspace_id IS NOT NULL;
CREATE POLICY "Performing provider reads its referred legs" ON public.trip_schedule_legs FOR SELECT TO authenticated
  USING (performing_workspace_id IS NOT NULL AND referral_distribution_id IS NOT NULL AND public.network_workspace_access(performing_workspace_id, false));

ALTER TABLE public.trip_distributions ADD COLUMN leg_ids uuid[];
COMMENT ON COLUMN public.trip_distributions.leg_ids IS 'Referred schedule legs; NULL means the whole booking (legacy behavior).';

CREATE OR REPLACE FUNCTION public.leg_norm(_a text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT lower(regexp_replace(trim(coalesce(_a,'')),'\s+',' ','g')) $$;
CREATE OR REPLACE FUNCTION public.leg_plus(_t time, _m integer) RETURNS time LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _t IS NULL THEN NULL ELSE time '00:00' + make_interval(mins => least((extract(epoch FROM _t)/60)::int + _m, 1439)) END $$;
CREATE OR REPLACE FUNCTION public.leg_hm(_v text) RETURNS time LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _v ~ '^\d{1,2}:\d{2}' THEN substring(_v from '^\d{1,2}:\d{2}')::time END $$;

/** Canonical legs from the booking, matching the TS projection (outbound, each Multi Trip stop, return for plain round trips). */
CREATE OR REPLACE FUNCTION public.canonical_trip_legs(t public.trips) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE c jsonb := '[]'; e jsonb; i int := 0; pa text; pc text; dur int; st time; en time; s2 time; stops jsonb := coalesce(t.additional_stops,'[]'::jsonb);
BEGIN
  IF jsonb_typeof(stops)<>'array' THEN stops := '[]'; END IF;
  dur := CASE WHEN coalesce(t.estimated_duration_seconds,0)>0 THEN round(t.estimated_duration_seconds/60.0)::int ELSE 60 END;
  st := coalesce(t.scheduled_start_time, t.pickup_time);
  en := CASE WHEN t.assignment_end_time IS NOT NULL AND st IS NOT NULL AND t.assignment_end_time>st THEN t.assignment_end_time ELSE public.leg_plus(st,dur) END;
  c := c || jsonb_build_object('key','outbound','fa',t.pickup_address,'fc',t.pickup_city,'ta',t.dropoff_address,'tc',t.dropoff_city,'date',t.pickup_date,'start',st,'end',en);
  pa := t.dropoff_address; pc := t.dropoff_city;
  FOR e IN SELECT x FROM jsonb_array_elements(stops) x LOOP
    s2 := public.leg_hm(coalesce(e->>'pickupTime', e->>'pickup_time'));
    c := c || jsonb_build_object('key','stop-'||i,'fa',pa,'fc',pc,'ta',e->>'address','tc',e->>'city',
      'date',coalesce(CASE WHEN e->>'date' ~ '^\d{4}-\d{2}-\d{2}' THEN left(e->>'date',10)::date END, t.pickup_date),'start',s2,'end',public.leg_plus(s2,60));
    pa := e->>'address'; pc := e->>'city'; i := i+1;
  END LOOP;
  IF coalesce(t.round_trip,false) AND jsonb_array_length(stops)=0 THEN
    s2 := t.return_pickup_time;
    c := c || jsonb_build_object('key','return','fa',t.dropoff_address,'fc',t.dropoff_city,'ta',t.pickup_address,'tc',t.pickup_city,'date',coalesce(t.return_date,t.pickup_date),'start',s2,
      'end',CASE WHEN t.return_dropoff_time IS NOT NULL AND s2 IS NOT NULL AND t.return_dropoff_time>s2 THEN t.return_dropoff_time ELSE public.leg_plus(s2,dur) END);
  END IF;
  RETURN c;
END $$;

/** Reconcile persisted legs with the booking: same route keeps its row id/assignment; an edited endpoint at the same position keeps it; removed legs retire (kept for history). Referred or completed legs cannot be removed by an edit. */
CREATE OR REPLACE FUNCTION public.reconcile_trip_legs(_trip uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; ws uuid; c jsonb; item jsonb; k int; rid uuid; matched uuid[] := '{}'; plan jsonb := '[]'; had boolean; sig text; nf text; nt text;
BEGIN
  SELECT * INTO t FROM public.trips WHERE id=_trip;
  IF t.id IS NULL OR t.trip_kind<>'passenger' OR t.pickup_date IS NULL THEN RETURN; END IF;
  PERFORM 1 FROM public.trip_schedule_legs WHERE trip_id=_trip FOR UPDATE;
  ws := coalesce(public.schedule_trip_workspace(t), (SELECT workspace_id FROM public.trip_schedule_legs WHERE trip_id=_trip ORDER BY updated_at DESC LIMIT 1));
  had := EXISTS(SELECT 1 FROM public.trip_schedule_legs WHERE trip_id=_trip AND retired_at IS NULL);
  c := public.canonical_trip_legs(t);
  FOR item, k IN SELECT x, n FROM jsonb_array_elements(c) WITH ORDINALITY AS a(x,n) LOOP
    nf := public.leg_norm(item->>'fa'); nt := public.leg_norm(item->>'ta'); sig := nf||chr(31)||nt;
    rid := NULL;
    SELECT id INTO rid FROM public.trip_schedule_legs WHERE trip_id=_trip AND retired_at IS NULL AND NOT (id = ANY(matched)) AND route_signature=sig ORDER BY sequence NULLS LAST, leg_key LIMIT 1;
    IF rid IS NULL THEN
      SELECT id INTO rid FROM public.trip_schedule_legs WHERE trip_id=_trip AND retired_at IS NULL AND NOT (id = ANY(matched)) AND leg_key=item->>'key'
        AND (route_signature IS NULL OR split_part(route_signature,chr(31),1)=nf OR split_part(route_signature,chr(31),2)=nt) LIMIT 1;
    END IF;
    IF rid IS NOT NULL THEN matched := matched || rid; END IF;
    plan := plan || jsonb_build_object('id',rid,'c',item || jsonb_build_object('sig',sig,'seq',k-1));
  END LOOP;
  IF EXISTS(SELECT 1 FROM public.trip_schedule_legs WHERE trip_id=_trip AND retired_at IS NULL AND NOT (id = ANY(matched)) AND (status='completed' OR referral_distribution_id IS NOT NULL)) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='This edit would remove a completed or referred leg. Keep that leg''s pickup and drop-off, or end the referral first.';
  END IF;
  IF EXISTS(SELECT 1 FROM public.trip_schedule_legs WHERE trip_id=_trip AND retired_at IS NULL AND NOT (id = ANY(matched))) THEN
    INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload)
    SELECT _trip,'legs_retired','mfn',jsonb_build_object('actor_id',auth.uid(),'legs',jsonb_agg(jsonb_build_object('id',id,'leg',leg_key,'driver_id',driver_id)))
    FROM public.trip_schedule_legs WHERE trip_id=_trip AND retired_at IS NULL AND NOT (id = ANY(matched));
    UPDATE public.trip_schedule_legs SET retired_at=now(), updated_at=now() WHERE trip_id=_trip AND retired_at IS NULL AND NOT (id = ANY(matched));
  END IF;
  -- Park matched keys first so reordering never collides on the active-key index.
  FOR item, k IN SELECT x, n FROM jsonb_array_elements(plan) WITH ORDINALITY AS a(x,n) LOOP
    IF item->>'id' IS NOT NULL THEN UPDATE public.trip_schedule_legs SET leg_key='stop-'||(59+k) WHERE id=(item->>'id')::uuid; END IF;
  END LOOP;
  FOR item IN SELECT x FROM jsonb_array_elements(plan) x LOOP
    c := item->'c';
    IF item->>'id' IS NOT NULL THEN
      UPDATE public.trip_schedule_legs SET leg_key=c->>'key', sequence=(c->>'seq')::int, from_address=c->>'fa', from_city=c->>'fc', to_address=c->>'ta', to_city=c->>'tc', route_signature=c->>'sig',
        -- A Schedule move stands until the booking itself changes this leg's date/time.
        time_source=CASE WHEN (booking_date,booking_start,booking_end) IS DISTINCT FROM ((c->>'date')::date,(c->>'start')::time,(c->>'end')::time) THEN 'booking' ELSE time_source END,
        leg_date=CASE WHEN time_source='booking' OR (booking_date,booking_start,booking_end) IS DISTINCT FROM ((c->>'date')::date,(c->>'start')::time,(c->>'end')::time) THEN (c->>'date')::date ELSE leg_date END,
        start_time=CASE WHEN time_source='booking' OR (booking_date,booking_start,booking_end) IS DISTINCT FROM ((c->>'date')::date,(c->>'start')::time,(c->>'end')::time) THEN (c->>'start')::time ELSE start_time END,
        end_time=CASE WHEN time_source='booking' OR (booking_date,booking_start,booking_end) IS DISTINCT FROM ((c->>'date')::date,(c->>'start')::time,(c->>'end')::time) THEN (c->>'end')::time ELSE end_time END,
        booking_date=(c->>'date')::date, booking_start=(c->>'start')::time, booking_end=(c->>'end')::time
      WHERE id=(item->>'id')::uuid;
    ELSIF ws IS NOT NULL THEN
      INSERT INTO public.trip_schedule_legs(trip_id,leg_key,workspace_id,leg_date,driver_id,vehicle_id,start_time,end_time,sequence,from_address,from_city,to_address,to_city,route_signature,time_source,booking_date,booking_start,booking_end,updated_at)
      VALUES(_trip,c->>'key',ws,(c->>'date')::date,CASE WHEN NOT had THEN t.driver_id END,CASE WHEN NOT had THEN t.vehicle_id END,(c->>'start')::time,(c->>'end')::time,(c->>'seq')::int,c->>'fa',c->>'fc',c->>'ta',c->>'tc',c->>'sig','booking',(c->>'date')::date,(c->>'start')::time,(c->>'end')::time,now());
    END IF;
  END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.reconcile_trip_legs(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.canonical_trip_legs(public.trips) FROM public, anon, authenticated;

/** Booking create/edit keeps legs canonical; booking-level driver changes follow only legs still on the old booking driver. */
CREATE OR REPLACE FUNCTION public.trips_reconcile_legs() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  BEGIN
    PERFORM public.reconcile_trip_legs(NEW.id);
    IF TG_OP='UPDATE' AND (NEW.driver_id IS DISTINCT FROM OLD.driver_id OR NEW.vehicle_id IS DISTINCT FROM OLD.vehicle_id) AND coalesce(current_setting('app.leg_mirror',true),'')<>NEW.id::text THEN
      UPDATE public.trip_schedule_legs SET driver_id=NEW.driver_id, vehicle_id=NEW.vehicle_id, updated_at=now()
      WHERE trip_id=NEW.id AND retired_at IS NULL AND status='scheduled' AND referral_distribution_id IS NULL
        AND driver_id IS NOT DISTINCT FROM OLD.driver_id AND vehicle_id IS NOT DISTINCT FROM OLD.vehicle_id;
    END IF;
  EXCEPTION WHEN raise_exception THEN RAISE;
    WHEN OTHERS THEN RAISE WARNING 'leg reconcile skipped for %: %', NEW.id, SQLERRM;
  END;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.trips_reconcile_legs() FROM public, anon, authenticated;
CREATE TRIGGER trips_reconcile_legs AFTER INSERT OR UPDATE OF pickup_address,pickup_city,dropoff_address,dropoff_city,additional_stops,round_trip,pickup_date,return_date,pickup_time,return_pickup_time,return_dropoff_time,scheduled_start_time,assignment_end_time,estimated_duration_seconds,driver_id,vehicle_id
  ON public.trips FOR EACH ROW EXECUTE FUNCTION public.trips_reconcile_legs();

CREATE OR REPLACE FUNCTION public.assign_schedule_leg(_trip uuid, _leg text, _date date, _driver uuid, _vehicle uuid, _start time, _end time)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; ws uuid; v public.vehicles; d public.drivers; svc text; dow text; shift jsonb; ov jsonb; zr tstzrange; old_driver uuid; evs jsonb := '[]'::jsonb; ev uuid; dr uuid; l public.trip_schedule_legs; partner boolean := false;
BEGIN
  IF _leg !~ '^(outbound|return|stop-[0-9]{1,2})$' THEN RAISE EXCEPTION 'Unknown leg'; END IF;
  SELECT * INTO t FROM public.trips WHERE id=_trip FOR UPDATE;
  IF t.id IS NULL OR t.trip_kind<>'passenger' OR t.status IN ('completed','canceled','cancelled','no_show') THEN RAISE EXCEPTION 'An active passenger trip is required'; END IF;
  PERFORM public.reconcile_trip_legs(_trip);
  SELECT * INTO l FROM public.trip_schedule_legs WHERE trip_id=_trip AND leg_key=_leg AND retired_at IS NULL FOR UPDATE;
  IF l.id IS NULL THEN RAISE EXCEPTION 'This booking has no such leg'; END IF;
  IF l.status<>'scheduled' THEN RAISE EXCEPTION 'Completed or canceled legs cannot be moved'; END IF;
  ws := public.schedule_trip_workspace(t);
  -- A leg referred on its own is scheduled only by the performing provider, with its own drivers and vehicles.
  IF l.referral_distribution_id IS NOT NULL AND l.performing_workspace_id IS NOT NULL AND l.performing_workspace_id IS DISTINCT FROM ws THEN ws := l.performing_workspace_id; partner := true; END IF;
  IF ws IS NULL OR NOT public.network_workspace_access(ws,true) THEN RAISE EXCEPTION 'Provider workspace trip management permission required'; END IF;
  IF _driver IS NOT NULL AND (_start IS NULL OR _end IS NULL OR _end=_start) THEN RAISE EXCEPTION 'Review the leg start and end time'; END IF;
  zr := public.schedule_leg_range(_date,_start,_end,public.schedule_trip_zone(t));
  svc := CASE WHEN t.transport_type='gurney' THEN 'stretcher' ELSE t.transport_type END;
  IF _driver IS NOT NULL THEN
    SELECT * INTO d FROM public.drivers WHERE id=_driver AND workspace_id=ws FOR UPDATE;
    IF d.id IS NULL OR NOT public.business_record_access(ws,'drivers',_driver,'read') OR NOT public.provider_driver_available(_driver,ws,svc,_date) THEN RAISE EXCEPTION 'Active eligible driver in this workspace required (off duty, vacation or service mismatch)'; END IF;
    IF d.availability->>'mode'='weekly' THEN
      dow := extract(dow FROM _date)::int::text; shift := d.availability->'days'->dow;
      IF shift IS NULL OR coalesce((shift->>'off')::boolean,false) OR _start < coalesce(shift->>'start','09:00')::time OR _end < _start OR _end > coalesce(shift->>'end','17:00')::time THEN RAISE EXCEPTION 'Driver is off duty for this leg time'; END IF;
    END IF;
  END IF;
  IF _vehicle IS NOT NULL THEN
    SELECT * INTO v FROM public.vehicles WHERE id=_vehicle AND workspace_id=ws FOR UPDATE;
    IF v.id IS NULL OR v.status<>'active' OR NOT public.business_record_access(ws,'vehicles',_vehicle,'read') OR NOT public.pass4p_service_eligible(ws,svc,_vehicle) OR v.capacity<coalesce(t.passenger_count,1) THEN RAISE EXCEPTION 'Active eligible workspace vehicle required'; END IF;
    IF EXISTS(SELECT 1 FROM public.trip_schedule_legs x2 JOIN public.trips x ON x.id=x2.trip_id WHERE x2.vehicle_id=_vehicle AND x2.retired_at IS NULL AND x2.status='scheduled' AND x2.leg_date BETWEEN _date-1 AND _date+1 AND x2.id<>l.id AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND zr && public.schedule_leg_range(x2.leg_date,x2.start_time,x2.end_time,public.schedule_trip_zone(x))) THEN RAISE EXCEPTION 'Vehicle is already booked at this time; previous placement unchanged'; END IF;
  END IF;
  old_driver := l.driver_id;
  UPDATE public.trip_schedule_legs SET leg_date=_date,driver_id=_driver,vehicle_id=_vehicle,start_time=_start,end_time=_end,time_source='schedule',updated_by=auth.uid(),updated_at=now(),
    payout_cents=CASE WHEN _driver IS DISTINCT FROM old_driver THEN NULL ELSE payout_cents END,
    payout_kind=CASE WHEN _driver IS DISTINCT FROM old_driver THEN CASE WHEN referral_distribution_id IS NOT NULL THEN 'referral' END ELSE payout_kind END
  WHERE id=l.id;
  IF _leg='outbound' AND NOT partner THEN
    PERFORM set_config('app.resource_assignment_trip',t.id::text,true);
    PERFORM set_config('app.leg_mirror',t.id::text,true);
    UPDATE public.trips SET driver_id=_driver,vehicle_id=_vehicle,scheduled_start_time=_start,assignment_end_time=_end WHERE id=t.id;
    PERFORM set_config('app.leg_mirror','',true);
    PERFORM set_config('app.resource_assignment_trip','',true);
  END IF;
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(t.id,'leg_resources_assigned','mfn',jsonb_build_object('actor_id',auth.uid(),'workspace_id',ws,'leg',_leg,'leg_id',l.id,'date',_date,'driver_id',_driver,'vehicle_id',_vehicle,'start',_start,'end',_end));
  IF _leg<>'outbound' OR partner THEN
    FOREACH dr IN ARRAY ARRAY[old_driver,_driver] LOOP
      IF dr IS NULL THEN CONTINUE; END IF;
      INSERT INTO public.account_security_audit(user_id,workspace_id,event_type,driver_ids,range_start,range_end,result,correlation_id,details)
      VALUES(auth.uid(),ws,'schedule_driver_changed',ARRAY[dr],_date,_date,'saved',t.id,jsonb_build_object('driverId',dr,'date',_date,'time',_start,'leg',_leg,'legId',l.id,'kind',CASE WHEN dr IS NOT DISTINCT FROM _driver THEN 'assignment_changed' ELSE 'assignment_removed' END))
      RETURNING id INTO ev; evs := evs || to_jsonb(ev::text);
      EXIT WHEN old_driver IS NOT DISTINCT FROM _driver;
    END LOOP;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('trip_id',x2.trip_id,'leg',x2.leg_key,'date',x2.leg_date,'start',x2.start_time,'end',x2.end_time)),'[]') INTO ov
  FROM public.trip_schedule_legs x2 JOIN public.trips x ON x.id=x2.trip_id
  WHERE _driver IS NOT NULL AND x2.driver_id=_driver AND x2.retired_at IS NULL AND x2.status='scheduled' AND x2.leg_date BETWEEN _date-1 AND _date+1 AND x2.id<>l.id AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND zr && public.schedule_leg_range(x2.leg_date,x2.start_time,x2.end_time,public.schedule_trip_zone(x));
  RETURN jsonb_build_object('overlaps',ov,'events',evs,'leg_id',l.id);
END $$;

/** Per-leg driver payout (cents, separate from fare). W-2/W-9 for the performing provider's driver. */
CREATE OR REPLACE FUNCTION public.set_schedule_leg_payout(_leg uuid, _cents integer, _kind text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.trip_schedule_legs;
BEGIN
  IF _kind NOT IN ('w2','w9') OR _cents IS NULL OR _cents<0 OR _cents>10000000 THEN RAISE EXCEPTION 'Enter a payout amount and W-2 or W-9'; END IF;
  SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_leg AND retired_at IS NULL FOR UPDATE;
  IF l.id IS NULL OR NOT public.network_workspace_access(coalesce(l.performing_workspace_id,l.workspace_id),true) THEN RAISE EXCEPTION 'Leg payout permission required'; END IF;
  IF l.driver_id IS NULL THEN RAISE EXCEPTION 'Assign a driver before setting the payout'; END IF;
  IF l.payout_cents IS NOT DISTINCT FROM _cents AND l.payout_kind IS NOT DISTINCT FROM _kind THEN RETURN jsonb_build_object('ok',true,'unchanged',true); END IF;
  UPDATE public.trip_schedule_legs SET payout_cents=_cents,payout_kind=_kind,payout_set_by=auth.uid(),payout_set_at=now(),updated_at=now() WHERE id=l.id;
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(l.trip_id,'leg_payout_set','mfn',jsonb_build_object('actor_id',auth.uid(),'leg_id',l.id,'driver_id',l.driver_id,'cents',_cents,'kind',_kind,'previous_cents',l.payout_cents));
  RETURN jsonb_build_object('ok',true,'unchanged',false);
END $$;

/** Idempotent completion of one leg by its performing provider; siblings and the booking status are untouched. */
CREATE OR REPLACE FUNCTION public.complete_schedule_leg(_leg uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.trip_schedule_legs; ts text; remaining int;
BEGIN
  SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_leg AND retired_at IS NULL FOR UPDATE;
  IF l.id IS NULL OR NOT public.network_workspace_access(coalesce(l.performing_workspace_id,l.workspace_id),true) THEN RAISE EXCEPTION 'Leg completion permission required'; END IF;
  IF l.status='completed' THEN RETURN jsonb_build_object('ok',true,'already',true,'completed_at',l.completed_at); END IF;
  SELECT status INTO ts FROM public.trips WHERE id=l.trip_id;
  IF l.status='canceled' OR ts IN ('canceled','cancelled','no_show') THEN RAISE EXCEPTION 'Canceled legs cannot be completed'; END IF;
  IF l.driver_id IS NULL THEN RAISE EXCEPTION 'Assign a driver before completing this leg'; END IF;
  UPDATE public.trip_schedule_legs SET status='completed',completed_at=now(),completed_by=auth.uid(),updated_at=now() WHERE id=l.id;
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(l.trip_id,'leg_completed','mfn',jsonb_build_object('actor_id',auth.uid(),'leg_id',l.id,'leg',l.leg_key,'driver_id',l.driver_id,'performing_workspace_id',coalesce(l.performing_workspace_id,l.workspace_id)));
  SELECT count(*) INTO remaining FROM public.trip_schedule_legs WHERE trip_id=l.trip_id AND retired_at IS NULL AND status='scheduled';
  RETURN jsonb_build_object('ok',true,'already',false,'remaining',remaining);
END $$;

CREATE OR REPLACE FUNCTION public.referral_legs_available(_d uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT NOT EXISTS(SELECT 1 FROM public.trip_distributions d CROSS JOIN LATERAL unnest(d.leg_ids) lid LEFT JOIN public.trip_schedule_legs l ON l.id=lid
    WHERE d.id=_d AND (l.id IS NULL OR l.trip_id<>d.trip_id OR l.retired_at IS NOT NULL OR l.status<>'scheduled' OR (l.referral_distribution_id IS NOT NULL AND l.referral_distribution_id<>_d))) $$;

/** On acceptance: the selected legs (or all, for whole-booking referrals) move to the accepting provider once; repeated calls change nothing. */
CREATE OR REPLACE FUNCTION public.apply_referral_legs(_d uuid, _trip uuid, _ws uuid, _amount integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ids uuid[]; n int; share int; rem int; k int := 0; lid uuid;
BEGIN
  PERFORM public.reconcile_trip_legs(_trip);
  SELECT coalesce(d.leg_ids,(SELECT array_agg(id ORDER BY sequence) FROM public.trip_schedule_legs WHERE trip_id=_trip AND retired_at IS NULL AND status='scheduled')) INTO ids FROM public.trip_distributions d WHERE d.id=_d;
  IF ids IS NULL OR array_length(ids,1) IS NULL THEN RETURN; END IF;
  IF EXISTS(SELECT 1 FROM public.trip_schedule_legs WHERE id=ANY(ids) AND referral_distribution_id=_d) THEN RETURN; END IF;
  IF EXISTS(SELECT 1 FROM unnest(ids) x LEFT JOIN public.trip_schedule_legs l ON l.id=x WHERE l.id IS NULL OR l.trip_id<>_trip OR l.retired_at IS NOT NULL OR l.status<>'scheduled' OR l.referral_distribution_id IS NOT NULL) THEN RAISE EXCEPTION 'Referral legs are no longer available'; END IF;
  n := array_length(ids,1); share := coalesce(_amount,0)/n; rem := coalesce(_amount,0)-share*n;
  FOR lid IN SELECT id FROM public.trip_schedule_legs WHERE id=ANY(ids) ORDER BY sequence LOOP
    UPDATE public.trip_schedule_legs SET performing_workspace_id=_ws, referral_distribution_id=_d, referral_amount_cents=share+CASE WHEN k=0 THEN rem ELSE 0 END,
      driver_id=NULL, vehicle_id=NULL, payout_cents=NULL, payout_kind='referral', updated_at=now() WHERE id=lid;
    k := k+1;
  END LOOP;
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(_trip,'legs_referred','mfn',jsonb_build_object('actor_id',auth.uid(),'distribution_id',_d,'workspace_id',_ws,'legs',to_jsonb(ids),'amount_cents',_amount));
END $$;
REVOKE EXECUTE ON FUNCTION public.apply_referral_legs(uuid,uuid,uuid,integer) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.referral_legs_available(uuid) FROM public, anon, authenticated;

/** New distributions take their leg scope from the creating call; overlapping open or accepted referrals for the same leg are refused; offers show only the first referred leg's general route. */
CREATE OR REPLACE FUNCTION public.guard_referral_leg_scope() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE eff uuid[]; f public.trip_schedule_legs; total int;
BEGIN
  IF NEW.trip_id IS NULL THEN RETURN NEW; END IF;
  NEW.leg_ids := coalesce(NEW.leg_ids, nullif(current_setting('app.referral_legs',true),'')::uuid[]);
  PERFORM public.reconcile_trip_legs(NEW.trip_id);
  SELECT count(*) INTO total FROM public.trip_schedule_legs WHERE trip_id=NEW.trip_id AND retired_at IS NULL;
  IF NEW.leg_ids IS NOT NULL THEN
    SELECT array_agg(DISTINCT x ORDER BY x) INTO NEW.leg_ids FROM unnest(NEW.leg_ids) x;
    IF EXISTS(SELECT 1 FROM unnest(NEW.leg_ids) x LEFT JOIN public.trip_schedule_legs l ON l.id=x WHERE l.id IS NULL OR l.trip_id<>NEW.trip_id OR l.retired_at IS NOT NULL OR l.status<>'scheduled') THEN RAISE EXCEPTION 'Choose active legs of this booking'; END IF;
    IF array_length(NEW.leg_ids,1)=total THEN NEW.leg_ids := NULL; END IF;
  END IF;
  eff := coalesce(NEW.leg_ids,(SELECT array_agg(id) FROM public.trip_schedule_legs WHERE trip_id=NEW.trip_id AND retired_at IS NULL));
  IF EXISTS(SELECT 1 FROM public.trip_schedule_legs WHERE id=ANY(eff) AND referral_distribution_id IS NOT NULL)
     OR EXISTS(SELECT 1 FROM public.trip_distributions o WHERE o.trip_id=NEW.trip_id AND o.status IN ('ready','offers_sent','negotiating','needs_attention','provider_selected') AND (o.leg_ids IS NULL OR NEW.leg_ids IS NULL OR o.leg_ids && NEW.leg_ids)) THEN
    RAISE EXCEPTION 'One of these legs is already offered or referred';
  END IF;
  IF NEW.leg_ids IS NOT NULL THEN
    SELECT * INTO f FROM public.trip_schedule_legs WHERE id=ANY(NEW.leg_ids) ORDER BY sequence LIMIT 1;
    NEW.pickup_area := coalesce(nullif(f.from_city,''),NEW.pickup_area); NEW.destination_area := coalesce(nullif(f.to_city,''),NEW.destination_area);
    NEW.pickup_date := f.leg_date; NEW.pickup_time := coalesce(f.start_time,NEW.pickup_time);
    IF array_length(NEW.leg_ids,1)=1 THEN NEW.trip_type := 'one_way'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_referral_leg_scope() FROM public, anon, authenticated;
CREATE TRIGGER trip_distributions_leg_scope BEFORE INSERT ON public.trip_distributions FOR EACH ROW EXECUTE FUNCTION public.guard_referral_leg_scope();

/** Owned-trip referral of one, several or all legs, through the existing preparation path. Retries with the same terms return the same referral. */
CREATE OR REPLACE FUNCTION public.prepare_leg_referral(_trip uuid, _legs uuid[], _amount integer, _expires timestamptz, _terms text, _refund text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid; want uuid[]; total int; got uuid[];
BEGIN
  IF _legs IS NULL OR array_length(_legs,1) IS NULL THEN RAISE EXCEPTION 'Choose at least one leg'; END IF;
  PERFORM 1 FROM public.trips WHERE id=_trip FOR UPDATE;
  PERFORM public.reconcile_trip_legs(_trip);
  SELECT array_agg(DISTINCT x ORDER BY x) INTO want FROM unnest(_legs) x;
  SELECT count(*) INTO total FROM public.trip_schedule_legs WHERE trip_id=_trip AND retired_at IS NULL;
  IF array_length(want,1)=total THEN want := NULL; END IF;
  SELECT id INTO did FROM public.trip_distributions WHERE trip_id=_trip AND leg_ids IS NOT DISTINCT FROM want AND amount_cents=_amount AND expires_at=_expires AND selected_offer_id IS NULL AND acting_person_id=auth.uid() LIMIT 1;
  IF did IS NOT NULL THEN IF NOT public.network_source_access(did,true) THEN RAISE EXCEPTION 'Referral unavailable'; END IF; RETURN did; END IF;
  PERFORM set_config('app.referral_legs',coalesce(want::text,''),true);
  did := public.prepare_owned_trip_referral(_trip,_amount,_expires,_terms,_refund);
  PERFORM set_config('app.referral_legs','',true);
  SELECT leg_ids INTO got FROM public.trip_distributions WHERE id=did;
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION 'A referral with these terms already covers different legs; change the expiration and try again'; END IF;
  RETURN did;
END $$;

/** Source managers choose legs to refer; general route fields only. */
CREATE OR REPLACE FUNCTION public.trip_referral_legs(_trip uuid) RETURNS TABLE(id uuid, leg_key text, seq integer, from_city text, to_city text, leg_date date, start_time time, status text, held boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; ws uuid;
BEGIN
  SELECT * INTO t FROM public.trips WHERE trips.id=_trip;
  ws := public.schedule_trip_workspace(t);
  IF t.id IS NULL OR ws IS NULL OR NOT public.network_workspace_access(ws,true) THEN RAISE EXCEPTION 'Trip sharing permission required'; END IF;
  PERFORM public.reconcile_trip_legs(_trip);
  RETURN QUERY SELECT l.id,l.leg_key,l.sequence,l.from_city,l.to_city,l.leg_date,l.start_time,l.status,
    (l.referral_distribution_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.trip_distributions o WHERE o.trip_id=_trip AND o.status IN ('ready','offers_sent','negotiating','needs_attention','provider_selected') AND (o.leg_ids IS NULL OR l.id=ANY(o.leg_ids))))
  FROM public.trip_schedule_legs l WHERE l.trip_id=_trip AND l.retired_at IS NULL ORDER BY l.sequence;
END $$;

/** Accepted referred legs for the performing provider: only those legs, never sibling legs or the rest of the booking. */
CREATE OR REPLACE FUNCTION public.partner_referral_legs(_ws uuid, _from date, _to date) RETURNS TABLE(id uuid, trip_id uuid, leg_key text, seq integer, leg_count integer, leg_date date, start_time time, end_time time, driver_id uuid, vehicle_id uuid, status text, from_address text, from_city text, to_address text, to_city text, payout_cents integer, payout_kind text, referral_amount_cents integer, patient text, transport_type text, booking_ref text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.network_workspace_access(_ws,false) OR _to < _from OR _to - _from > 62 THEN RAISE EXCEPTION 'Workspace access required'; END IF;
  RETURN QUERY SELECT l.id,l.trip_id,l.leg_key,l.sequence,(SELECT count(*)::int FROM public.trip_schedule_legs s WHERE s.referral_distribution_id=l.referral_distribution_id AND s.retired_at IS NULL),
    l.leg_date,l.start_time,l.end_time,l.driver_id,l.vehicle_id,l.status,l.from_address,l.from_city,l.to_address,l.to_city,l.payout_cents,l.payout_kind,l.referral_amount_cents,
    (t.patient_first_name||' '||left(coalesce(t.patient_last_name,''),1)||'.')::text, t.transport_type::text, coalesce(t.display_id,t.trip_number)::text
  FROM public.trip_schedule_legs l JOIN public.trips t ON t.id=l.trip_id
  WHERE l.performing_workspace_id=_ws AND l.referral_distribution_id IS NOT NULL AND l.retired_at IS NULL AND l.leg_date BETWEEN _from AND _to;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_schedule_leg_payout(uuid,integer,text), public.complete_schedule_leg(uuid), public.prepare_leg_referral(uuid,uuid[],integer,timestamptz,text,text), public.trip_referral_legs(uuid), public.partner_referral_legs(uuid,date,date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_schedule_leg_payout(uuid,integer,text), public.complete_schedule_leg(uuid), public.prepare_leg_referral(uuid,uuid[],integer,timestamptz,text,text), public.trip_referral_legs(uuid), public.partner_referral_legs(uuid,date,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.network_accept_offer(_offer uuid, _approve boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE o public.provider_trip_offers; d public.trip_distributions; tid uuid; comp record; previous_flag text; acceptor uuid; BEGIN PERFORM 1 FROM public.trip_network_settings WHERE id=true FOR SHARE; SELECT distribution_id INTO tid FROM public.provider_trip_offers WHERE id=_offer; SELECT * INTO d FROM public.trip_distributions WHERE id=tid FOR UPDATE; SELECT * INTO o FROM public.provider_trip_offers WHERE id=_offer FOR UPDATE; IF o.id IS NULL OR d.id IS NULL OR d.selected_workspace_id IS NOT NULL OR d.status NOT IN ('ready','offers_sent','negotiating','needs_attention') OR d.expires_at<=now() OR o.expires_at<=now() OR o.status NOT IN ('pending','revised','countered') THEN RETURN jsonb_build_object('ok',false,'error','This offer is no longer available'); END IF; IF _approve THEN IF NOT public.network_source_access(d.id,true) OR o.status<>'countered' THEN RAISE EXCEPTION 'Counteroffer approval permission required'; END IF; SELECT actor_id INTO acceptor FROM public.trip_offer_negotiations WHERE offer_id=o.id AND side='provider' AND action='counter' ORDER BY created_at DESC LIMIT 1; ELSE IF NOT public.network_workspace_access(o.provider_workspace_id,true) OR o.status='countered' THEN RAISE EXCEPTION 'Offer acceptance permission required'; END IF; acceptor:=auth.uid(); END IF; IF NOT EXISTS(SELECT 1 FROM public.workspaces w JOIN public.provider_network_profiles np ON np.workspace_id=w.id WHERE w.id=o.provider_workspace_id AND w.account_type='provider' AND w.status='active' AND w.provider_verified AND NOT w.is_test_account AND np.nearby_opt_in AND np.service_base_verified_at IS NOT NULL AND np.service_base_lat BETWEEN -90 AND 90 AND np.service_base_lng BETWEEN -180 AND 180 AND d.capability=ANY(np.approved_service_types) AND (np.eligibility_expires_at IS NULL OR np.eligibility_expires_at>now()) AND public.haversine_miles(d.pickup_lat,d.pickup_lng,np.service_base_lat,np.service_base_lng)<=(SELECT radius_miles FROM public.trip_distribution_waves WHERE id=o.wave_id)) THEN RETURN jsonb_build_object('ok',false,'error','This offer is no longer available'); END IF; PERFORM 1 FROM public.workspaces WHERE id IN(d.source_workspace_id,o.provider_workspace_id) ORDER BY id FOR SHARE;PERFORM 1 FROM public.provider_network_profiles WHERE workspace_id=o.provider_workspace_id FOR SHARE;IF d.funding_required AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d.funding_versions) v WHERE v->>'funded'='true' AND (v->>'offerVersionAmountCents')::integer=o.amount_cents AND v->>'acceptedAt' IS NOT NULL) THEN RETURN jsonb_build_object('ok',false,'error','This offer is no longer available');END IF;IF NOT EXISTS(SELECT 1 FROM public.workspace_members m JOIN public.user_profiles p ON p.user_id=m.user_id WHERE m.workspace_id=o.provider_workspace_id AND m.user_id=acceptor AND m.removed_at IS NULL AND p.status='active' AND p.deleted_at IS NULL AND NOT p.is_test_account AND (m.role IN ('owner','admin') OR m.can_manage_trips)) THEN RETURN jsonb_build_object('ok',false,'error','This offer is no longer available');END IF;IF NOT d.pilot_wave OR public.pilot_scope_reason(d.id,o.provider_workspace_id)<>'' OR NOT public.provider_network_entitled(o.provider_workspace_id) OR NOT EXISTS(SELECT 1 FROM public.network_acceptance_candidates(d.id,(SELECT radius_miles FROM public.trip_distribution_waves WHERE id=o.wave_id),o.id) c WHERE c.workspace=o.provider_workspace_id AND c.excluded='') THEN PERFORM public.network_audit(d.id,o.id,'acceptance_unavailable',jsonb_build_object('reason','Current pilot or eligibility evidence failed'));RETURN jsonb_build_object('ok',false,'error','This offer is no longer available');END IF;IF d.trip_id IS NOT NULL THEN PERFORM 1 FROM public.trips WHERE id=d.trip_id FOR UPDATE;IF NOT EXISTS(SELECT 1 FROM public.trips WHERE id=d.trip_id AND (d.leg_ids IS NOT NULL OR (driver_id IS NULL AND vehicle_id IS NULL)) AND network_provider_workspace_id IS NULL AND trip_kind='passenger' AND status NOT IN ('completed','canceled','cancelled')) OR (d.leg_ids IS NOT NULL AND NOT public.referral_legs_available(d.id)) THEN RETURN jsonb_build_object('ok',false,'error','This offer is no longer available');END IF;END IF;IF d.request_id IS NOT NULL THEN PERFORM 1 FROM public.ride_requests WHERE id=d.request_id FOR UPDATE;IF NOT EXISTS(SELECT 1 FROM public.ride_requests WHERE id=d.request_id AND assigned_provider_id IS NULL AND NOT is_test AND trip_kind='passenger' AND status NOT IN ('canceled','cancelled','completed','declined','unavailable')) THEN RETURN jsonb_build_object('ok',false,'error','This offer is no longer available');END IF;END IF;previous_flag:=coalesce(current_setting('app.network_write',true),''); PERFORM set_config('app.network_write','true',true); tid:=d.trip_id; IF d.request_id IS NOT NULL THEN IF NOT EXISTS(SELECT 1 FROM public.ride_requests WHERE id=d.request_id AND NOT is_test AND trip_kind='passenger' AND transport_type<>'delivery' AND status NOT IN ('canceled','cancelled','completed','declined','unavailable')) THEN RAISE EXCEPTION 'Source request unavailable'; END IF; SELECT coalesce(tid,promoted_trip_id) INTO tid FROM public.ride_requests WHERE id=d.request_id FOR UPDATE; END IF; IF tid IS NULL THEN tid:=public.promote_ride_request_to_trip(d.request_id); END IF; IF tid IS NULL THEN RAISE EXCEPTION 'Source trip unavailable'; END IF; IF d.leg_ids IS NULL THEN UPDATE public.trips SET network_provider_workspace_id=o.provider_workspace_id,network_distribution_id=d.id,network_status='reserved',reservation_state=CASE WHEN pickup_date<current_date THEN 'past' ELSE 'unconfirmed' END WHERE id=tid AND network_provider_workspace_id IS NULL AND status NOT IN ('canceled','cancelled','completed','no_show'); IF NOT FOUND THEN RAISE EXCEPTION 'Source trip no longer available'; END IF; END IF; PERFORM public.apply_referral_legs(d.id,tid,o.provider_workspace_id,o.amount_cents); UPDATE public.trip_distributions SET selected_workspace_id=o.provider_workspace_id,selected_offer_id=o.id,accepted_by=acceptor,approved_by=auth.uid(),status='provider_selected',trip_id=tid,updated_at=now() WHERE id=d.id; UPDATE public.provider_trip_offers SET status='accepted',accepted_by=acceptor,approved_by=auth.uid(),updated_at=now() WHERE id=o.id; FOR comp IN SELECT id,provider_workspace_id FROM public.provider_trip_offers WHERE distribution_id=d.id AND id<>o.id AND status IN ('pending','countered','revised') LOOP UPDATE public.provider_trip_offers SET status='closed',updated_at=now() WHERE id=comp.id; PERFORM public.network_notify(comp.provider_workspace_id,'Offer no longer available',comp.id,false); END LOOP; INSERT INTO public.trip_offer_negotiations(offer_id,actor_id,actor_mfn_id,side,action,amount_cents) VALUES(o.id,auth.uid(),(SELECT mfn_id FROM public.user_profiles WHERE user_id=auth.uid()),CASE WHEN _approve THEN 'source' ELSE 'provider' END,'accept',o.amount_cents); PERFORM public.network_audit(d.id,o.id,'provider_selected',jsonb_build_object('provider_workspace_id',o.provider_workspace_id,'trip_id',tid,'amount_cents',o.amount_cents)); PERFORM public.network_notify(o.provider_workspace_id,CASE WHEN _approve THEN 'Counteroffer accepted' ELSE 'Provider selected' END,o.id,false); IF d.source_workspace_id IS NOT NULL THEN PERFORM public.network_notify(d.source_workspace_id,'Provider selected',o.id,false); END IF; PERFORM public.network_audit(d.id,o.id,'trip_assignment_reserved',jsonb_build_object('trip_id',tid,'amount_cents',o.amount_cents,'offer_version',o.updated_at));PERFORM public.network_notify(o.provider_workspace_id,'Trip assigned',o.id,true);PERFORM set_config('app.network_write',previous_flag,true); RETURN jsonb_build_object('ok',true,'trip_id',tid); END $function$;

-- Materialize current legs for existing active bookings (current state only; no history is invented).
DO $$ DECLARE r record; BEGIN FOR r IN SELECT id FROM public.trips WHERE trip_kind='passenger' AND status NOT IN ('completed','canceled','cancelled','no_show') LOOP BEGIN PERFORM public.reconcile_trip_legs(r.id); EXCEPTION WHEN OTHERS THEN RAISE WARNING 'skip %', r.id; END; END LOOP; END $$;