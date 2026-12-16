-- Pass 3: Marketplace posting and discovery only.
-- Creates no distribution or offer, moves no leg, sends no notification and touches no money or existing row.
CREATE TABLE public.marketplace_preferences(
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id),
 radius_miles integer NOT NULL DEFAULT 100 CHECK (radius_miles BETWEEN 1 AND 200),
 updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now());
COMMENT ON TABLE public.marketplace_preferences IS 'Per-viewing-provider Marketplace search radius; independent of direct-referral matching radii and public directory settings.';
CREATE SEQUENCE public.marketplace_listing_seq;
CREATE TABLE public.marketplace_listings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 listing_code text NOT NULL UNIQUE DEFAULT 'MKT-'||lpad(nextval('public.marketplace_listing_seq')::text,6,'0'),
 trip_id uuid NOT NULL REFERENCES public.trips(id),
 source_workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 leg_ids uuid[] NOT NULL CHECK (cardinality(leg_ids)>=1),
 leg_numbers integer[] NOT NULL,
 amount_cents integer NOT NULL CHECK (amount_cents>0),
 expires_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','withdrawn')),
 first_pickup_lat double precision, first_pickup_lng double precision, location_key text,
 payment_ack_at timestamptz NOT NULL, posted_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 withdrawn_at timestamptz, withdrawn_by uuid);
COMMENT ON TABLE public.marketplace_listings IS 'One negotiable Original Offer (cents) for the whole selection of booking legs, kept in booking order. Read only through marketplace_feed.';
CREATE INDEX marketplace_listings_open ON public.marketplace_listings(trip_id) WHERE status='open';
ALTER TABLE public.marketplace_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_listings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marketplace_preferences,public.marketplace_listings FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE public.marketplace_listing_seq FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.marketplace_preferences,public.marketplace_listings TO service_role;

CREATE FUNCTION public.guard_marketplace_listing() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF (NEW.id,NEW.listing_code,NEW.trip_id,NEW.source_workspace_id,NEW.leg_ids,NEW.leg_numbers,NEW.amount_cents,NEW.posted_by,NEW.created_at)
   IS DISTINCT FROM (OLD.id,OLD.listing_code,OLD.trip_id,OLD.source_workspace_id,OLD.leg_ids,OLD.leg_numbers,OLD.amount_cents,OLD.posted_by,OLD.created_at)
   OR (OLD.status='withdrawn' AND NEW.status<>'withdrawn') THEN RAISE EXCEPTION 'Marketplace listing terms are immutable'; END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER guard_marketplace_listing BEFORE UPDATE ON public.marketplace_listings FOR EACH ROW EXECUTE FUNCTION public.guard_marketplace_listing();

-- Private: the real pickup of one booking leg (stored coordinates, full address for locating, states for area labels).
CREATE FUNCTION public.marketplace_leg_place(_leg uuid) RETURNS TABLE(lat double precision,lng double precision,address text,from_state text,to_state text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT
  CASE WHEN l.sequence=0 THEN t.pickup_lat::double precision WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_lat::double precision
       WHEN fs.e->>'lat' ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (fs.e->>'lat')::double precision END,
  CASE WHEN l.sequence=0 THEN t.pickup_lng::double precision WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_lng::double precision
       WHEN fs.e->>'lng' ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (fs.e->>'lng')::double precision END,
  CASE WHEN nullif(btrim(l.from_address),'') IS NOT NULL AND nullif(btrim(l.from_city),'') IS NOT NULL THEN concat_ws(', ',btrim(l.from_address),btrim(l.from_city),
   nullif(btrim(CASE WHEN l.sequence=0 THEN t.pickup_state WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_state ELSE fs.e->>'state' END),''),
   nullif(btrim(CASE WHEN l.sequence=0 THEN t.pickup_zip WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_zip ELSE fs.e->>'zip' END),'')) END,
  CASE WHEN l.sequence=0 THEN t.pickup_state WHEN l.leg_key='return' OR l.sequence=1 THEN t.dropoff_state ELSE fs.e->>'state' END,
  CASE WHEN l.leg_key='return' THEN t.pickup_state WHEN l.sequence=0 THEN t.dropoff_state ELSE ts.e->>'state' END
 FROM public.trip_schedule_legs l JOIN public.trips t ON t.id=l.trip_id
 CROSS JOIN LATERAL (SELECT CASE WHEN jsonb_typeof(t.additional_stops)='array' THEN t.additional_stops ELSE '[]'::jsonb END stops) s
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(s.stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence) ts ON true
 LEFT JOIN LATERAL (SELECT e FROM jsonb_array_elements(s.stops) WITH ORDINALITY a(e,ord) WHERE ord=l.sequence-1) fs ON true
 WHERE l.id=_leg $$;

-- Private: first OFFERED pickup in original booking order. Stored booking coordinates win; a located point counts only while the address is unchanged.
CREATE FUNCTION public.marketplace_first_pickup(_listing uuid) RETURNS TABLE(lat double precision,lng double precision,address text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE WHEN p.lat IS NOT NULL AND p.lng IS NOT NULL THEN p.lat WHEN m.location_key IS NOT NULL AND m.location_key=lower(p.address) THEN m.first_pickup_lat END,
        CASE WHEN p.lat IS NOT NULL AND p.lng IS NOT NULL THEN p.lng WHEN m.location_key IS NOT NULL AND m.location_key=lower(p.address) THEN m.first_pickup_lng END,
        p.address
 FROM public.marketplace_listings m
 CROSS JOIN LATERAL (SELECT l.id FROM public.trip_schedule_legs l WHERE l.id=ANY(m.leg_ids) AND l.retired_at IS NULL ORDER BY l.sequence LIMIT 1) f
 CROSS JOIN LATERAL public.marketplace_leg_place(f.id) p WHERE m.id=_listing $$;

-- Private: how many of these legs the owner can still offer (owned, scheduled, not referred and not in a pending referral).
CREATE FUNCTION public.marketplace_legs_available(_trip uuid,_ws uuid,_legs uuid[]) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT count(*)::integer FROM public.trip_schedule_legs l WHERE l.id=ANY(_legs) AND l.trip_id=_trip AND l.retired_at IS NULL AND l.workspace_id=_ws
  AND l.status='scheduled' AND l.referral_distribution_id IS NULL AND (l.performing_workspace_id IS NULL OR l.performing_workspace_id=_ws)
  AND NOT EXISTS(SELECT 1 FROM public.trip_distributions o WHERE o.trip_id=_trip AND o.status IN ('ready','offers_sent','negotiating','needs_attention','provider_selected') AND (o.leg_ids IS NULL OR l.id=ANY(o.leg_ids))) $$;

CREATE FUNCTION public.marketplace_listing_current(_listing uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.marketplace_listings m JOIN public.workspaces w ON w.id=m.source_workspace_id JOIN public.trips t ON t.id=m.trip_id
  WHERE m.id=_listing AND m.status='open' AND m.expires_at>now() AND w.account_type='provider' AND w.status='active' AND NOT w.is_test_account
  AND t.status NOT IN ('completed','canceled','cancelled','denied') AND public.provider_network_entitled(m.source_workspace_id)
  AND public.marketplace_legs_available(m.trip_id,m.source_workspace_id,m.leg_ids)=cardinality(m.leg_ids)) $$;

-- Private: the only fields a prospective provider receives. Areas, times and approximate distance; never a patient, street, unit, access code, ZIP or coordinate.
CREATE FUNCTION public.marketplace_listing_card(_listing uuid,_miles double precision) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('id',m.id,'listingCode',m.listing_code,'postedBy',w.display_name,'postedByMfnId',w.mfn_id,
  'tripType',CASE WHEN jsonb_typeof(t.additional_stops)='array' AND jsonb_array_length(t.additional_stops)>0 THEN 'multi_trip' WHEN coalesce(t.round_trip,false) THEN 'round_trip' ELSE 'one_way' END,
  'transportType',t.transport_type,'legNumbers',to_jsonb(m.leg_numbers),'legCount',cardinality(m.leg_ids),
  'bookingLegCount',(SELECT count(*) FROM public.trip_schedule_legs x WHERE x.trip_id=m.trip_id AND x.retired_at IS NULL),
  'distanceMiles',CASE WHEN _miles IS NULL THEN NULL ELSE round(_miles::numeric) END,
  'amountCents',m.amount_cents,'expiresAt',m.expires_at,'postedAt',m.created_at,
  'legs',(SELECT coalesce(jsonb_agg(jsonb_build_object('number',l.sequence+1,
     'pickupArea',concat_ws(', ',nullif(btrim(l.from_city),''),nullif(btrim(p.from_state),'')),
     'dropoffArea',concat_ws(', ',nullif(btrim(l.to_city),''),nullif(btrim(p.to_state),'')),
     'date',l.leg_date,'pickupTime',l.start_time,
     'appointmentTime',CASE WHEN l.sequence=0 THEN t.appointment_time END,
     'estimatedDropoffTime',CASE WHEN l.leg_key='return' THEN coalesce(t.return_dropoff_time,l.end_time) ELSE l.end_time END,
     'estimatedMiles',t.leg_miles[l.sequence+1]) ORDER BY l.sequence),'[]'::jsonb)
    FROM public.trip_schedule_legs l CROSS JOIN LATERAL public.marketplace_leg_place(l.id) p WHERE l.id=ANY(m.leg_ids) AND l.retired_at IS NULL))
 FROM public.marketplace_listings m JOIN public.workspaces w ON w.id=m.source_workspace_id JOIN public.trips t ON t.id=m.trip_id WHERE m.id=_listing $$;

CREATE FUNCTION public.post_marketplace_listing(_trip uuid,_legs uuid[],_amount integer,_expires timestamptz,_ack boolean) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips;ws uuid;ids uuid[];nums integer[];m public.marketplace_listings;existing boolean:=false;
BEGIN
 IF coalesce(cardinality(_legs),0)<1 OR cardinality(_legs)>12 THEN RAISE EXCEPTION 'Marketplace: choose at least one leg'; END IF;
 IF _amount IS NULL OR _amount<=0 OR _amount>10000000 THEN RAISE EXCEPTION 'Marketplace: enter one total offer amount for the selected legs'; END IF;
 IF _expires IS NULL OR _expires<=now() THEN RAISE EXCEPTION 'Marketplace: choose a future expiration'; END IF;
 IF NOT coalesce(_ack,false) THEN RAISE EXCEPTION 'Marketplace: payment responsibility must be acknowledged'; END IF;
 SELECT * INTO t FROM public.trips WHERE id=_trip FOR UPDATE; ws:=public.schedule_trip_workspace(t);
 IF t.id IS NULL OR ws IS NULL OR NOT public.network_workspace_access(ws,true) THEN RAISE EXCEPTION 'Marketplace: only the provider that owns this booking can post it'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=ws AND w.account_type='provider' AND w.status='active' AND NOT w.is_test_account)
  OR t.trip_kind='medical_delivery' OR t.status IN ('completed','canceled','cancelled','denied') THEN RAISE EXCEPTION 'Marketplace: this booking is not eligible for posting'; END IF;
 IF NOT public.provider_network_entitled(ws) THEN RAISE EXCEPTION 'Marketplace: Network membership is required to post'; END IF;
 PERFORM public.reconcile_trip_legs(_trip);
 -- Booking order, whatever order the legs were picked in.
 SELECT array_agg(l.id ORDER BY l.sequence),array_agg(l.sequence+1 ORDER BY l.sequence) INTO ids,nums
  FROM public.trip_schedule_legs l WHERE l.id=ANY(_legs) AND l.trip_id=_trip AND l.retired_at IS NULL;
 IF coalesce(cardinality(ids),0)<>(SELECT count(DISTINCT x) FROM unnest(_legs) x) OR public.marketplace_legs_available(_trip,ws,ids)<>cardinality(ids) THEN
  RAISE EXCEPTION 'Marketplace: one or more selected legs are no longer available to offer'; END IF;
 SELECT * INTO m FROM public.marketplace_listings x WHERE x.trip_id=_trip AND x.status='open' AND x.expires_at>now() AND x.leg_ids && ids ORDER BY x.created_at LIMIT 1;
 IF m.id IS NOT NULL THEN
  IF m.leg_ids<>ids OR m.amount_cents<>_amount THEN RAISE EXCEPTION 'Marketplace: already posted as % — withdraw that posting before posting these legs again',m.listing_code; END IF;
  existing:=true;
 ELSE
  INSERT INTO public.marketplace_listings(trip_id,source_workspace_id,leg_ids,leg_numbers,amount_cents,expires_at,payment_ack_at,posted_by)
   VALUES(_trip,ws,ids,nums,_amount,_expires,now(),auth.uid()) RETURNING * INTO m;
 END IF;
 RETURN jsonb_build_object('id',m.id,'listingCode',m.listing_code,'legNumbers',to_jsonb(m.leg_numbers),'legCount',cardinality(m.leg_ids),'amountCents',m.amount_cents,'existing',existing,
  'located',EXISTS(SELECT 1 FROM public.marketplace_first_pickup(m.id) p WHERE p.lat IS NOT NULL AND p.lng IS NOT NULL));
END $$;

CREATE FUNCTION public.withdraw_marketplace_listing(_listing uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.marketplace_listings;
BEGIN
 SELECT * INTO m FROM public.marketplace_listings WHERE id=_listing FOR UPDATE;
 IF m.id IS NULL OR NOT public.network_workspace_access(m.source_workspace_id,true) THEN RAISE EXCEPTION 'Marketplace: posting unavailable'; END IF;
 IF m.status='open' THEN UPDATE public.marketplace_listings SET status='withdrawn',withdrawn_at=now(),withdrawn_by=auth.uid() WHERE id=_listing; END IF;
 RETURN true;
END $$;

CREATE FUNCTION public.set_marketplace_radius(_ws uuid,_miles integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF _ws IS NULL OR NOT public.network_workspace_access(_ws,true) OR NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_ws AND w.account_type='provider') THEN RAISE EXCEPTION 'Marketplace: provider access required'; END IF;
 IF _miles IS NULL OR _miles<1 OR _miles>200 THEN RAISE EXCEPTION 'Marketplace: choose a radius from 1 to 200 miles'; END IF;
 INSERT INTO public.marketplace_preferences(workspace_id,radius_miles,updated_by) VALUES(_ws,_miles,auth.uid())
  ON CONFLICT (workspace_id) DO UPDATE SET radius_miles=EXCLUDED.radius_miles,updated_by=auth.uid(),updated_at=now();
 RETURN _miles;
END $$;

-- Service only, after the posting function authorized the caller: record where the unchanged first offered pickup address is.
CREATE FUNCTION public.store_marketplace_pickup_location(_listing uuid,_lat double precision,_lng double precision,_key text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF _lat IS NULL OR _lng IS NULL OR _lat NOT BETWEEN -90 AND 90 OR _lng NOT BETWEEN -180 AND 180 OR nullif(btrim(_key),'') IS NULL THEN RETURN false; END IF;
 UPDATE public.marketplace_listings m SET first_pickup_lat=_lat,first_pickup_lng=_lng,location_key=lower(_key)
  WHERE m.id=_listing AND m.status='open' AND EXISTS(SELECT 1 FROM public.marketplace_first_pickup(m.id) p WHERE lower(p.address)=lower(_key));
 RETURN FOUND;
END $$;

-- The viewing provider's own operating base decides distance; the radius is that provider's saved choice (default 100).
CREATE FUNCTION public.marketplace_feed(_ws uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r integer;blat double precision;blng double precision;verified timestamptz;base text;entitled boolean;found jsonb:='[]'::jsonb;mine jsonb;
BEGIN
 IF _ws IS NULL OR NOT public.network_workspace_access(_ws,false) OR NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_ws AND w.account_type='provider' AND w.status='active') THEN RAISE EXCEPTION 'Marketplace: provider access required'; END IF;
 r:=coalesce((SELECT radius_miles FROM public.marketplace_preferences WHERE workspace_id=_ws),100);
 SELECT service_base_lat,service_base_lng,service_base_verified_at INTO blat,blng,verified FROM public.provider_network_profiles WHERE workspace_id=_ws;
 base:=CASE WHEN blat IS NULL OR blng IS NULL THEN 'missing' WHEN verified IS NULL THEN 'unverified' ELSE 'ok' END;
 entitled:=coalesce(public.provider_network_entitled(_ws),false);
 IF base='ok' AND entitled THEN
  SELECT coalesce(jsonb_agg(public.marketplace_listing_card(x.id,x.miles) ORDER BY x.miles,x.created_at DESC),'[]'::jsonb) INTO found FROM (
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

REVOKE ALL ON FUNCTION public.guard_marketplace_listing(),public.marketplace_leg_place(uuid),public.marketplace_first_pickup(uuid),public.marketplace_legs_available(uuid,uuid,uuid[]),
 public.marketplace_listing_current(uuid),public.marketplace_listing_card(uuid,double precision),public.store_marketplace_pickup_location(uuid,double precision,double precision,text),
 public.post_marketplace_listing(uuid,uuid[],integer,timestamptz,boolean),public.withdraw_marketplace_listing(uuid),public.set_marketplace_radius(uuid,integer),public.marketplace_feed(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.post_marketplace_listing(uuid,uuid[],integer,timestamptz,boolean),public.withdraw_marketplace_listing(uuid),public.set_marketplace_radius(uuid,integer),public.marketplace_feed(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_first_pickup(uuid),public.store_marketplace_pickup_location(uuid,double precision,double precision,text) TO service_role;
