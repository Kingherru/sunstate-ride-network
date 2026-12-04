CREATE TABLE public.driver_personal_settings (user_id uuid PRIMARY KEY, home_address text NOT NULL DEFAULT '', home_city text NOT NULL DEFAULT '', home_state text NOT NULL DEFAULT '', home_zip text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.driver_personal_settings TO authenticated;
GRANT ALL ON public.driver_personal_settings TO service_role;
ALTER TABLE public.driver_personal_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_driver_settings ON public.driver_personal_settings TO authenticated USING (user_id=auth.uid()) WITH CHECK (user_id=auth.uid());

CREATE FUNCTION public.my_driver_schedule(_from date,_to date) RETURNS TABLE(id uuid,trip_id uuid,leg_key text,leg_date date,start_time time,end_time time,status text,completed_at timestamptz,payout_cents integer,payout_kind text,from_address text,from_city text,to_address text,to_city text,patient text,patient_first_name text,patient_last_name text,provider_name text,driver_id uuid) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.uid() IS NULL OR _from IS NULL OR _to IS NULL OR _to<_from OR _to-_from>366 THEN RAISE EXCEPTION 'Choose a valid calendar range'; END IF;
RETURN QUERY SELECT s.id,s.trip_id,s.leg_key,s.leg_date,s.start_time,s.end_time,s.status,s.completed_at,s.payout_cents,s.payout_kind,s.from_address,s.from_city,s.to_address,s.to_city,concat_ws(' ',t.patient_first_name,t.patient_last_name)::text,t.patient_first_name::text,t.patient_last_name::text,coalesce(w.display_name,w.legal_business_name)::text,s.driver_id
FROM public.trip_schedule_legs s JOIN public.trips t ON t.id=s.trip_id JOIN public.drivers d ON d.id=s.driver_id JOIN public.driver_account_links l ON l.driver_id=d.id AND l.workspace_id=d.workspace_id JOIN public.workspaces w ON w.id=l.workspace_id
WHERE l.status='connected' AND l.user_id=auth.uid() AND d.user_id=auth.uid() AND s.retired_at IS NULL AND s.leg_date BETWEEN _from AND _to ORDER BY s.leg_date,s.start_time,s.id;
END $$;

CREATE FUNCTION public.my_driver_earnings() RETURNS TABLE(id uuid,leg_date date,status text,completed_at timestamptz,payout_cents integer,provider_name text,driver_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT s.id,s.leg_date,s.status,s.completed_at,s.payout_cents,coalesce(w.display_name,w.legal_business_name)::text,s.driver_id FROM public.trip_schedule_legs s JOIN public.drivers d ON d.id=s.driver_id JOIN public.driver_account_links l ON l.driver_id=d.id AND l.workspace_id=d.workspace_id JOIN public.workspaces w ON w.id=l.workspace_id WHERE l.status='connected' AND l.user_id=auth.uid() AND d.user_id=auth.uid() AND s.retired_at IS NULL AND s.status='completed' AND s.completed_at IS NOT NULL AND s.payout_cents IS NOT NULL;
$$;

CREATE FUNCTION public.my_driver_settings() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE u auth.users; p public.user_profiles; b public.driver_personal_settings; c text;
BEGIN
SELECT * INTO u FROM auth.users WHERE id=auth.uid(); IF u.id IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
SELECT * INTO p FROM public.user_profiles WHERE user_id=u.id;
SELECT * INTO b FROM public.driver_personal_settings WHERE user_id=u.id;
SELECT schedule_clock INTO c FROM public.user_portal_preferences WHERE user_id=u.id;
RETURN jsonb_build_object('first_name',coalesce(p.first_name,(SELECT d.first_name FROM public.drivers d JOIN public.driver_account_links l ON l.driver_id=d.id WHERE l.user_id=u.id AND l.status='connected' AND d.user_id=u.id LIMIT 1),''),'last_name',coalesce(p.last_name,(SELECT d.last_name FROM public.drivers d JOIN public.driver_account_links l ON l.driver_id=d.id WHERE l.user_id=u.id AND l.status='connected' AND d.user_id=u.id LIMIT 1),''),'phone',coalesce(p.phone,''),'email',CASE WHEN u.email_confirmed_at IS NOT NULL THEN u.email ELSE NULL END,'pending_email',u.email_change,'clock',coalesce(c,'12'),'home_address',coalesce(b.home_address,''),'home_city',coalesce(b.home_city,''),'home_state',coalesce(b.home_state,''),'home_zip',coalesce(b.home_zip,''));
END $$;

CREATE FUNCTION public.save_my_driver_settings(_first text,_last text,_phone text,_clock text,_home jsonb,_availability jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u auth.users; item jsonb; d public.drivers; shift jsonb; k text;
BEGIN
SELECT * INTO u FROM auth.users WHERE id=auth.uid();
IF u.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_profiles WHERE user_id=u.id AND status='active' AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Active account required'; END IF;
IF length(trim(coalesce(_first,''))) NOT BETWEEN 1 AND 80 OR length(trim(coalesce(_last,''))) NOT BETWEEN 1 AND 80 OR length(coalesce(_phone,''))>32 OR _clock NOT IN ('12','24') OR _clock IS NULL OR jsonb_typeof(_home) IS DISTINCT FROM 'object' OR jsonb_typeof(_availability) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid settings'; END IF;
IF length(coalesce(_home->>'address',''))>300 OR length(coalesce(_home->>'city',''))>100 OR coalesce(_home->>'state','') !~ '^([A-Z]{2})?$' OR coalesce(_home->>'zip','') !~ '^([0-9]{5}(-[0-9]{4})?)?$' THEN RAISE EXCEPTION 'Invalid private address'; END IF;
-- Lock all active linked records before writing. Names/contact follow the person; shifts remain provider-specific.
PERFORM d.id FROM public.drivers d JOIN public.driver_account_links l ON l.driver_id=d.id WHERE l.user_id=u.id AND l.status='connected' AND d.user_id=u.id ORDER BY d.id FOR UPDATE OF d,l;
FOR item IN SELECT value FROM jsonb_array_elements(_availability) LOOP
SELECT * INTO d FROM public.drivers WHERE id=(item->>'driver_id')::uuid AND user_id=u.id;
IF d.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.driver_account_links l WHERE l.driver_id=d.id AND l.workspace_id=d.workspace_id AND l.user_id=u.id AND l.status='connected') THEN RAISE EXCEPTION 'Own connected driver required'; END IF;
IF item->'availability'->>'mode' NOT IN ('weekly','flexible') OR item->'availability'->>'mode' IS NULL OR jsonb_typeof(item->'availability'->'days') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid working days'; END IF;
FOR k,shift IN SELECT key,value FROM jsonb_each(item->'availability'->'days') LOOP
IF k !~ '^[0-6]$' OR jsonb_typeof(shift) IS DISTINCT FROM 'object' OR (shift ? 'off' AND jsonb_typeof(shift->'off') IS DISTINCT FROM 'boolean') THEN RAISE EXCEPTION 'Invalid working day'; END IF;
IF coalesce((shift->>'off')::boolean,false)=false AND (coalesce(shift->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(shift->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR shift->>'start'>=shift->>'end') THEN RAISE EXCEPTION 'Valid shift times required'; END IF;
END LOOP;
UPDATE public.drivers SET availability=item->'availability',updated_at=now() WHERE id=d.id;
END LOOP;
UPDATE public.user_profiles SET first_name=trim(_first),last_name=trim(_last),display_name=trim(_first)||' '||trim(_last),phone=nullif(trim(_phone),'') WHERE user_id=u.id;
UPDATE public.drivers d SET first_name=trim(_first),last_name=trim(_last),phone=nullif(trim(_phone),''),email=CASE WHEN u.email_confirmed_at IS NOT NULL THEN u.email ELSE d.email END,updated_at=now() WHERE d.user_id=u.id AND EXISTS(SELECT 1 FROM public.driver_account_links l WHERE l.driver_id=d.id AND l.workspace_id=d.workspace_id AND l.user_id=u.id AND l.status='connected');
INSERT INTO public.user_portal_preferences(user_id,schedule_clock) VALUES(u.id,_clock) ON CONFLICT(user_id) DO UPDATE SET schedule_clock=EXCLUDED.schedule_clock,updated_at=now();
INSERT INTO public.driver_personal_settings(user_id,home_address,home_city,home_state,home_zip) VALUES(u.id,trim(coalesce(_home->>'address','')),trim(coalesce(_home->>'city','')),coalesce(_home->>'state',''),coalesce(_home->>'zip','')) ON CONFLICT(user_id) DO UPDATE SET home_address=EXCLUDED.home_address,home_city=EXCLUDED.home_city,home_state=EXCLUDED.home_state,home_zip=EXCLUDED.home_zip,updated_at=now();
INSERT INTO public.account_security_audit(user_id,event_type,result) VALUES(u.id,'driver_personal_settings_updated','saved');
END $$;
REVOKE ALL ON FUNCTION public.my_driver_schedule(date,date),public.my_driver_earnings(),public.my_driver_settings(),public.save_my_driver_settings(text,text,text,text,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_schedule(date,date),public.my_driver_earnings(),public.my_driver_settings(),public.save_my_driver_settings(text,text,text,text,jsonb,jsonb) TO authenticated,service_role;