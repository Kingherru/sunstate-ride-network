CREATE OR REPLACE FUNCTION public.assign_schedule_leg(_trip uuid, _leg text, _date date, _driver uuid, _vehicle uuid, _start time, _end time)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; ws uuid; v public.vehicles; d public.drivers; svc text; dow text; shift jsonb; ov jsonb; old_driver uuid; evs jsonb := '[]'::jsonb; ev uuid; dr uuid;
BEGIN
  IF _leg !~ '^(outbound|return|stop-[0-9]{1,2})$' THEN RAISE EXCEPTION 'Unknown leg'; END IF;
  SELECT * INTO t FROM public.trips WHERE id=_trip FOR UPDATE;
  IF t.id IS NULL OR t.trip_kind<>'passenger' OR t.status IN ('completed','canceled','cancelled','no_show') THEN RAISE EXCEPTION 'An active passenger trip is required'; END IF;
  ws := public.schedule_trip_workspace(t);
  IF ws IS NULL OR NOT public.network_workspace_access(ws,true) THEN RAISE EXCEPTION 'Provider workspace trip management permission required'; END IF;
  IF _leg='return' AND NOT coalesce(t.round_trip,false) THEN RAISE EXCEPTION 'This booking has no return leg'; END IF;
  IF _leg LIKE 'stop-%' AND jsonb_array_length(coalesce(t.additional_stops,'[]'))<=substr(_leg,6)::int THEN RAISE EXCEPTION 'This booking has no such leg'; END IF;
  IF _driver IS NOT NULL AND (_start IS NULL OR _end IS NULL OR _end<=_start) THEN RAISE EXCEPTION 'Review the leg start and end time'; END IF;
  svc := CASE WHEN t.transport_type='gurney' THEN 'stretcher' ELSE t.transport_type END;
  IF _driver IS NOT NULL THEN
    SELECT * INTO d FROM public.drivers WHERE id=_driver AND workspace_id=ws FOR UPDATE;
    IF d.id IS NULL OR NOT public.business_record_access(ws,'drivers',_driver,'read') OR NOT public.provider_driver_available(_driver,ws,svc,_date) THEN RAISE EXCEPTION 'Active eligible driver in this workspace required (off duty, vacation or service mismatch)'; END IF;
    IF d.availability->>'mode'='weekly' THEN
      dow := extract(dow FROM _date)::int::text; shift := d.availability->'days'->dow;
      IF shift IS NULL OR coalesce((shift->>'off')::boolean,false) OR _start < coalesce(shift->>'start','09:00')::time OR _end > coalesce(shift->>'end','17:00')::time THEN RAISE EXCEPTION 'Driver is off duty for this leg time'; END IF;
    END IF;
  END IF;
  IF _vehicle IS NOT NULL THEN
    SELECT * INTO v FROM public.vehicles WHERE id=_vehicle AND workspace_id=ws FOR UPDATE;
    IF v.id IS NULL OR v.status<>'active' OR NOT public.business_record_access(ws,'vehicles',_vehicle,'read') OR NOT public.pass4p_service_eligible(ws,svc,_vehicle) OR v.capacity<coalesce(t.passenger_count,1) THEN RAISE EXCEPTION 'Active eligible workspace vehicle required'; END IF;
    IF EXISTS(SELECT 1 FROM public.trip_schedule_legs l JOIN public.trips x ON x.id=l.trip_id WHERE l.vehicle_id=_vehicle AND l.leg_date=_date AND NOT (l.trip_id=_trip AND l.leg_key=_leg) AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND l.start_time<_end AND l.end_time>_start) THEN RAISE EXCEPTION 'Vehicle is already booked at this time; previous placement unchanged'; END IF;
  END IF;
  SELECT driver_id INTO old_driver FROM public.trip_schedule_legs WHERE trip_id=_trip AND leg_key=_leg;
  INSERT INTO public.trip_schedule_legs(trip_id,leg_key,workspace_id,leg_date,driver_id,vehicle_id,start_time,end_time,updated_by,updated_at)
  VALUES(_trip,_leg,ws,_date,_driver,_vehicle,_start,_end,auth.uid(),now())
  ON CONFLICT (trip_id,leg_key) DO UPDATE SET leg_date=EXCLUDED.leg_date,driver_id=EXCLUDED.driver_id,vehicle_id=EXCLUDED.vehicle_id,start_time=EXCLUDED.start_time,end_time=EXCLUDED.end_time,updated_by=EXCLUDED.updated_by,updated_at=now(),workspace_id=EXCLUDED.workspace_id;
  IF _leg='outbound' THEN
    PERFORM set_config('app.resource_assignment_trip',t.id::text,true);
    UPDATE public.trips SET driver_id=_driver,vehicle_id=_vehicle,scheduled_start_time=_start,assignment_end_time=_end WHERE id=t.id;
    PERFORM set_config('app.resource_assignment_trip','',true);
  END IF;
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(t.id,'leg_resources_assigned','mfn',jsonb_build_object('actor_id',auth.uid(),'workspace_id',ws,'leg',_leg,'date',_date,'driver_id',_driver,'vehicle_id',_vehicle,'start',_start,'end',_end));
  IF _leg<>'outbound' THEN
    FOREACH dr IN ARRAY ARRAY[old_driver,_driver] LOOP
      IF dr IS NULL THEN CONTINUE; END IF;
      INSERT INTO public.account_security_audit(user_id,workspace_id,event_type,driver_ids,range_start,range_end,result,correlation_id,details)
      VALUES(auth.uid(),ws,'schedule_driver_changed',ARRAY[dr],_date,_date,'saved',t.id,jsonb_build_object('driverId',dr,'date',_date,'time',_start,'leg',_leg,'kind',CASE WHEN dr IS NOT DISTINCT FROM _driver THEN 'assignment_changed' ELSE 'assignment_removed' END))
      RETURNING id INTO ev; evs := evs || to_jsonb(ev::text);
      EXIT WHEN old_driver IS NOT DISTINCT FROM _driver;
    END LOOP;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('trip_id',l.trip_id,'leg',l.leg_key,'start',l.start_time,'end',l.end_time)),'[]') INTO ov
  FROM public.trip_schedule_legs l JOIN public.trips x ON x.id=l.trip_id
  WHERE _driver IS NOT NULL AND l.driver_id=_driver AND l.leg_date=_date AND NOT (l.trip_id=_trip AND l.leg_key=_leg) AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND l.start_time<_end AND l.end_time>_start;
  RETURN jsonb_build_object('overlaps',ov,'events',evs);
END $$;

CREATE OR REPLACE FUNCTION public.set_driver_availability_share(_owner uuid, _partner uuid, _enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.network_workspace_access(_owner,true) THEN RAISE EXCEPTION 'Workspace management permission required'; END IF;
  IF _enabled AND NOT EXISTS(SELECT 1 FROM public.account_business_connections c JOIN public.workspaces w ON w.id=_partner AND w.account_type='provider' AND w.status='active'
     WHERE c.active AND ((c.workspace_a=_owner AND c.workspace_b=_partner) OR (c.workspace_b=_owner AND c.workspace_a=_partner))) THEN RAISE EXCEPTION 'Active provider connection required'; END IF;
  INSERT INTO public.driver_availability_shares(owner_workspace_id,partner_workspace_id,enabled,updated_by) VALUES(_owner,_partner,_enabled,auth.uid())
  ON CONFLICT(owner_workspace_id,partner_workspace_id) DO UPDATE SET enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,updated_at=now();
END $$;
REVOKE EXECUTE ON FUNCTION public.set_driver_availability_share(uuid,uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_driver_availability_share(uuid,uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_driver_share_partners(_owner uuid)
RETURNS TABLE(partner_workspace_id uuid, partner_name text, enabled boolean) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.network_workspace_access(_owner,true) THEN RAISE EXCEPTION 'Workspace management permission required'; END IF;
  RETURN QUERY SELECT DISTINCT w.id, w.name::text, coalesce(s.enabled,false)
  FROM public.account_business_connections c
  JOIN public.workspaces w ON w.id = CASE WHEN c.workspace_a=_owner THEN c.workspace_b ELSE c.workspace_a END
  LEFT JOIN public.driver_availability_shares s ON s.owner_workspace_id=_owner AND s.partner_workspace_id=w.id
  WHERE c.active AND _owner IN (c.workspace_a,c.workspace_b) AND w.account_type='provider' AND w.status='active';
END $$;
REVOKE EXECUTE ON FUNCTION public.list_driver_share_partners(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.list_driver_share_partners(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.shared_partner_drivers(_ws uuid, _date date)
RETURNS TABLE(driver_id uuid, partner_workspace_id uuid, display_name text, city text, day_start text, day_end text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.network_workspace_access(_ws,false) THEN RAISE EXCEPTION 'Workspace access required'; END IF;
  RETURN QUERY
  SELECT d.id, d.workspace_id, (d.first_name || ' ' || left(coalesce(d.last_name,''),1) || '.')::text, d.city::text,
    CASE WHEN d.availability->>'mode'='weekly' THEN d.availability->'days'->(extract(dow FROM _date)::int::text)->>'start' END,
    CASE WHEN d.availability->>'mode'='weekly' THEN d.availability->'days'->(extract(dow FROM _date)::int::text)->>'end' END
  FROM public.driver_availability_shares s JOIN public.drivers d ON d.workspace_id=s.owner_workspace_id
  WHERE s.partner_workspace_id=_ws AND s.enabled AND d.status='active' AND NOT public.driver_on_vacation(d.id,_date)
    AND EXISTS(SELECT 1 FROM public.account_business_connections c WHERE c.active AND ((c.workspace_a=s.owner_workspace_id AND c.workspace_b=_ws) OR (c.workspace_b=s.owner_workspace_id AND c.workspace_a=_ws)))
    AND NOT (d.availability->>'mode'='weekly' AND coalesce((d.availability->'days'->(extract(dow FROM _date)::int::text)->>'off')::boolean, d.availability->'days'->(extract(dow FROM _date)::int::text) IS NULL));
END $$;
REVOKE EXECUTE ON FUNCTION public.shared_partner_drivers(uuid,date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.shared_partner_drivers(uuid,date) TO authenticated;