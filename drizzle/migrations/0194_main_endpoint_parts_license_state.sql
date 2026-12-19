-- Main-trip endpoint parts (unit/suite and entry code for pickup and drop-off) and driver licence issuing state. Additive only; no rows changed.
ALTER TABLE public.ride_requests
 ADD COLUMN pickup_unit text CHECK (char_length(pickup_unit)<=60),
 ADD COLUMN pickup_access_code text CHECK (char_length(pickup_access_code)<=40),
 ADD COLUMN dropoff_unit text CHECK (char_length(dropoff_unit)<=60),
 ADD COLUMN dropoff_access_code text CHECK (char_length(dropoff_access_code)<=40);
ALTER TABLE public.trips
 ADD COLUMN pickup_unit text CHECK (char_length(pickup_unit)<=60),
 ADD COLUMN pickup_access_code text CHECK (char_length(pickup_access_code)<=40),
 ADD COLUMN dropoff_unit text CHECK (char_length(dropoff_unit)<=60),
 ADD COLUMN dropoff_access_code text CHECK (char_length(dropoff_access_code)<=40);
ALTER TABLE public.drivers ADD COLUMN license_state text CHECK (license_state ~ '^[A-Z]{2}$');

-- Request -> trip: every conversion path carries the four parts without rewriting the promotion routine.
CREATE FUNCTION public.trips_copy_endpoint_parts() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.ride_request_id IS NOT NULL AND NEW.pickup_unit IS NULL AND NEW.pickup_access_code IS NULL AND NEW.dropoff_unit IS NULL AND NEW.dropoff_access_code IS NULL THEN
  SELECT r.pickup_unit,r.pickup_access_code,r.dropoff_unit,r.dropoff_access_code
   INTO NEW.pickup_unit,NEW.pickup_access_code,NEW.dropoff_unit,NEW.dropoff_access_code
  FROM public.ride_requests r WHERE r.id=NEW.ride_request_id;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.trips_copy_endpoint_parts() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER trips_copy_endpoint_parts BEFORE INSERT ON public.trips FOR EACH ROW EXECUTE FUNCTION public.trips_copy_endpoint_parts();

-- One place for which stored parts belong to each end of a leg. Private parts are released by the callers' own flag only.
CREATE FUNCTION public.leg_endpoint_parts(t public.trips,_key text,_seq integer,_from boolean,_stop jsonb) RETURNS TABLE(unit text,building text,access text)
LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT
  CASE WHEN (_from AND _seq=0) OR (NOT _from AND _key='return') THEN coalesce(nullif(t.pickup_unit,''),t.pickup_address_details)
       WHEN _from AND _key='return' THEN coalesce(nullif(t.return_pickup_suite,''),t.dropoff_unit)
       WHEN (_from AND _seq=1) OR (NOT _from AND _seq=0) THEN t.dropoff_unit
       ELSE coalesce(_stop->>'addressDetails',_stop->>'unit',_stop->>'apartment',_stop->>'suite') END,
  CASE WHEN (_from AND _seq=0) OR (NOT _from AND _key='return') THEN CASE WHEN nullif(t.pickup_unit,'') IS NOT NULL THEN t.pickup_address_details END
       WHEN _from AND _key='return' THEN t.return_pickup_building
       WHEN (_from AND _seq=1) OR (NOT _from AND _seq=0) THEN NULL
       ELSE _stop->>'building' END,
  CASE WHEN (_from AND _seq=0) OR (NOT _from AND _key='return') THEN t.pickup_access_code
       WHEN (_from AND (_key='return' OR _seq=1)) OR (NOT _from AND _seq=0) THEN t.dropoff_access_code
       ELSE coalesce(_stop->>'accessCode',_stop->>'access_code') END
$$;
REVOKE ALL ON FUNCTION public.leg_endpoint_parts(public.trips,text,integer,boolean,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.leg_endpoint_parts(public.trips,text,integer,boolean,jsonb) TO authenticated,service_role;

-- Assigned driver: same legs and rule as 0193, now including the main trip's unit and entry codes.
CREATE OR REPLACE FUNCTION public.my_driver_leg_endpoints(_from date,_to date) RETURNS TABLE(leg_id uuid, pickup jsonb, dropoff jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH mine AS (SELECT d.id FROM public.drivers d JOIN public.driver_account_links a ON a.driver_id=d.id AND a.workspace_id=d.workspace_id WHERE d.user_id=auth.uid() AND a.user_id=auth.uid() AND a.status='connected')
 SELECT l.id,
  public.network_referral_address(l.from_address,l.from_city,
   CASE WHEN l.sequence=0 THEN t.pickup_state WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_state ELSE fs.e->>'state' END,
   CASE WHEN l.sequence=0 THEN t.pickup_zip WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_zip ELSE fs.e->>'zip' END,
   fp.unit,fp.building,fp.access,true),
  public.network_referral_address(l.to_address,l.to_city,
   CASE WHEN l.leg_key='return' THEN t.pickup_state WHEN l.sequence=0 AND jsonb_array_length(st.stops)=0 THEN t.dropoff_state ELSE ts.e->>'state' END,
   CASE WHEN l.leg_key='return' THEN t.pickup_zip WHEN l.sequence=0 AND jsonb_array_length(st.stops)=0 THEN t.dropoff_zip ELSE ts.e->>'zip' END,
   tp.unit,tp.building,tp.access,true)
 FROM public.trip_schedule_legs l JOIN mine m ON m.id=l.driver_id JOIN public.trips t ON t.id=l.trip_id
 CROSS JOIN LATERAL (SELECT CASE WHEN jsonb_typeof(t.additional_stops)='array' THEN t.additional_stops ELSE '[]'::jsonb END AS stops) st
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(st.stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence) ts ON true
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(st.stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence-1) fs ON true
 CROSS JOIN LATERAL public.leg_endpoint_parts(t,l.leg_key,l.sequence,true,fs.e) fp
 CROSS JOIN LATERAL public.leg_endpoint_parts(t,l.leg_key,l.sequence,false,ts.e) tp
 WHERE auth.uid() IS NOT NULL AND _from IS NOT NULL AND _to IS NOT NULL AND _to>=_from AND _to-_from<=366
  AND l.retired_at IS NULL AND l.status<>'canceled' AND t.status NOT IN ('canceled','cancelled','no_show')
  AND l.leg_date BETWEEN _from AND _to
$$;

-- Referral legs: identical output, with the main trip's unit and entry codes released only when the caller's existing _private flag is true (after acceptance).
CREATE OR REPLACE FUNCTION public.network_referral_legs(_distribution uuid, _private boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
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
  'estimatedMiles',CASE WHEN t.leg_miles IS NOT NULL AND t.leg_miles[l.sequence+1] IS NOT NULL THEN t.leg_miles[l.sequence+1]
   WHEN total=1 THEN coalesce(t.distance_miles,t.estimated_miles)
   WHEN coalesce(ts.e->>'distanceMiles',ts.e->>'distance_miles',ts.e->>'miles','') ~ '^[0-9]+(\.[0-9]+)?$'
   THEN coalesce(ts.e->>'distanceMiles',ts.e->>'distance_miles',ts.e->>'miles')::numeric END,
  'pickup',public.network_referral_address(l.from_address,l.from_city,
   CASE WHEN l.sequence=0 THEN t.pickup_state WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_state ELSE fs.e->>'state' END,
   CASE WHEN l.sequence=0 THEN t.pickup_zip WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_zip ELSE fs.e->>'zip' END,
   fp.unit,fp.building,fp.access,_private),
  'dropoff',public.network_referral_address(l.to_address,l.to_city,
   CASE WHEN l.leg_key='return' THEN t.pickup_state WHEN l.sequence=0 AND jsonb_array_length(stops)=0 THEN t.dropoff_state ELSE ts.e->>'state' END,
   CASE WHEN l.leg_key='return' THEN t.pickup_zip WHEN l.sequence=0 AND jsonb_array_length(stops)=0 THEN t.dropoff_zip ELSE ts.e->>'zip' END,
   tp.unit,tp.building,tp.access,_private)
 ) ORDER BY l.sequence),'[]'::jsonb)
 FROM public.trip_schedule_legs l
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence) ts ON true
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence-1) fs ON true
 CROSS JOIN LATERAL public.leg_endpoint_parts(t,l.leg_key,l.sequence,true,fs.e) fp
 CROSS JOIN LATERAL public.leg_endpoint_parts(t,l.leg_key,l.sequence,false,ts.e) tp
 WHERE l.trip_id=t.id AND l.retired_at IS NULL AND (d.leg_ids IS NULL OR l.id=ANY(d.leg_ids)));
END $function$;

-- Driver's own licence facts for each connected provider (no number, no path).
CREATE FUNCTION public.my_driver_license() RETURNS TABLE(driver_id uuid, license_state text, license_file_id uuid, license_file_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT d.id,d.license_state,e.id,e.file_name
 FROM public.driver_account_links l JOIN public.drivers d ON d.id=l.driver_id AND d.workspace_id=l.workspace_id AND d.user_id=auth.uid()
 LEFT JOIN LATERAL (SELECT x.id,x.file_name FROM public.driver_employee_documents x WHERE x.driver_id=d.id AND x.workspace_id=d.workspace_id ORDER BY x.created_at DESC,x.id DESC LIMIT 1) e ON true
 WHERE auth.uid() IS NOT NULL AND l.status='connected' AND l.user_id=auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_driver_license() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_license() TO authenticated,service_role;

-- Server-only lookup of the exact current licence document for a verified user. Signed-in callers cannot run it, so the storage path never reaches a browser.
CREATE FUNCTION public.driver_own_license_file(_user uuid,_driver uuid,_document uuid) RETURNS TABLE(document_id uuid, workspace_id uuid, storage_path text, file_name text, content_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT e.id,d.workspace_id,e.storage_path,e.file_name,e.content_type
 FROM public.drivers d JOIN public.driver_account_links l ON l.driver_id=d.id AND l.workspace_id=d.workspace_id
 CROSS JOIN LATERAL (SELECT x.* FROM public.driver_employee_documents x WHERE x.driver_id=d.id AND x.workspace_id=d.workspace_id ORDER BY x.created_at DESC,x.id DESC LIMIT 1) e
 WHERE _user IS NOT NULL AND d.id=_driver AND d.user_id=_user AND l.user_id=_user AND l.status='connected' AND e.id=_document
$$;
REVOKE ALL ON FUNCTION public.driver_own_license_file(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.driver_own_license_file(uuid,uuid,uuid) TO service_role;