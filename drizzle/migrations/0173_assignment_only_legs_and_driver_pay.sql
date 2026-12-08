ALTER TABLE public.trip_schedule_legs ADD COLUMN IF NOT EXISTS payout_source text CHECK (payout_source IN ('booking','schedule'));
COMMENT ON COLUMN public.trip_schedule_legs.payout_source IS 'booking = set in the booking form (W-9/referral); kept across driver placement changes.';

-- Board writes are assignment-only: date/time always mirror the booking once known; payouts set from the booking survive placement changes.
CREATE OR REPLACE FUNCTION public.lock_leg_booking_fields() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NEW.booking_date IS NOT NULL THEN
    NEW.leg_date := NEW.booking_date; NEW.start_time := NEW.booking_start; NEW.end_time := NEW.booking_end; NEW.time_source := 'booking';
  END IF;
  IF TG_OP='UPDATE' AND OLD.payout_source='booking' AND coalesce(current_setting('app.leg_payout_write',true),'')<>'booking' THEN
    NEW.payout_cents := OLD.payout_cents; NEW.payout_kind := OLD.payout_kind; NEW.payout_source := 'booking';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lock_leg_booking_fields ON public.trip_schedule_legs;
CREATE TRIGGER lock_leg_booking_fields BEFORE INSERT OR UPDATE ON public.trip_schedule_legs FOR EACH ROW EXECUTE FUNCTION public.lock_leg_booking_fields();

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
    IF EXISTS(SELECT 1 FROM public.trip_schedule_legs x2 JOIN public.trips x ON x.id=x2.trip_id WHERE x2.vehicle_id=_vehicle AND x2.retired_at IS NULL AND x2.status='scheduled' AND x2.leg_date BETWEEN ld-1 AND ld+1 AND x2.id<>l.id AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND zr && public.schedule_leg_range(x2.leg_date,x2.start_time,x2.end_time,public.schedule_trip_zone(x))) THEN RAISE EXCEPTION 'Vehicle is already booked at this time; previous placement unchanged'; END IF;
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
  WHERE _driver IS NOT NULL AND x2.driver_id=_driver AND x2.retired_at IS NULL AND x2.status='scheduled' AND x2.leg_date BETWEEN ld-1 AND ld+1 AND x2.id<>l.id AND x.status NOT IN ('completed','canceled','cancelled','no_show') AND zr && public.schedule_leg_range(x2.leg_date,x2.start_time,x2.end_time,public.schedule_trip_zone(x));
  RETURN jsonb_build_object('overlaps',ov,'events',evs,'leg_id',l.id);
END $$;

/** W-9/referral payout for one leg from the booking form; works before a driver is placed. NULL clears it. */
CREATE OR REPLACE FUNCTION public.set_booking_leg_payout(_leg uuid, _cents integer, _kind text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.trip_schedule_legs;
BEGIN
  IF _cents IS NOT NULL AND (_kind NOT IN ('w9','referral') OR _cents<0 OR _cents>10000000) THEN RAISE EXCEPTION 'Enter a W-9 or referral payout amount'; END IF;
  SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_leg AND retired_at IS NULL FOR UPDATE;
  IF l.id IS NULL OR NOT public.network_workspace_access(coalesce(l.performing_workspace_id,l.workspace_id),true) THEN RAISE EXCEPTION 'Leg payout permission required'; END IF;
  IF l.status<>'scheduled' THEN RAISE EXCEPTION 'Completed legs keep their recorded payout'; END IF;
  IF l.payout_cents IS NOT DISTINCT FROM _cents AND (l.payout_kind IS NOT DISTINCT FROM _kind OR _cents IS NULL) THEN RETURN jsonb_build_object('ok',true,'unchanged',true); END IF;
  PERFORM set_config('app.leg_payout_write','booking',true);
  UPDATE public.trip_schedule_legs SET payout_cents=_cents,payout_kind=CASE WHEN _cents IS NULL THEN NULL ELSE _kind END,payout_source=CASE WHEN _cents IS NULL THEN NULL ELSE 'booking' END,payout_set_by=auth.uid(),payout_set_at=now(),updated_at=now() WHERE id=l.id;
  PERFORM set_config('app.leg_payout_write','',true);
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(l.trip_id,'leg_payout_set','mfn',jsonb_build_object('actor_id',auth.uid(),'leg_id',l.id,'cents',_cents,'kind',_kind,'source','booking','previous_cents',l.payout_cents));
  RETURN jsonb_build_object('ok',true,'unchanged',false);
END $$;
REVOKE EXECUTE ON FUNCTION public.set_booking_leg_payout(uuid,integer,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_booking_leg_payout(uuid,integer,text) TO authenticated;

-- W-2 pay settings.
CREATE TABLE public.provider_w2_pay_settings (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  pay_basis text NOT NULL DEFAULT 'hourly' CHECK (pay_basis IN ('hourly','per_leg')),
  rate_cents integer NOT NULL DEFAULT 0 CHECK (rate_cents >= 0 AND rate_cents <= 1000000),
  overtime_weekly_hours numeric(5,2) NOT NULL DEFAULT 40 CHECK (overtime_weekly_hours > 0 AND overtime_weekly_hours <= 168),
  overtime_multiplier numeric(4,2) NOT NULL DEFAULT 1.5 CHECK (overtime_multiplier >= 1 AND overtime_multiplier <= 5),
  updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.provider_w2_pay_settings TO authenticated;
GRANT ALL ON public.provider_w2_pay_settings TO service_role;
ALTER TABLE public.provider_w2_pay_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers manage W-2 pay settings" ON public.provider_w2_pay_settings FOR ALL TO authenticated
  USING (public.network_workspace_access(workspace_id,true)) WITH CHECK (public.network_workspace_access(workspace_id,true));

CREATE TABLE public.driver_pay_overrides (
  driver_id uuid PRIMARY KEY REFERENCES public.drivers(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  pay_basis text CHECK (pay_basis IN ('hourly','per_leg')),
  rate_cents integer CHECK (rate_cents >= 0 AND rate_cents <= 1000000),
  updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.driver_pay_overrides TO authenticated;
GRANT ALL ON public.driver_pay_overrides TO service_role;
ALTER TABLE public.driver_pay_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers manage driver pay overrides" ON public.driver_pay_overrides FOR ALL TO authenticated
  USING (public.network_workspace_access(workspace_id,true)) WITH CHECK (public.network_workspace_access(workspace_id,true) AND EXISTS(SELECT 1 FROM public.drivers d WHERE d.id=driver_id AND d.workspace_id=driver_pay_overrides.workspace_id));

CREATE TABLE public.driver_approved_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
  work_date date NOT NULL, start_time time NOT NULL, end_time time NOT NULL CHECK (end_time > start_time),
  approved_by uuid, approved_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (driver_id, work_date));
COMMENT ON TABLE public.driver_approved_shifts IS 'Provider-approved actual W-2 shift span per day; gaps between legs count, overlapping legs are not counted twice.';
GRANT SELECT, INSERT, UPDATE, DELETE ON public.driver_approved_shifts TO authenticated;
GRANT ALL ON public.driver_approved_shifts TO service_role;
ALTER TABLE public.driver_approved_shifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers manage approved shifts" ON public.driver_approved_shifts FOR ALL TO authenticated
  USING (public.network_workspace_access(workspace_id,true)) WITH CHECK (public.network_workspace_access(workspace_id,true) AND EXISTS(SELECT 1 FROM public.drivers d WHERE d.id=driver_id AND d.workspace_id=driver_approved_shifts.workspace_id));

/** A connected driver's own approved shifts with the effective W-2 terms for that employer. */
CREATE OR REPLACE FUNCTION public.my_driver_w2_hours() RETURNS TABLE(work_date date,start_time time,end_time time,driver_id uuid,provider_name text,pay_basis text,rate_cents integer,overtime_weekly_hours numeric,overtime_multiplier numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT a.work_date,a.start_time,a.end_time,a.driver_id,coalesce(w.display_name,w.legal_business_name)::text,
  coalesce(o.pay_basis,s.pay_basis,'hourly'),coalesce(o.rate_cents,s.rate_cents,0),coalesce(s.overtime_weekly_hours,40),coalesce(s.overtime_multiplier,1.5)
FROM public.driver_approved_shifts a JOIN public.drivers d ON d.id=a.driver_id
JOIN public.driver_account_links l ON l.driver_id=d.id AND l.workspace_id=d.workspace_id AND l.status='connected' AND l.user_id=auth.uid()
JOIN public.workspaces w ON w.id=a.workspace_id
LEFT JOIN public.provider_w2_pay_settings s ON s.workspace_id=a.workspace_id LEFT JOIN public.driver_pay_overrides o ON o.driver_id=a.driver_id
WHERE d.user_id=auth.uid() AND coalesce(d.employment_type,'') NOT IN ('independent_contractor')
ORDER BY a.work_date $$;
REVOKE EXECUTE ON FUNCTION public.my_driver_w2_hours() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_driver_w2_hours() TO authenticated;