CREATE TABLE public.trip_schedule_legs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  leg_key text NOT NULL CHECK (leg_key ~ '^(outbound|return|stop-[0-9]{1,2})$'),
  workspace_id uuid NOT NULL,
  leg_date date NOT NULL,
  driver_id uuid,
  vehicle_id uuid,
  start_time time,
  end_time time,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, leg_key)
);
CREATE INDEX trip_schedule_legs_day ON public.trip_schedule_legs(workspace_id, leg_date);
CREATE INDEX trip_schedule_legs_driver ON public.trip_schedule_legs(driver_id, leg_date);
GRANT SELECT ON public.trip_schedule_legs TO authenticated;
GRANT ALL ON public.trip_schedule_legs TO service_role;
ALTER TABLE public.trip_schedule_legs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Workspace trip viewers read legs" ON public.trip_schedule_legs FOR SELECT TO authenticated USING (public.network_workspace_access(workspace_id, false));

CREATE OR REPLACE FUNCTION public.schedule_trip_workspace(_t public.trips) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE ws uuid;
BEGIN
  ws := coalesce(_t.contractor_assigned_workspace_id, _t.network_provider_workspace_id);
  IF ws IS NULL THEN SELECT r.workspace_id INTO ws FROM public.ride_requests r WHERE r.id=_t.ride_request_id AND r.provider_owned_operation; END IF;
  IF ws IS NULL AND (_t.created_by=auth.uid() OR _t.assigned_to=auth.uid()) THEN
    SELECT CASE WHEN count(*)=1 THEN min(m.workspace_id::text)::uuid END INTO ws FROM public.workspace_members m JOIN public.workspaces w ON w.id=m.workspace_id
    WHERE m.user_id=auth.uid() AND m.removed_at IS NULL AND w.account_type='provider' AND w.status='active';
  END IF;
  RETURN ws;
END $$;
REVOKE EXECUTE ON FUNCTION public.schedule_trip_workspace(public.trips) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.assign_schedule_leg(_trip uuid, _leg text, _date date, _driver uuid, _vehicle uuid, _start time, _end time)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; ws uuid; v public.vehicles; d public.drivers; svc text; dow text; shift jsonb; ov jsonb;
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
  INSERT INTO public.trip_schedule_legs(trip_id,leg_key,workspace_id,leg_date,driver_id,vehicle_id,start_time,end_time,updated_by,updated_at)
  VALUES(_trip,_leg,ws,_date,_driver,_vehicle,_start,_end,auth.uid(),now())
  ON CONFLICT (trip_id,leg_key) DO UPDATE SET leg_date=EXCLUDED.leg_date,driver_id=EXCLUDED.driver_id,vehicle_id=EXCLUDED.vehicle_id,start_time=EXCLUDED.start_time,end_time=EXCLUDED.end_time,updated_by=EXCLUDED.updated_by,updated_at=now(),workspace_id=EXCLUDED.workspace_id;
  IF _leg='outbound' THEN
    PERFORM set_config('app.resource_assignment_trip',t.id::text,true);
    UPDATE public.trips SET driver_id=_driver,vehicle_id=_vehicle,scheduled_start_time=_start,assignment_end_time=_end WHERE id=t.id;
    PERFORM set_config('app.resource_assignment_trip','',true);
  END IF;
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(t.id,'leg_resources_assigned','mfn',jsonb_build_object('actor_id',auth.uid(),'workspace_id',ws,'leg',_leg,'date',_date,'driver_id',_driver,'vehicle_id',_vehicle,'start',_start,'end',_end));
  SELECT coalesce(jsonb_agg(jsonb_build_object('trip_id',l.trip_id,'leg',l.leg_key,'start',l.start_time,'end',l.end_time)),'[]') INTO ov
  FROM public.trip_schedule_legs l JOIN public.trips x ON x.id=l.trip_id
  WHERE _driver IS NOT NULL AND l.driver_id=_driver AND l.leg_date=_date AND NOT (l.trip_id=_trip AND l.leg_key=_leg) AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND l.start_time<_end AND l.end_time>_start;
  RETURN jsonb_build_object('overlaps',ov);
END $$;
REVOKE EXECUTE ON FUNCTION public.assign_schedule_leg(uuid,text,date,uuid,uuid,time,time) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.assign_schedule_leg(uuid,text,date,uuid,uuid,time,time) TO authenticated;

CREATE TABLE public.driver_availability_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_workspace_id uuid NOT NULL,
  partner_workspace_id uuid NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_workspace_id, partner_workspace_id),
  CHECK (owner_workspace_id <> partner_workspace_id)
);
GRANT SELECT ON public.driver_availability_shares TO authenticated;
GRANT ALL ON public.driver_availability_shares TO service_role;
ALTER TABLE public.driver_availability_shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner managers read shares" ON public.driver_availability_shares FOR SELECT TO authenticated USING (public.network_workspace_access(owner_workspace_id, true));

CREATE OR REPLACE FUNCTION public.set_driver_availability_share(_owner uuid, _partner uuid, _enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.network_workspace_access(_owner,true) THEN RAISE EXCEPTION 'Workspace management permission required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.workspaces WHERE id=_partner AND account_type='provider' AND status='active') THEN RAISE EXCEPTION 'Active partner provider required'; END IF;
  INSERT INTO public.driver_availability_shares(owner_workspace_id,partner_workspace_id,enabled,updated_by) VALUES(_owner,_partner,_enabled,auth.uid())
  ON CONFLICT(owner_workspace_id,partner_workspace_id) DO UPDATE SET enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,updated_at=now();
END $$;
REVOKE EXECUTE ON FUNCTION public.set_driver_availability_share(uuid,uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_driver_availability_share(uuid,uuid,boolean) TO authenticated;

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
    AND NOT (d.availability->>'mode'='weekly' AND coalesce((d.availability->'days'->(extract(dow FROM _date)::int::text)->>'off')::boolean, d.availability->'days'->(extract(dow FROM _date)::int::text) IS NULL));
END $$;
REVOKE EXECUTE ON FUNCTION public.shared_partner_drivers(uuid,date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.shared_partner_drivers(uuid,date) TO authenticated;