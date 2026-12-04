DROP FUNCTION IF EXISTS public.shared_partner_drivers(uuid, date);
CREATE FUNCTION public.shared_partner_drivers(_ws uuid, _date date)
 RETURNS TABLE(driver_id uuid, partner_workspace_id uuid, display_name text, city text, state text, zip text, day_start text, day_end text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.network_workspace_access(_ws,false) THEN RAISE EXCEPTION 'Workspace access required'; END IF;
  -- Location is the partner business operating location, never a driver's personal address.
  RETURN QUERY
  SELECT d.id, d.workspace_id, (d.first_name || ' ' || left(coalesce(d.last_name,''),1) || '.')::text,
    p.location_city::text, CASE WHEN p.location_city IS NOT NULL OR p.location_zip IS NOT NULL THEN 'FL' END::text, p.location_zip::text,
    CASE WHEN d.availability->>'mode'='weekly' THEN d.availability->'days'->(extract(dow FROM _date)::int::text)->>'start' END,
    CASE WHEN d.availability->>'mode'='weekly' THEN d.availability->'days'->(extract(dow FROM _date)::int::text)->>'end' END
  FROM public.driver_availability_shares s JOIN public.drivers d ON d.workspace_id=s.owner_workspace_id
  LEFT JOIN public.provider_network_profiles p ON p.workspace_id=s.owner_workspace_id
  WHERE s.partner_workspace_id=_ws AND s.enabled AND d.status='active' AND NOT public.driver_on_vacation(d.id,_date)
    AND EXISTS(SELECT 1 FROM public.account_business_connections c WHERE c.active AND ((c.workspace_a=s.owner_workspace_id AND c.workspace_b=_ws) OR (c.workspace_b=s.owner_workspace_id AND c.workspace_a=_ws)))
    AND NOT (d.availability->>'mode'='weekly' AND coalesce((d.availability->'days'->(extract(dow FROM _date)::int::text)->>'off')::boolean, d.availability->'days'->(extract(dow FROM _date)::int::text) IS NULL));
END $function$;
REVOKE ALL ON FUNCTION public.shared_partner_drivers(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shared_partner_drivers(uuid, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_operating_location(_ws uuid)
 RETURNS TABLE(city text, state text, zip text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT p.location_city::text, CASE WHEN p.location_city IS NOT NULL OR p.location_zip IS NOT NULL THEN 'FL' END::text, p.location_zip::text
  FROM public.provider_network_profiles p WHERE p.workspace_id=_ws AND public.network_workspace_access(_ws,false);
$$;
REVOKE ALL ON FUNCTION public.my_operating_location(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_operating_location(uuid) TO authenticated;