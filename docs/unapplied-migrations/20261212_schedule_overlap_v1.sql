-- Version 1. UNAPPLIED. Ordinary resource overlap is advisory; all independent eligibility checks retained.
BEGIN;
CREATE OR REPLACE FUNCTION public.assign_schedule_leg(_trip uuid, _leg text, _date date, _driver uuid, _vehicle uuid, _start time, _end time)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; ws uuid; v public.vehicles; d public.drivers; svc text; dow text; shift jsonb; ov jsonb; zr tstzrange; old_driver uuid; evs jsonb := '[]'::jsonb; ev uuid; dr uuid; l public.trip_schedule_legs; partner boolean := false; ld date; st time; en time;
BEGIN
  -- _date/_start/_end are accepted for older callers and ignored: placement never changes booked times.
  IF _leg !~ '^(outbound|return|stop-[0-9]{1,2})$' THEN RAISE EXCEPTION 'Unknown leg'; END IF;
  SELECT * INTO t FROM public.trips WHERE id=_trip FOR UPDATE;
  IF t.id IS NULL OR t.trip_kind<>'passenger' OR t.status IN ('completed','canceled','cancelled','no_show') THEN RAISE EXCEPTION 'An active passenger trip is required'; END IF;
  PERFORM public.reconcile_trip_legs(_trip);
  SELECT * INTO l FROM public.trip_schedule_legs WHERE trip_id=_trip AND leg_key=_leg AND retired_at IS NULL FOR UPDATE;
  IF l.id IS NULL THEN RAISE EXCEPTION 'This booking has no such leg'; END IF;
  IF l.status<>'scheduled' THEN RAISE EXCEPTION 'Completed or canceled legs cannot be moved'; END IF;
  ld := coalesce(l.booking_date,l.leg_date); st := CASE WHEN l.booking_date IS NOT NULL THEN l.booking_start ELSE l.start_time END; en := CASE WHEN l.booking_date IS NOT NULL THEN l.booking_end ELSE l.end_time END;
  ws := public.schedule_trip_workspace(t);
  IF l.referral_distribution_id IS NOT NULL AND l.performing_workspace_id IS NOT NULL AND l.performing_workspace_id IS DISTINCT FROM ws THEN ws := l.performing_workspace_id; partner := true; END IF;
  IF ws IS NULL OR NOT public.network_workspace_access(ws,true) THEN RAISE EXCEPTION 'Provider workspace trip management permission required'; END IF;
  IF _driver IS NOT NULL AND (st IS NULL OR en IS NULL OR en=st) THEN RAISE EXCEPTION 'Review this leg''s times in the booking before scheduling'; END IF;
  zr := public.schedule_leg_range(ld,st,en,public.schedule_trip_zone(t));
  svc := CASE WHEN t.transport_type='gurney' THEN 'stretcher' ELSE t.transport_type END;
  IF _driver IS NOT NULL THEN
    SELECT * INTO d FROM public.drivers WHERE id=_driver AND workspace_id=ws FOR UPDATE;
    IF d.id IS NULL OR NOT public.business_record_access(ws,'drivers',_driver,'read') OR NOT public.provider_driver_available(_driver,ws,svc,ld) THEN RAISE EXCEPTION 'Active eligible driver in this workspace required (off duty, vacation or service mismatch)'; END IF;
    IF d.availability->>'mode'='weekly' THEN
      dow := extract(dow FROM ld)::int::text; shift := d.availability->'days'->dow;
      IF shift IS NULL OR coalesce((shift->>'off')::boolean,false) OR st < coalesce(shift->>'start','09:00')::time OR en < st OR en > coalesce(shift->>'end','17:00')::time THEN RAISE EXCEPTION 'Driver is off duty for this leg time'; END IF;
    END IF;
  END IF;
  IF _vehicle IS NOT NULL THEN
    SELECT * INTO v FROM public.vehicles WHERE id=_vehicle AND workspace_id=ws FOR UPDATE;
    IF v.id IS NULL OR v.status<>'active' OR NOT public.business_record_access(ws,'vehicles',_vehicle,'read') OR NOT public.pass4p_service_eligible(ws,svc,_vehicle) OR v.capacity<coalesce(t.passenger_count,1) THEN RAISE EXCEPTION 'Active eligible workspace vehicle required'; END IF;
  END IF;
  old_driver := l.driver_id;
  IF old_driver IS NOT DISTINCT FROM _driver AND l.vehicle_id IS NOT DISTINCT FROM _vehicle THEN
    -- Idempotent retry: nothing changes, overlaps still reported below.
    NULL;
  ELSE
    UPDATE public.trip_schedule_legs SET driver_id=_driver,vehicle_id=_vehicle,updated_by=auth.uid(),updated_at=now(),
      payout_cents=CASE WHEN _driver IS DISTINCT FROM old_driver THEN NULL ELSE payout_cents END,
      payout_kind=CASE WHEN _driver IS DISTINCT FROM old_driver THEN CASE WHEN referral_distribution_id IS NOT NULL THEN 'referral' END ELSE payout_kind END
    WHERE id=l.id;
    IF _leg='outbound' AND NOT partner THEN
      PERFORM set_config('app.resource_assignment_trip',t.id::text,true);
      PERFORM set_config('app.leg_mirror',t.id::text,true);
      UPDATE public.trips SET driver_id=_driver,vehicle_id=_vehicle WHERE id=t.id;
      PERFORM set_config('app.leg_mirror','',true);
      PERFORM set_config('app.resource_assignment_trip','',true);
    END IF;
    INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(t.id,'leg_resources_assigned','mfn',jsonb_build_object('actor_id',auth.uid(),'workspace_id',ws,'leg',_leg,'leg_id',l.id,'date',ld,'driver_id',_driver,'vehicle_id',_vehicle,'start',st,'end',en));
    IF _leg<>'outbound' OR partner THEN
      FOREACH dr IN ARRAY ARRAY[old_driver,_driver] LOOP
        IF dr IS NULL THEN CONTINUE; END IF;
        INSERT INTO public.account_security_audit(user_id,workspace_id,event_type,driver_ids,range_start,range_end,result,correlation_id,details)
        VALUES(auth.uid(),ws,'schedule_driver_changed',ARRAY[dr],ld,ld,'saved',t.id,jsonb_build_object('driverId',dr,'date',ld,'time',st,'leg',_leg,'legId',l.id,'kind',CASE WHEN dr IS NOT DISTINCT FROM _driver THEN 'assignment_changed' ELSE 'assignment_removed' END))
        RETURNING id INTO ev; evs := evs || to_jsonb(ev::text);
        EXIT WHEN old_driver IS NOT DISTINCT FROM _driver;
      END LOOP;
    END IF;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('trip_id',x2.trip_id,'leg',x2.leg_key,'date',x2.leg_date,'start',x2.start_time,'end',x2.end_time)),'[]') INTO ov
  FROM public.trip_schedule_legs x2 JOIN public.trips x ON x.id=x2.trip_id
  WHERE ((_driver IS NOT NULL AND x2.driver_id=_driver) OR (_vehicle IS NOT NULL AND x2.vehicle_id=_vehicle)) AND x2.retired_at IS NULL AND x2.status='scheduled' AND x2.leg_date BETWEEN ld-1 AND ld+1 AND x2.id<>l.id AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND (CASE WHEN public.schedule_trip_zone(t) IS NOT NULL AND public.schedule_trip_zone(x) IS NOT NULL THEN zr && public.schedule_leg_range(x2.leg_date,x2.start_time,x2.end_time,public.schedule_trip_zone(x)) ELSE tsrange(ld+st,ld+en+CASE WHEN en<st THEN interval '1 day' ELSE interval '0' END,'[)') && tsrange(x2.leg_date+x2.start_time,x2.leg_date+x2.end_time+CASE WHEN x2.end_time<x2.start_time THEN interval '1 day' ELSE interval '0' END,'[)') END);
  RETURN jsonb_build_object('overlaps',ov,'events',evs,'leg_id',l.id);
END $$;
COMMIT;
