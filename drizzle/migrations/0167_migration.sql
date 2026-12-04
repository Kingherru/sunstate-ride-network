CREATE OR REPLACE FUNCTION public.operating_area_of(_ws uuid)
 RETURNS TABLE(city text, state text, zip text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT coalesce(nullif(p.location_city,''), a->>'locality')::text,
         nullif(upper(a->>'state'),'')::text,
         coalesce(nullif(p.location_zip,''), nullif(a->>'postalCode',''))::text
  FROM public.provider_network_profiles p
  LEFT JOIN LATERAL (SELECT x FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.regional_service_areas->'areas')='array' THEN p.regional_service_areas->'areas' ELSE '[]'::jsonb END) x WHERE nullif(x->>'state','') IS NOT NULL LIMIT 1) t(a) ON true
  WHERE p.workspace_id=_ws;
$$;
REVOKE ALL ON FUNCTION public.operating_area_of(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_operating_location(_ws uuid)
 RETURNS TABLE(city text, state text, zip text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT o.city,o.state,o.zip FROM public.operating_area_of(_ws) o WHERE public.network_workspace_access(_ws,false); $$;

CREATE OR REPLACE FUNCTION public.shared_partner_drivers(_ws uuid, _date date)
 RETURNS TABLE(driver_id uuid, partner_workspace_id uuid, display_name text, city text, state text, zip text, day_start text, day_end text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.network_workspace_access(_ws,false) THEN RAISE EXCEPTION 'Workspace access required'; END IF;
  -- Partner business operating/service-area location only; unknown stays NULL.
  RETURN QUERY
  SELECT d.id, d.workspace_id, (d.first_name || ' ' || left(coalesce(d.last_name,''),1) || '.')::text,
    o.city, o.state, o.zip,
    CASE WHEN d.availability->>'mode'='weekly' THEN d.availability->'days'->(extract(dow FROM _date)::int::text)->>'start' END,
    CASE WHEN d.availability->>'mode'='weekly' THEN d.availability->'days'->(extract(dow FROM _date)::int::text)->>'end' END
  FROM public.driver_availability_shares s JOIN public.drivers d ON d.workspace_id=s.owner_workspace_id
  LEFT JOIN LATERAL public.operating_area_of(s.owner_workspace_id) o ON true
  WHERE s.partner_workspace_id=_ws AND s.enabled AND d.status='active' AND NOT public.driver_on_vacation(d.id,_date)
    AND EXISTS(SELECT 1 FROM public.account_business_connections c WHERE c.active AND ((c.workspace_a=s.owner_workspace_id AND c.workspace_b=_ws) OR (c.workspace_b=s.owner_workspace_id AND c.workspace_a=_ws)))
    AND NOT (d.availability->>'mode'='weekly' AND coalesce((d.availability->'days'->(extract(dow FROM _date)::int::text)->>'off')::boolean, d.availability->'days'->(extract(dow FROM _date)::int::text) IS NULL));
END $function$;

-- Parent booking completes only when every active (non-retired, non-canceled) leg is completed.
CREATE OR REPLACE FUNCTION public.complete_schedule_leg(_leg uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE l public.trip_schedule_legs; ts text; remaining int; parent_done boolean := false;
BEGIN
  SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_leg AND retired_at IS NULL FOR UPDATE;
  IF l.id IS NULL OR NOT public.network_workspace_access(coalesce(l.performing_workspace_id,l.workspace_id),true) THEN RAISE EXCEPTION 'Leg completion permission required'; END IF;
  IF l.status='completed' THEN RETURN jsonb_build_object('ok',true,'already',true,'completed_at',l.completed_at); END IF;
  SELECT status INTO ts FROM public.trips WHERE id=l.trip_id;
  IF l.status='canceled' OR ts IN ('canceled','cancelled','no_show') THEN RAISE EXCEPTION 'Canceled legs cannot be completed'; END IF;
  IF l.driver_id IS NULL THEN RAISE EXCEPTION 'Assign a driver before completing this leg'; END IF;
  UPDATE public.trip_schedule_legs SET status='completed',completed_at=now(),completed_by=auth.uid(),updated_at=now() WHERE id=l.id;
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(l.trip_id,'leg_completed','mfn',jsonb_build_object('actor_id',auth.uid(),'leg_id',l.id,'leg',l.leg_key,'driver_id',l.driver_id,'performing_workspace_id',coalesce(l.performing_workspace_id,l.workspace_id)));
  PERFORM 1 FROM public.trips WHERE id=l.trip_id FOR UPDATE;
  SELECT count(*) INTO remaining FROM public.trip_schedule_legs WHERE trip_id=l.trip_id AND retired_at IS NULL AND status NOT IN ('completed','canceled');
  IF remaining=0 AND ts IS DISTINCT FROM 'completed' THEN
    UPDATE public.trips SET status='completed', updated_at=now() WHERE id=l.trip_id AND status IS DISTINCT FROM 'completed';
    parent_done := FOUND;
    IF parent_done THEN INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(l.trip_id,'booking_completed_all_legs','mfn',jsonb_build_object('actor_id',auth.uid())); END IF;
  END IF;
  RETURN jsonb_build_object('ok',true,'already',false,'remaining',remaining,'booking_completed',parent_done);
END $function$;