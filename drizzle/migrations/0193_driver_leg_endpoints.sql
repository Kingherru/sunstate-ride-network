-- Pass 10: stored endpoint parts (state, ZIP, unit, building, entry code) for the legs currently assigned to the signed-in driver, and only those legs.
-- Same connected-driver and live-assignment rule as the requested-wait reader; a former assignee, a sibling leg's driver or any other account receives nothing.
-- Parts are derived exactly as the accepted-referral projection derives them (network_referral_address with private parts released).
CREATE FUNCTION public.my_driver_leg_endpoints(_from date,_to date) RETURNS TABLE(leg_id uuid, pickup jsonb, dropoff jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH mine AS (SELECT d.id FROM public.drivers d JOIN public.driver_account_links a ON a.driver_id=d.id AND a.workspace_id=d.workspace_id WHERE d.user_id=auth.uid() AND a.user_id=auth.uid() AND a.status='connected')
 SELECT l.id,
  public.network_referral_address(l.from_address,l.from_city,
   CASE WHEN l.sequence=0 THEN t.pickup_state WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_state ELSE fs.e->>'state' END,
   CASE WHEN l.sequence=0 THEN t.pickup_zip WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_zip ELSE fs.e->>'zip' END,
   CASE WHEN l.sequence=0 THEN t.pickup_address_details WHEN l.leg_key='return' THEN t.return_pickup_suite ELSE coalesce(fs.e->>'addressDetails',fs.e->>'unit',fs.e->>'apartment',fs.e->>'suite') END,
   CASE WHEN l.leg_key='return' THEN t.return_pickup_building ELSE fs.e->>'building' END,
   coalesce(fs.e->>'accessCode',fs.e->>'access_code'),true),
  public.network_referral_address(l.to_address,l.to_city,
   CASE WHEN l.leg_key='return' THEN t.pickup_state WHEN l.sequence=0 AND jsonb_array_length(st.stops)=0 THEN t.dropoff_state ELSE ts.e->>'state' END,
   CASE WHEN l.leg_key='return' THEN t.pickup_zip WHEN l.sequence=0 AND jsonb_array_length(st.stops)=0 THEN t.dropoff_zip ELSE ts.e->>'zip' END,
   CASE WHEN l.leg_key='return' THEN t.pickup_address_details ELSE coalesce(ts.e->>'addressDetails',ts.e->>'unit',ts.e->>'apartment',ts.e->>'suite') END,
   ts.e->>'building',coalesce(ts.e->>'accessCode',ts.e->>'access_code'),true)
 FROM public.trip_schedule_legs l JOIN mine m ON m.id=l.driver_id JOIN public.trips t ON t.id=l.trip_id
 CROSS JOIN LATERAL (SELECT CASE WHEN jsonb_typeof(t.additional_stops)='array' THEN t.additional_stops ELSE '[]'::jsonb END AS stops) st
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(st.stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence) ts ON true
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(st.stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence-1) fs ON true
 WHERE auth.uid() IS NOT NULL AND _from IS NOT NULL AND _to IS NOT NULL AND _to>=_from AND _to-_from<=366
  AND l.retired_at IS NULL AND l.status<>'canceled' AND t.status NOT IN ('canceled','cancelled','no_show')
  AND l.leg_date BETWEEN _from AND _to
$$;
REVOKE ALL ON FUNCTION public.my_driver_leg_endpoints(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_leg_endpoints(date,date) TO authenticated,service_role;
-- Tidy-up for 0192: signed-out visitors have no use for the vehicle file access check (it already answers false for them).
REVOKE EXECUTE ON FUNCTION public.vehicle_media_access(uuid,uuid) FROM anon;
