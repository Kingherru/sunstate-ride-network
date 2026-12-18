-- Pass 6: a patient may ask the driver to wait during an appointment.
-- The request is information only: it never changes billable wait minutes (trips.wait_minutes) or any price.
ALTER TABLE public.ride_requests ADD COLUMN IF NOT EXISTS requested_wait_minutes integer;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS requested_wait_minutes integer;
COMMENT ON COLUMN public.ride_requests.requested_wait_minutes IS 'Requested driver wait at the first drop-off appointment, in minutes. A wait at a later Multi Trip stop is stored on that stop as additional_stops[n].waitMinutes. Never billed by itself.';
COMMENT ON COLUMN public.trips.requested_wait_minutes IS 'Requested driver wait copied from the request. Separate from billable wait_minutes.';
ALTER TABLE public.ride_requests ADD CONSTRAINT ride_requests_requested_wait_chk CHECK (requested_wait_minutes IS NULL OR (requested_wait_minutes BETWEEN 1 AND 1440 AND trip_kind IS DISTINCT FROM 'medical_delivery'::public.trip_kind));
ALTER TABLE public.trips ADD CONSTRAINT trips_requested_wait_chk CHECK (requested_wait_minutes IS NULL OR (requested_wait_minutes BETWEEN 1 AND 1440 AND trip_kind IS DISTINCT FROM 'medical_delivery'::public.trip_kind));

CREATE OR REPLACE FUNCTION public.promote_ride_request_to_trip(_ride_request_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r public.ride_requests;
  v_trip_id uuid;
BEGIN
  SELECT * INTO r FROM public.ride_requests WHERE id = _ride_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ride request % not found', _ride_request_id; END IF;

  INSERT INTO public.trips (
    created_by, region, status, source, ride_request_id,
    patient_first_name, patient_last_name, patient_phone, patient_email, patient_date_of_birth,
    pickup_address, pickup_city, pickup_zip, pickup_date, pickup_time, pickup_address_details,
    pickup_lat, pickup_lng,
    appointment_time, return_pickup_time, return_dropoff_time, return_date,
    dropoff_address, dropoff_city, dropoff_zip, dropoff_lat, dropoff_lng,
    transport_type, round_trip, mobility_notes, special_instructions,
    payer, payer_id, medicaid_number, medicaid_plan,
    service_level, needs_wheelchair, has_passenger,
    needs_assistance_to_vehicle, needs_surgery_signin, needs_surgery_signout,
    authorization_number, diagnosis_code,
    trip_kind,
    delivery_item_type, delivery_item_description, delivery_weight_lbs,
    delivery_temperature_sensitive, delivery_hazmat, delivery_signature_required,
    delivery_rush, delivery_recipient_name, delivery_recipient_phone,
    additional_stops, distance_miles,
    recurrence_rule, recurrence_end_date, recurrence_exceptions,
    estimated_cost_cents, estimated_duration_seconds, estimated_duration_traffic_seconds,
    route_polyline, route_computed_at,
    hipaa_ack_id, cancel_reason,
    emergency_contact_name, emergency_contact_phone,
    requested_wait_minutes
  ) VALUES (
    r.requester_user_id, NULL, 'open', 'manual', r.id,
    r.patient_first_name, r.patient_last_name, r.patient_phone, r.patient_email, r.patient_date_of_birth,
    r.pickup_address, r.pickup_city, r.pickup_zip, r.pickup_date, r.pickup_time, r.pickup_address_details,
    r.pickup_lat, r.pickup_lng,
    NULLIF(r.appointment_time,'')::time,
    NULLIF(r.return_pickup_time,'')::time,
    NULLIF(r.return_dropoff_time,'')::time,
    r.return_date,
    r.dropoff_address, r.dropoff_city, r.dropoff_zip, r.dropoff_lat, r.dropoff_lng,
    r.transport_type, r.round_trip, r.mobility_notes, r.special_instructions,
    r.payer, r.payer_id, r.medicaid_number, r.medicaid_plan,
    r.service_level, COALESCE(r.needs_wheelchair,false), COALESCE(r.has_passenger,false),
    COALESCE(r.needs_assistance_to_vehicle,false), COALESCE(r.needs_surgery_signin,false), COALESCE(r.needs_surgery_signout,false),
    r.authorization_number, r.diagnosis_code,
    COALESCE(r.trip_kind, 'passenger'::public.trip_kind),
    r.delivery_item_type, r.delivery_item_description, r.delivery_weight_lbs,
    COALESCE(r.delivery_temperature_sensitive,false), COALESCE(r.delivery_hazmat,false), COALESCE(r.delivery_signature_required,false),
    COALESCE(r.delivery_rush,false), r.delivery_recipient_name, r.delivery_recipient_phone,
    COALESCE(r.additional_stops, '[]'::jsonb), r.distance_miles,
    r.recurrence_rule, r.recurrence_end_date,
    COALESCE(to_jsonb(r.recurrence_exceptions), '[]'::jsonb),
    r.estimated_cost_cents, r.estimated_duration_seconds, r.estimated_duration_traffic_seconds,
    r.route_polyline, r.route_computed_at,
    r.hipaa_ack_id, r.cancel_reason,
    NULLIF(TRIM(CONCAT_WS(' ', r.patient_first_name, r.patient_last_name)), ''),
    COALESCE(r.requester_phone, r.patient_phone),
    CASE WHEN r.trip_kind IS DISTINCT FROM 'medical_delivery'::public.trip_kind THEN r.requested_wait_minutes END
  ) RETURNING id INTO v_trip_id;

  UPDATE public.ride_requests SET promoted_trip_id = v_trip_id, promoted_at = now() WHERE id = _ride_request_id;
  RETURN v_trip_id;
END;
$function$;

-- Requested wait for one leg: the leg that arrives at the stop holding the request.
CREATE OR REPLACE FUNCTION public.trip_leg_requested_wait(_primary integer, _stops jsonb, _kind text, _leg_key text)
 RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $fn$
 SELECT CASE
  WHEN _kind = 'medical_delivery' THEN NULL
  WHEN _leg_key = 'outbound' THEN _primary
  WHEN _leg_key ~ '^stop-[0-9]{1,2}$' AND jsonb_typeof(_stops) = 'array'
   AND (_stops -> (substring(_leg_key from 6)::int) ->> 'waitMinutes') ~ '^[0-9]{1,4}$'
   THEN NULLIF(LEAST((_stops -> (substring(_leg_key from 6)::int) ->> 'waitMinutes')::int, 1440), 0)
 END $fn$;

-- The signed-in driver sees the requested wait only on a leg currently assigned to them, with that leg's own stop.
CREATE OR REPLACE FUNCTION public.my_driver_leg_wait_requests(_from date, _to date)
 RETURNS TABLE(leg_id uuid, requested_wait_minutes integer, wait_stop_address text, wait_stop_city text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
 WITH mine AS (SELECT d.id FROM public.drivers d JOIN public.driver_account_links a ON a.driver_id=d.id AND a.workspace_id=d.workspace_id WHERE d.user_id=auth.uid() AND a.user_id=auth.uid() AND a.status='connected')
 SELECT s.id, w.minutes, s.to_address::text, s.to_city::text
 FROM public.trip_schedule_legs s JOIN mine m ON m.id=s.driver_id JOIN public.trips t ON t.id=s.trip_id
 CROSS JOIN LATERAL (SELECT public.trip_leg_requested_wait(t.requested_wait_minutes, t.additional_stops, t.trip_kind::text, s.leg_key) AS minutes) w
 WHERE auth.uid() IS NOT NULL AND _from IS NOT NULL AND _to IS NOT NULL AND _to>=_from AND _to-_from<=366
  AND s.retired_at IS NULL AND s.status<>'canceled' AND t.status NOT IN ('canceled','cancelled','no_show')
  AND s.leg_date BETWEEN _from AND _to AND w.minutes IS NOT NULL
 $fn$;
REVOKE ALL ON FUNCTION public.my_driver_leg_wait_requests(date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_driver_leg_wait_requests(date,date) TO authenticated;
REVOKE ALL ON FUNCTION public.trip_leg_requested_wait(integer,jsonb,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trip_leg_requested_wait(integer,jsonb,text,text) TO authenticated;
