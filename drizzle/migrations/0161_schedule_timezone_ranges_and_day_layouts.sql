-- Timezone-aware leg ranges: recorded zone, communication zone, then Florida pickup locality; unresolved zones compare local times so checks never skip.
CREATE OR REPLACE FUNCTION public.schedule_trip_zone(_t public.trips) RETURNS text LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE c text := lower(regexp_replace(coalesce(_t.pickup_city,''),'[^A-Za-z ]','','g')); k text := lower(regexp_replace(regexp_replace(coalesce(_t.pickup_county,''),'\s+[Cc]ounty$',''),'[^A-Za-z ]','','g'));
BEGIN
  IF _t.pickup_timezone ~ '^(America|Pacific)/[A-Za-z_/]+$' AND EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_t.pickup_timezone) THEN RETURN _t.pickup_timezone; END IF;
  IF _t.communication_timezone ~ '^(America|Pacific)/[A-Za-z_/]+$' AND EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_t.communication_timezone) THEN RETURN _t.communication_timezone; END IF;
  IF upper(coalesce(_t.pickup_state,'')) IN ('FL','FLORIDA') THEN
    c := btrim(c); k := btrim(k);
    IF c = ANY(ARRAY['pensacola','milton','gulf breeze','navarre','pace','cantonment','century','crestview','fort walton beach','destin','niceville','valparaiso','mary esther','shalimar','defuniak springs','freeport','miramar beach','santa rosa beach','bonifay','chipley','panama city','panama city beach','lynn haven','callaway','springfield','parker','mexico beach','marianna','graceville','sneads','blountstown','wewahitchka']) OR k = ANY(ARRAY['escambia','santa rosa','okaloosa','walton','holmes','washington','bay','jackson','calhoun']) THEN RETURN 'America/Chicago'; END IF;
    IF k='gulf' THEN RETURN NULL; END IF;
    IF c<>'' OR k<>'' THEN RETURN 'America/New_York'; END IF;
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.schedule_trip_zone(public.trips) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.schedule_leg_range(_date date, _start time, _end time, _zone text) RETURNS tstzrange LANGUAGE sql STABLE SET search_path=public AS $$
  SELECT CASE WHEN _date IS NULL OR _start IS NULL OR _end IS NULL OR _start=_end THEN NULL
    ELSE tstzrange(((_date+_start)::timestamp AT TIME ZONE coalesce(_zone,'UTC')),(((CASE WHEN _end<_start THEN _date+1 ELSE _date END)+_end)::timestamp AT TIME ZONE coalesce(_zone,'UTC')),'[)') END
$$;
REVOKE EXECUTE ON FUNCTION public.schedule_leg_range(date,time,time,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.schedule_leg_range(date,time,time,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.assign_schedule_leg(_trip uuid, _leg text, _date date, _driver uuid, _vehicle uuid, _start time, _end time)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; ws uuid; v public.vehicles; d public.drivers; svc text; dow text; shift jsonb; ov jsonb; zr tstzrange; old_driver uuid; evs jsonb := '[]'::jsonb; ev uuid; dr uuid;
BEGIN
  IF _leg !~ '^(outbound|return|stop-[0-9]{1,2})$' THEN RAISE EXCEPTION 'Unknown leg'; END IF;
  SELECT * INTO t FROM public.trips WHERE id=_trip FOR UPDATE;
  IF t.id IS NULL OR t.trip_kind<>'passenger' OR t.status IN ('completed','canceled','cancelled','no_show') THEN RAISE EXCEPTION 'An active passenger trip is required'; END IF;
  ws := public.schedule_trip_workspace(t);
  IF ws IS NULL OR NOT public.network_workspace_access(ws,true) THEN RAISE EXCEPTION 'Provider workspace trip management permission required'; END IF;
  IF _leg='return' AND NOT coalesce(t.round_trip,false) THEN RAISE EXCEPTION 'This booking has no return leg'; END IF;
  IF _leg LIKE 'stop-%' AND jsonb_array_length(coalesce(t.additional_stops,'[]'))<=substr(_leg,6)::int THEN RAISE EXCEPTION 'This booking has no such leg'; END IF;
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
    IF EXISTS(SELECT 1 FROM public.trip_schedule_legs l JOIN public.trips x ON x.id=l.trip_id WHERE l.vehicle_id=_vehicle AND l.leg_date BETWEEN _date-1 AND _date+1 AND NOT (l.trip_id=_trip AND l.leg_key=_leg) AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND zr && public.schedule_leg_range(l.leg_date,l.start_time,l.end_time,public.schedule_trip_zone(x))) THEN RAISE EXCEPTION 'Vehicle is already booked at this time; previous placement unchanged'; END IF;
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
  SELECT coalesce(jsonb_agg(jsonb_build_object('trip_id',l.trip_id,'leg',l.leg_key,'date',l.leg_date,'start',l.start_time,'end',l.end_time)),'[]') INTO ov
  FROM public.trip_schedule_legs l JOIN public.trips x ON x.id=l.trip_id
  WHERE _driver IS NOT NULL AND l.driver_id=_driver AND l.leg_date BETWEEN _date-1 AND _date+1 AND NOT (l.trip_id=_trip AND l.leg_key=_leg) AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND zr && public.schedule_leg_range(l.leg_date,l.start_time,l.end_time,public.schedule_trip_zone(x));
  RETURN jsonb_build_object('overlaps',ov,'events',evs);
END $$;

-- Daily board layout: column order (own, contractor and referral column ids) and day-only vehicle overrides. Never changes permanent driver defaults.
CREATE TABLE public.schedule_day_layouts (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  service_date date NOT NULL,
  column_order uuid[] NOT NULL DEFAULT '{}',
  vehicle_overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, service_date)
);
GRANT SELECT ON public.schedule_day_layouts TO authenticated;
GRANT ALL ON public.schedule_day_layouts TO service_role;
ALTER TABLE public.schedule_day_layouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY schedule_day_layout_read ON public.schedule_day_layouts FOR SELECT TO authenticated USING (public.network_workspace_access(workspace_id, false));

CREATE OR REPLACE FUNCTION public.set_schedule_day_layout(_workspace uuid, _date date, _order uuid[], _vehicles jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE k text; val text;
BEGIN
  IF NOT public.network_workspace_access(_workspace,true) THEN RAISE EXCEPTION 'Provider workspace schedule permission required'; END IF;
  IF coalesce(array_length(_order,1),0) > 400 THEN RAISE EXCEPTION 'Too many columns'; END IF;
  IF jsonb_typeof(coalesce(_vehicles,'{}'::jsonb))<>'object' THEN RAISE EXCEPTION 'Invalid vehicle overrides'; END IF;
  FOR k, val IN SELECT key, value #>> '{}' FROM jsonb_each(coalesce(_vehicles,'{}'::jsonb)) LOOP
    IF NOT EXISTS(SELECT 1 FROM public.drivers WHERE id::text=k AND workspace_id=_workspace) THEN RAISE EXCEPTION 'Day vehicle overrides apply to this workspace''s drivers only'; END IF;
    IF val IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.vehicles WHERE id::text=val AND workspace_id=_workspace AND status='active' AND public.business_record_access(_workspace,'vehicles',id,'read')) THEN RAISE EXCEPTION 'Active workspace vehicle required'; END IF;
  END LOOP;
  INSERT INTO public.schedule_day_layouts(workspace_id,service_date,column_order,vehicle_overrides,updated_by,updated_at)
  VALUES(_workspace,_date,coalesce(_order,'{}'),coalesce(_vehicles,'{}'::jsonb),auth.uid(),now())
  ON CONFLICT (workspace_id,service_date) DO UPDATE SET column_order=EXCLUDED.column_order,vehicle_overrides=EXCLUDED.vehicle_overrides,updated_by=EXCLUDED.updated_by,updated_at=now();
END $$;
REVOKE EXECUTE ON FUNCTION public.set_schedule_day_layout(uuid,date,uuid[],jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_schedule_day_layout(uuid,date,uuid[],jsonb) TO authenticated;