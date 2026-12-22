CREATE TABLE public.provider_profile_settings (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'FL' CHECK (state ~ '^[A-Z]{2}$'),
  zip text CHECK (zip IS NULL OR zip ~ '^\d{5}$'),
  service_zips text[] NOT NULL DEFAULT '{}',
  hours_days text NOT NULL DEFAULT 'mon_fri' CHECK (hours_days IN ('mon_fri','mon_sun','weekends','mon_sat','sat','sun')),
  hours_from text CHECK (hours_from IS NULL OR hours_from ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  hours_to text CHECK (hours_to IS NULL OR hours_to ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  vehicle_counts jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(vehicle_counts)='object'),
  services text[] NOT NULL DEFAULT '{}',
  locations jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(locations)='array' AND jsonb_array_length(locations)<=25),
  visibility jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(visibility)='object'),
  dispatcher_email text CHECK (dispatcher_email IS NULL OR length(dispatcher_email)<=254),
  ein text CHECK (ein IS NULL OR ein ~ '^\d{2}-?\d{7}$'),
  document_media jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(document_media)='object'),
  additional_fees jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(additional_fees)='array' AND jsonb_array_length(additional_fees)<=10),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cardinality(service_zips)<=200 AND cardinality(services)<=20 AND pg_column_size(locations)<=20000)
);
REVOKE ALL ON public.provider_profile_settings FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.provider_profile_settings TO authenticated;
GRANT ALL ON public.provider_profile_settings TO service_role;
ALTER TABLE public.provider_profile_settings ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_manage_provider_profile(_ws uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.can_manage_account_connections(_ws) AND EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_ws AND w.account_type='provider' AND w.status='active')
$$;
REVOKE ALL ON FUNCTION public.can_manage_provider_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_provider_profile(uuid) TO authenticated, service_role;

CREATE POLICY "Managers read own profile settings" ON public.provider_profile_settings FOR SELECT TO authenticated USING (public.can_manage_provider_profile(workspace_id));
CREATE POLICY "Managers add own profile settings" ON public.provider_profile_settings FOR INSERT TO authenticated WITH CHECK (public.can_manage_provider_profile(workspace_id) AND updated_by=auth.uid());
CREATE POLICY "Managers change own profile settings" ON public.provider_profile_settings FOR UPDATE TO authenticated USING (public.can_manage_provider_profile(workspace_id)) WITH CHECK (public.can_manage_provider_profile(workspace_id) AND updated_by=auth.uid());

-- Screened logo/banner: written only by the server after image screening passes.
CREATE TABLE public.provider_profile_images (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('logo','banner')),
  media_id uuid,
  storage_path text NOT NULL,
  content_type text NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp')),
  screened_at timestamptz NOT NULL DEFAULT now(),
  screened_by uuid,
  PRIMARY KEY (workspace_id, kind)
);
REVOKE ALL ON public.provider_profile_images FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.provider_profile_images TO service_role;
ALTER TABLE public.provider_profile_images ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Server only" ON public.provider_profile_images FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Rates v2: same append-only version history; legacy four services validated exactly as before, optional v2 block validated here.
CREATE OR REPLACE FUNCTION public.save_provider_customer_pricing_v2(_workspace uuid, _rates jsonb, _expected_version integer, _confirmed boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _current integer; _id uuid; _person text; _account text; _owner uuid; _legacy jsonb; _service text; _field text; _value jsonb; _base jsonb; _v2 jsonb; _col text; _c jsonb; _tier jsonb;
BEGIN
 IF NOT public.can_manage_provider_customer_pricing(_workspace) OR _confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Customer pricing unavailable'; END IF;
 PERFORM 1 FROM public.workspaces WHERE id=_workspace FOR UPDATE;
 SELECT COALESCE(MAX(version),0) INTO _current FROM public.provider_customer_pricing_versions WHERE workspace_id=_workspace;
 IF _expected_version IS DISTINCT FROM _current THEN RAISE EXCEPTION 'Rates changed; reload before saving'; END IF;
 IF jsonb_typeof(_rates) IS DISTINCT FROM 'object' OR pg_column_size(_rates)>200000 THEN RAISE EXCEPTION 'Invalid service rates'; END IF;
 _base := _rates - 'v2'; _v2 := _rates->'v2';
 IF (SELECT count(*) FROM jsonb_object_keys(_base))<>4 THEN RAISE EXCEPTION 'Invalid service rates'; END IF;
 FOREACH _service IN ARRAY ARRAY['ambulatory','wheelchair','stretcher','medical_delivery'] LOOP
  IF jsonb_typeof(_base->_service) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Missing service'; END IF;
  FOREACH _field IN ARRAY ARRAY['base_cents','minimum_cents','included_miles','per_mile_cents','wait_cents','wait_unit','after_hours_cents','holiday_cents','additional_stop_cents','cancellation_cents','no_show_cents','additional_passenger_cents','cold_chain_cents','signature_cents','rush_cents','round_trip','after_hours_start','after_hours_end','holidays'] LOOP
   IF NOT (_base->_service ? _field) THEN RAISE EXCEPTION 'Missing rate component'; END IF;
  END LOOP;
  IF (SELECT count(*) FROM jsonb_object_keys(_base->_service))<>19 THEN RAISE EXCEPTION 'Unknown rate component'; END IF;
  FOR _field,_value IN SELECT key,value FROM jsonb_each(_base->_service) LOOP
   IF _field IN ('wait_unit','round_trip','after_hours_start','after_hours_end','holidays') THEN CONTINUE; END IF;
   IF jsonb_typeof(_value)<>'number' OR (_value::text)::numeric<0 OR (_field<>'included_miles' AND ((_value::text)::numeric<>trunc((_value::text)::numeric) OR (_value::text)::numeric>9007199254740991)) THEN RAISE EXCEPTION 'Invalid nonnegative rate'; END IF;
  END LOOP;
  IF _base->_service->>'wait_unit' NOT IN ('minute','half_hour','hour') OR _base->_service->>'round_trip' NOT IN ('per_leg','single_pickup') OR (_base->_service->>'after_hours_start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR (_base->_service->>'after_hours_end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR jsonb_typeof(_base->_service->'holidays')<>'array' THEN RAISE EXCEPTION 'Invalid pricing behavior'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(_base->_service->'holidays') d WHERE d !~ '^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION 'Invalid holiday'; END IF;
 END LOOP;
 IF _v2 IS NOT NULL THEN
  IF jsonb_typeof(_v2)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(_v2) k WHERE k NOT IN ('ambulatory','wheelchair','stretcher','child_care','medical_delivery')) THEN RAISE EXCEPTION 'Invalid service rates'; END IF;
  FOR _service,_value IN SELECT key,value FROM jsonb_each(_v2) LOOP
   IF jsonb_typeof(_value)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(_value) k WHERE k NOT IN ('provider','connections','contractor','after_hours_start','after_hours_end','holidays'))
      OR (_value->>'after_hours_start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR (_value->>'after_hours_end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR jsonb_typeof(_value->'holidays') IS DISTINCT FROM 'array'
      OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(_value->'holidays') d WHERE d !~ '^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION 'Invalid pricing behavior'; END IF;
   FOREACH _col IN ARRAY ARRAY['provider','connections','contractor'] LOOP
    _c := _value->_col;
    IF jsonb_typeof(_c) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(_c) k WHERE k NOT IN ('base_cents','per_mile_cents','included_miles','dead_mile_cents','wait_cents','wait_unit','wait_minimum_hour','after_hours_cents','holiday_cents','additional_stop_cents','cancellation_cents','no_show_cents','additional_passenger_cents','tiers')) OR (SELECT count(*) FROM jsonb_object_keys(_c))<>14 THEN RAISE EXCEPTION 'Unknown rate component'; END IF;
    FOR _field,_tier IN SELECT key,value FROM jsonb_each(_c) LOOP
     IF _field IN ('wait_unit','wait_minimum_hour','tiers') THEN CONTINUE; END IF;
     IF jsonb_typeof(_tier)<>'number' OR (_tier::text)::numeric<0 OR (_field<>'included_miles' AND ((_tier::text)::numeric<>trunc((_tier::text)::numeric) OR (_tier::text)::numeric>9007199254740991)) THEN RAISE EXCEPTION 'Invalid nonnegative rate'; END IF;
    END LOOP;
    IF _c->>'wait_unit' NOT IN ('minute','half_hour','hour') OR jsonb_typeof(_c->'wait_minimum_hour')<>'boolean' OR jsonb_typeof(_c->'tiers')<>'array' OR jsonb_array_length(_c->'tiers')>12 THEN RAISE EXCEPTION 'Invalid pricing behavior'; END IF;
    FOR _tier IN SELECT value FROM jsonb_array_elements(_c->'tiers') LOOP
     IF jsonb_typeof(_tier)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(_tier))<>3 OR jsonb_typeof(_tier->'above_miles') IS DISTINCT FROM 'number' OR (_tier->>'above_miles')::numeric<0 OR jsonb_typeof(_tier->'per_mile_cents') IS DISTINCT FROM 'number' OR (_tier->>'per_mile_cents')::numeric<0 OR (_tier->>'per_mile_cents')::numeric<>trunc((_tier->>'per_mile_cents')::numeric) OR jsonb_typeof(_tier->'whole_trip') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid mileage tier'; END IF;
    END LOOP;
   END LOOP;
  END LOOP;
 END IF;
 SELECT mfn_id INTO _person FROM public.user_profiles WHERE user_id=auth.uid(); SELECT mfn_id INTO _account FROM public.workspaces WHERE id=_workspace;
 SELECT user_id INTO _owner FROM public.workspace_members WHERE workspace_id=_workspace AND role='owner' AND NOT is_contractor AND removed_at IS NULL ORDER BY created_at LIMIT 1;
 SELECT to_jsonb(p) INTO _legacy FROM public.provider_pricing p WHERE owner_id=_owner;
 INSERT INTO public.provider_customer_pricing_versions(workspace_id,version,created_by,person_mfn_id,workspace_mfn_id,rates,legacy_snapshot) VALUES(_workspace,_current+1,auth.uid(),_person,_account,_rates,CASE WHEN _current=0 THEN _legacy ELSE NULL END) RETURNING id INTO _id;
 RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.save_provider_customer_pricing_v2(uuid,jsonb,integer,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_provider_customer_pricing_v2(uuid,jsonb,integer,boolean) TO authenticated, service_role;