-- Admin request edit: same procedure, permission and history as before, with the four main-trip endpoint parts from 0194 added to the allow-list for passenger requests only. The history note keeps listing field names, never values.
CREATE OR REPLACE FUNCTION public.admin_request_action(_request uuid, _action text, _reason text DEFAULT NULL::text, _patch jsonb DEFAULT '{}'::jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE rec public.ride_requests; mfn text; clean jsonb; allowed text[] := ARRAY['pickup_address','pickup_address_details','pickup_city','pickup_zip','dropoff_address','dropoff_city','dropoff_zip','pickup_date','pickup_time','appointment_time','patient_phone','patient_email','special_instructions','delivery_instructions','mobility_notes'];
  r text := nullif(left(trim(coalesce(_reason,'')),500),'');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO rec FROM public.ride_requests WHERE id = _request FOR UPDATE;
  IF rec.id IS NULL THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF NOT (public.admin_can('requests','manage') AND public.admin_can_account(rec.workspace_id)) THEN RAISE EXCEPTION 'Not permitted'; END IF;
  IF rec.deactivated_at IS NOT NULL THEN RAISE EXCEPTION 'Request is deactivated'; END IF;
  SELECT mfn_id INTO mfn FROM public.user_profiles WHERE user_id = auth.uid();
  IF _action = 'edit' THEN
    IF rec.trip_kind IS DISTINCT FROM 'medical_delivery'::public.trip_kind AND rec.transport_type IS DISTINCT FROM 'delivery' THEN
      allowed := allowed || ARRAY['pickup_unit','pickup_access_code','dropoff_unit','dropoff_access_code'];
    END IF;
    SELECT coalesce(jsonb_object_agg(k, v), '{}'::jsonb) INTO clean FROM jsonb_each(coalesce(_patch,'{}'::jsonb)) AS e(k, v) WHERE k = ANY(allowed);
    IF clean = '{}'::jsonb THEN RAISE EXCEPTION 'No permitted changes'; END IF;
    rec := jsonb_populate_record(rec, clean);
    IF char_length(coalesce(rec.pickup_unit,''))>60 OR char_length(coalesce(rec.dropoff_unit,''))>60 OR char_length(coalesce(rec.pickup_access_code,''))>40 OR char_length(coalesce(rec.dropoff_access_code,''))>40 THEN RAISE EXCEPTION 'That value is not allowed: unit up to 60 characters, access code up to 40'; END IF;
    UPDATE public.ride_requests SET pickup_address=rec.pickup_address, pickup_address_details=rec.pickup_address_details, pickup_city=rec.pickup_city, pickup_zip=rec.pickup_zip,
      dropoff_address=rec.dropoff_address, dropoff_city=rec.dropoff_city, dropoff_zip=rec.dropoff_zip, pickup_date=rec.pickup_date, pickup_time=rec.pickup_time,
      appointment_time=rec.appointment_time, patient_phone=rec.patient_phone, patient_email=rec.patient_email, special_instructions=rec.special_instructions,
      delivery_instructions=rec.delivery_instructions, mobility_notes=rec.mobility_notes,
      pickup_unit=nullif(rec.pickup_unit,''), pickup_access_code=nullif(rec.pickup_access_code,''), dropoff_unit=nullif(rec.dropoff_unit,''), dropoff_access_code=nullif(rec.dropoff_access_code,'') WHERE id = _request;
    INSERT INTO public.request_status_events(ride_request_id, actor_user_id, actor_mfn_id, action, from_state, to_state, note)
    VALUES (_request, auth.uid(), mfn, 'edited', rec.lifecycle_state, rec.lifecycle_state, left('Updated: ' || (SELECT string_agg(k, ', ') FROM jsonb_object_keys(clean) k) || coalesce(' — ' || r, ''), 500));
    RETURN rec.lifecycle_state;
  ELSIF _action = 'deny' THEN
    IF r IS NULL THEN RAISE EXCEPTION 'A reason is required'; END IF;
    IF NOT public.request_lifecycle_allowed(rec.lifecycle_state, 'declined') THEN RAISE EXCEPTION 'That status change is not allowed'; END IF;
    UPDATE public.ride_requests SET lifecycle_state = 'declined' WHERE id = _request;
    INSERT INTO public.request_status_events(ride_request_id, actor_user_id, actor_mfn_id, action, from_state, to_state, note)
    VALUES (_request, auth.uid(), mfn, 'denied', rec.lifecycle_state, 'declined', r);
    RETURN 'declined';
  ELSIF _action = 'deactivate' THEN
    IF r IS NULL THEN RAISE EXCEPTION 'A reason is required'; END IF;
    UPDATE public.ride_requests SET deactivated_at = now() WHERE id = _request;
    INSERT INTO public.request_status_events(ride_request_id, actor_user_id, actor_mfn_id, action, from_state, to_state, note)
    VALUES (_request, auth.uid(), mfn, 'deactivated', rec.lifecycle_state, rec.lifecycle_state, r);
    RETURN rec.lifecycle_state;
  END IF;
  RAISE EXCEPTION 'Unknown action';
END $function$;