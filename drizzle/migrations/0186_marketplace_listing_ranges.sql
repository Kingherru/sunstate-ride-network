-- Pass 3 correction: Marketplace discovery shows one-hour local windows and five-mile bands only.
-- No exact pickup, appointment or drop-off time, leg mileage or base distance leaves the database in a listing card.
-- Booking rows, listings, radius eligibility (exact miles) and every other function are unchanged.
CREATE FUNCTION public.marketplace_time_window(_t text,_after text) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE t time;a time;s integer;
BEGIN
 IF nullif(btrim(_t),'') IS NULL THEN RETURN NULL; END IF;
 BEGIN t:=_t::time; EXCEPTION WHEN OTHERS THEN RETURN NULL; END;
 BEGIN a:=nullif(btrim(_after),'')::time; EXCEPTION WHEN OTHERS THEN a:=NULL; END;
 -- Anchored on the preceding half hour; the window may end after midnight.
 s:=((extract(hour FROM t)::integer*60+extract(minute FROM t)::integer)/30)*30;
 RETURN jsonb_build_object('start',to_char(make_time(s/60,s%60,0),'HH24:MI'),'end',to_char(make_time(((s+60)%1440)/60,(s+60)%60,0),'HH24:MI'),
  'endsNextDay',s+60>=1440,'nextDay',a IS NOT NULL AND t<a);
END $$;
CREATE FUNCTION public.marketplace_miles_band(_m numeric) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN _m IS NULL OR _m<0 THEN NULL ELSE jsonb_build_object('min',(floor(round(_m,1)/5)*5)::integer,'max',(floor(round(_m,1)/5)*5)::integer+5) END $$;
REVOKE ALL ON FUNCTION public.marketplace_time_window(text,text),public.marketplace_miles_band(numeric) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.marketplace_listing_card(_listing uuid,_miles double precision) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('id',m.id,'listingCode',m.listing_code,'postedBy',w.display_name,'postedByMfnId',w.mfn_id,
  'tripType',CASE WHEN jsonb_typeof(t.additional_stops)='array' AND jsonb_array_length(t.additional_stops)>0 THEN 'multi_trip' WHEN coalesce(t.round_trip,false) THEN 'round_trip' ELSE 'one_way' END,
  'transportType',t.transport_type,'legNumbers',to_jsonb(m.leg_numbers),'legCount',cardinality(m.leg_ids),
  'bookingLegCount',(SELECT count(*) FROM public.trip_schedule_legs x WHERE x.trip_id=m.trip_id AND x.retired_at IS NULL),
  'distanceBand',public.marketplace_miles_band(_miles::numeric),
  'amountCents',m.amount_cents,'expiresAt',m.expires_at,'postedAt',m.created_at,
  'legs',(SELECT coalesce(jsonb_agg(jsonb_build_object('number',l.sequence+1,
     'pickupArea',concat_ws(', ',nullif(btrim(l.from_city),''),nullif(btrim(p.from_state),'')),
     'dropoffArea',concat_ws(', ',nullif(btrim(l.to_city),''),nullif(btrim(p.to_state),'')),
     'date',l.leg_date,'pickupWindow',public.marketplace_time_window(l.start_time::text,NULL),
     'appointmentWindow',CASE WHEN l.sequence=0 THEN public.marketplace_time_window(t.appointment_time::text,NULL) END,
     'dropoffWindow',public.marketplace_time_window((CASE WHEN l.leg_key='return' THEN coalesce(t.return_dropoff_time,l.end_time) ELSE l.end_time END)::text,l.start_time::text),
     'milesBand',public.marketplace_miles_band(t.leg_miles[l.sequence+1])) ORDER BY l.sequence),'[]'::jsonb)
    FROM public.trip_schedule_legs l CROSS JOIN LATERAL public.marketplace_leg_place(l.id) p WHERE l.id=ANY(m.leg_ids) AND l.retired_at IS NULL))
 FROM public.marketplace_listings m JOIN public.workspaces w ON w.id=m.source_workspace_id JOIN public.trips t ON t.id=m.trip_id WHERE m.id=_listing $$;

CREATE OR REPLACE FUNCTION public.marketplace_feed(_ws uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r integer;blat double precision;blng double precision;verified timestamptz;base text;entitled boolean;found jsonb:='[]'::jsonb;mine jsonb;
BEGIN
 IF _ws IS NULL OR NOT public.network_workspace_access(_ws,false) OR NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_ws AND w.account_type='provider' AND w.status='active') THEN RAISE EXCEPTION 'Marketplace: provider access required'; END IF;
 r:=coalesce((SELECT radius_miles FROM public.marketplace_preferences WHERE workspace_id=_ws),100);
 SELECT service_base_lat,service_base_lng,service_base_verified_at INTO blat,blng,verified FROM public.provider_network_profiles WHERE workspace_id=_ws;
 base:=CASE WHEN blat IS NULL OR blng IS NULL THEN 'missing' WHEN verified IS NULL THEN 'unverified' ELSE 'ok' END;
 entitled:=coalesce(public.provider_network_entitled(_ws),false);
 IF base='ok' AND entitled THEN
  SELECT coalesce(jsonb_agg(public.marketplace_listing_card(x.id,x.miles) ORDER BY floor(round(x.miles::numeric,1)/5),x.created_at DESC,x.id),'[]'::jsonb) INTO found FROM (
   SELECT m.id,m.created_at,public.haversine_miles(blat,blng,p.lat,p.lng) miles
   FROM public.marketplace_listings m CROSS JOIN LATERAL public.marketplace_first_pickup(m.id) p
   WHERE m.status='open' AND m.source_workspace_id<>_ws AND p.lat IS NOT NULL AND p.lng IS NOT NULL AND public.marketplace_listing_current(m.id)) x
  WHERE x.miles<=r;
 END IF;
 SELECT coalesce(jsonb_agg(public.marketplace_listing_card(m.id,NULL)||jsonb_build_object('mine',true,
   'located',EXISTS(SELECT 1 FROM public.marketplace_first_pickup(m.id) p WHERE p.lat IS NOT NULL AND p.lng IS NOT NULL),
   'current',public.marketplace_listing_current(m.id)) ORDER BY m.created_at DESC),'[]'::jsonb) INTO mine
  FROM public.marketplace_listings m WHERE m.source_workspace_id=_ws AND m.status='open' AND m.expires_at>now();
 RETURN jsonb_build_object('radiusMiles',r,'base',base,'entitled',entitled,'listings',found,'mine',mine);
END $$;