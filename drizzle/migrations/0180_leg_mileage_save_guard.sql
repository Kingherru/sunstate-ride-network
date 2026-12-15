CREATE FUNCTION public.store_trip_leg_miles(_trip uuid, _snapshot jsonb, _miles numeric[], _key text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; current_snapshot jsonb;
BEGIN
 SELECT * INTO t FROM public.trips WHERE id=_trip FOR UPDATE;
 IF t.id IS NULL THEN RETURN false; END IF;
 current_snapshot:=jsonb_build_object('pickup_address',t.pickup_address,'pickup_city',t.pickup_city,'pickup_state',t.pickup_state,'pickup_zip',t.pickup_zip,'dropoff_address',t.dropoff_address,'dropoff_city',t.dropoff_city,'dropoff_state',t.dropoff_state,'dropoff_zip',t.dropoff_zip,'additional_stops',t.additional_stops,'round_trip',t.round_trip);
 IF current_snapshot IS DISTINCT FROM _snapshot THEN RETURN false; END IF;
 IF cardinality(_miles) IS DISTINCT FROM jsonb_array_length(public.canonical_trip_legs(t)) OR cardinality(_miles)>12 OR cardinality(_miles)<1 OR EXISTS(SELECT 1 FROM unnest(_miles) m WHERE m IS NULL OR m<0 OR m::text IN ('NaN','Infinity','-Infinity')) THEN RETURN false; END IF;
 UPDATE public.trips SET leg_miles=_miles,leg_miles_key=_key,leg_miles_at=now() WHERE id=_trip;
 RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.store_trip_leg_miles(uuid,jsonb,numeric[],text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.store_trip_leg_miles(uuid,jsonb,numeric[],text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.trips_clear_stale_leg_miles() FROM public,anon,authenticated;