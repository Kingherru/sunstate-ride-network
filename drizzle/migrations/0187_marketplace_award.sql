-- STAGED ONLY (Pass 4, not applied to the hosted database). Apply byte-for-byte through the journal as 0187 when Pass 4 resumes.
-- Pass 4: Marketplace responses and award.
-- A provider accepts the posted total or proposes one alternative total for ALL offered legs; the poster confirms a specific current counteroffer.
-- The award itself goes through the existing referral records (distribution, offer, negotiation history, apply_referral_legs, settlement trigger)
-- under their existing safeguards. No payment is captured and no direct-referral function, flag or historical row is changed.
ALTER TABLE public.marketplace_listings DROP CONSTRAINT marketplace_listings_status_check;
ALTER TABLE public.marketplace_listings ADD CONSTRAINT marketplace_listings_status_check CHECK (status IN ('open','withdrawn','awarded'));
ALTER TABLE public.marketplace_listings
 ADD COLUMN awarded_workspace_id uuid REFERENCES public.workspaces(id), ADD COLUMN awarded_amount_cents integer, ADD COLUMN awarded_at timestamptz,
 ADD COLUMN awarded_distribution_id uuid REFERENCES public.trip_distributions(id), ADD COLUMN awarded_response_id uuid;
CREATE INDEX marketplace_listings_source ON public.marketplace_listings(source_workspace_id);
CREATE INDEX marketplace_listings_awarded ON public.marketplace_listings(awarded_workspace_id) WHERE awarded_workspace_id IS NOT NULL;

CREATE TABLE public.marketplace_responses(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id),
 provider_workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 kind text NOT NULL CHECK (kind IN ('accept','counter')),
 amount_cents integer NOT NULL CHECK (amount_cents>0),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','awarded','declined','withdrawn','superseded','closed')),
 submitted_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz, decided_by uuid);
COMMENT ON TABLE public.marketplace_responses IS 'One total for all offered legs of a listing. A pending counter awards nothing until the poster confirms that exact response.';
CREATE UNIQUE INDEX marketplace_responses_one_pending ON public.marketplace_responses(listing_id,provider_workspace_id) WHERE status='pending';
CREATE INDEX marketplace_responses_provider ON public.marketplace_responses(provider_workspace_id);
CREATE TABLE public.marketplace_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id),
 response_id uuid REFERENCES public.marketplace_responses(id),
 workspace_id uuid REFERENCES public.workspaces(id),
 actor_id uuid, actor_side text NOT NULL CHECK (actor_side IN ('poster','provider')),
 event_type text NOT NULL, amount_cents integer, created_at timestamptz NOT NULL DEFAULT clock_timestamp());
COMMENT ON TABLE public.marketplace_events IS 'Append-only dated negotiation history. workspace_id is the responding provider an entry concerns; NULL entries concern the whole listing.';
CREATE INDEX marketplace_events_listing ON public.marketplace_events(listing_id,created_at);
ALTER TABLE public.marketplace_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marketplace_responses,public.marketplace_events FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.marketplace_responses,public.marketplace_events TO service_role;
CREATE FUNCTION public.guard_marketplace_event() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'Marketplace history is append-only'; END $$;
CREATE TRIGGER guard_marketplace_event BEFORE UPDATE OR DELETE ON public.marketplace_events FOR EACH ROW EXECUTE FUNCTION public.guard_marketplace_event();

CREATE OR REPLACE FUNCTION public.guard_marketplace_listing() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF (NEW.id,NEW.listing_code,NEW.trip_id,NEW.source_workspace_id,NEW.leg_ids,NEW.leg_numbers,NEW.amount_cents,NEW.posted_by,NEW.created_at)
   IS DISTINCT FROM (OLD.id,OLD.listing_code,OLD.trip_id,OLD.source_workspace_id,OLD.leg_ids,OLD.leg_numbers,OLD.amount_cents,OLD.posted_by,OLD.created_at)
   OR (OLD.status IN ('withdrawn','awarded') AND NEW.status<>OLD.status) THEN RAISE EXCEPTION 'Marketplace listing terms are immutable'; END IF;
 IF (OLD.status='awarded' AND (NEW.awarded_workspace_id,NEW.awarded_amount_cents,NEW.awarded_at,NEW.awarded_distribution_id,NEW.awarded_response_id)
      IS DISTINCT FROM (OLD.awarded_workspace_id,OLD.awarded_amount_cents,OLD.awarded_at,OLD.awarded_distribution_id,OLD.awarded_response_id))
   OR (NEW.status='awarded') IS DISTINCT FROM (NEW.awarded_workspace_id IS NOT NULL)
   OR (NEW.status='awarded' AND (NEW.awarded_amount_cents IS NULL OR NEW.awarded_distribution_id IS NULL OR NEW.awarded_response_id IS NULL OR NEW.awarded_at IS NULL)) THEN RAISE EXCEPTION 'Marketplace award is recorded once'; END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;

CREATE FUNCTION public.marketplace_event(_listing uuid,_response uuid,_ws uuid,_side text,_type text,_amount integer) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 INSERT INTO public.marketplace_events(listing_id,response_id,workspace_id,actor_id,actor_side,event_type,amount_cents) VALUES(_listing,_response,_ws,auth.uid(),_side,_type,_amount) $$;

-- Private: exact miles from the viewer's own verified base to the first offered pickup; used only for eligibility and the five-mile band.
CREATE FUNCTION public.marketplace_viewer_miles(_listing uuid,_ws uuid) RETURNS double precision LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.haversine_miles(np.service_base_lat,np.service_base_lng,p.lat,p.lng) FROM public.provider_network_profiles np CROSS JOIN LATERAL public.marketplace_first_pickup(_listing) p
 WHERE np.workspace_id=_ws AND np.service_base_lat IS NOT NULL AND np.service_base_lng IS NOT NULL AND np.service_base_verified_at IS NOT NULL AND p.lat IS NOT NULL AND p.lng IS NOT NULL $$;
-- Private: the same rule the feed applies to one provider and one listing, whatever the listing's current status.
CREATE FUNCTION public.marketplace_viewer_eligible(_listing uuid,_ws uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_ws AND w.account_type='provider' AND w.status='active')
  AND coalesce(public.provider_network_entitled(_ws),false)
  AND coalesce(public.marketplace_viewer_miles(_listing,_ws)<=coalesce((SELECT radius_miles FROM public.marketplace_preferences WHERE workspace_id=_ws),100),false) $$;
CREATE FUNCTION public.marketplace_listing_state(_listing uuid,_ws uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE WHEN m.status='awarded' THEN CASE WHEN m.source_workspace_id=_ws THEN 'awarded' WHEN m.awarded_workspace_id=_ws THEN 'awarded_to_you' ELSE 'awarded_other' END
  WHEN m.status='withdrawn' THEN 'withdrawn' WHEN m.expires_at<=now() THEN 'expired' WHEN NOT public.marketplace_listing_current(m.id) THEN 'unavailable' ELSE 'open' END
 FROM public.marketplace_listings m WHERE m.id=_listing $$;
CREATE FUNCTION public.marketplace_connection_state(_me uuid,_other uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM public.account_business_connections c WHERE c.active AND ((c.workspace_a=_me AND c.workspace_b=_other) OR (c.workspace_a=_other AND c.workspace_b=_me))) THEN 'connected'
  WHEN EXISTS(SELECT 1 FROM public.account_connection_invitations i WHERE i.inviter_workspace_id=_me AND i.recipient_workspace_id=_other AND i.status='pending' AND i.expires_at>now()) THEN 'outgoing'
  WHEN EXISTS(SELECT 1 FROM public.account_connection_invitations i WHERE i.inviter_workspace_id=_other AND i.recipient_workspace_id=_me AND i.status='pending' AND i.expires_at>now()) THEN 'incoming'
  ELSE 'none' END $$;

-- Private: the single atomic award. Runs inside the caller's transaction after the booking and listing rows are locked; any failure raises and leaves nothing behind.
CREATE FUNCTION public.marketplace_award(_listing uuid,_response uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.marketplace_listings;r public.marketplace_responses;t public.trips;f public.trip_schedule_legs;plat double precision;plng double precision;
 did uuid;wid uuid;oid uuid;uid uuid;req_mfn text;represented uuid;source_id text;service text;radius integer;pm text;pr text;pw text;x record;
BEGIN
 SELECT * INTO m FROM public.marketplace_listings WHERE id=_listing FOR UPDATE;
 SELECT * INTO r FROM public.marketplace_responses WHERE id=_response FOR UPDATE;
 IF m.id IS NULL OR r.id IS NULL OR r.listing_id<>m.id OR m.status<>'open' OR m.expires_at<=now() OR r.status<>'pending' OR NOT public.marketplace_listing_current(m.id) THEN RAISE EXCEPTION 'Marketplace: this listing is no longer available'; END IF;
 IF r.provider_workspace_id=m.source_workspace_id OR NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=r.provider_workspace_id AND w.account_type='provider' AND w.status='active' AND NOT w.is_test_account)
  OR NOT coalesce(public.provider_network_entitled(r.provider_workspace_id),false) THEN RAISE EXCEPTION 'Marketplace: the responding provider is not currently eligible for Network referrals'; END IF;
 SELECT * INTO t FROM public.trips WHERE id=m.trip_id;
 SELECT p.lat,p.lng INTO plat,plng FROM public.marketplace_first_pickup(m.id) p;
 IF plat IS NULL OR plng IS NULL THEN RAISE EXCEPTION 'Marketplace: the first offered pickup has not been located'; END IF;
 SELECT * INTO f FROM public.trip_schedule_legs l WHERE l.id=ANY(m.leg_ids) AND l.retired_at IS NULL ORDER BY l.sequence LIMIT 1;
 SELECT q.requester_user_id,q.mfn_id,q.on_behalf_of_user_id INTO uid,req_mfn,represented FROM public.ride_requests q WHERE q.id=t.ride_request_id;
 uid:=coalesce(uid,t.created_by); source_id:=coalesce(req_mfn,t.display_id,t.trip_number); service:=t.transport_type;
 IF source_id IS NULL OR f.id IS NULL OR f.leg_date IS NULL OR f.start_time IS NULL OR service NOT IN ('ambulatory','wheelchair','gurney','stretcher') THEN RAISE EXCEPTION 'Marketplace: this booking is missing the date, time, service or booking ID a referral needs'; END IF;
 radius:=coalesce((SELECT radius_miles FROM public.marketplace_preferences WHERE workspace_id=r.provider_workspace_id),100);
 pm:=coalesce(current_setting('app.referral_mode',true),'');pr:=coalesce(current_setting('app.referral_receiver',true),'');pw:=coalesce(current_setting('app.network_write',true),'');
 PERFORM set_config('app.referral_mode','directed',true);PERFORM set_config('app.referral_receiver',r.provider_workspace_id::text,true);PERFORM set_config('app.network_write','true',true);
 -- Existing referral record for exactly the offered legs, addressed to the winner only, at the agreed total.
 INSERT INTO public.trip_distributions(trip_id,source_workspace_id,original_person_id,original_person_mfn_id,original_workspace_mfn_id,acting_person_id,acting_person_mfn_id,represented_person_id,
  submission_source,source_mfn_id,service_type,pickup_area,destination_area,pickup_date,pickup_time,trip_type,estimated_miles,amount_cents,capability,pickup_lat,pickup_lng,expires_at,leg_ids,
  payment_responsibility_ack_at,payment_responsibility_ack_by)
 VALUES(m.trip_id,m.source_workspace_id,uid,(SELECT mfn_id FROM public.user_profiles WHERE user_id=uid),(SELECT mfn_id FROM public.workspaces WHERE id=m.source_workspace_id),m.posted_by,
  (SELECT mfn_id FROM public.user_profiles WHERE user_id=m.posted_by),represented,'provider_shared',source_id,service,coalesce(nullif(btrim(f.from_city),''),t.pickup_city),coalesce(nullif(btrim(f.to_city),''),t.dropoff_city),
  f.leg_date,f.start_time,CASE WHEN jsonb_typeof(t.additional_stops)='array' AND jsonb_array_length(t.additional_stops)>0 THEN 'multi_trip' WHEN coalesce(t.round_trip,false) THEN 'round_trip' ELSE 'one_way' END,
  coalesce(t.distance_miles,t.estimated_miles),r.amount_cents,CASE WHEN service='gurney' THEN 'stretcher' ELSE service END,plat,plng,m.expires_at,m.leg_ids,m.payment_ack_at,m.posted_by)
 RETURNING id INTO did;
 INSERT INTO public.trip_distribution_waves(distribution_id,radius_miles,sent_by) VALUES(did,radius,m.posted_by) RETURNING id INTO wid;
 INSERT INTO public.provider_trip_offers(distribution_id,wave_id,provider_workspace_id,amount_cents,expires_at) VALUES(did,wid,r.provider_workspace_id,r.amount_cents,m.expires_at) RETURNING id INTO oid;
 IF r.kind='counter' THEN
  INSERT INTO public.trip_offer_negotiations(offer_id,actor_id,actor_mfn_id,side,action,amount_cents) VALUES(oid,r.submitted_by,(SELECT mfn_id FROM public.user_profiles WHERE user_id=r.submitted_by),'provider','counter',r.amount_cents);
  INSERT INTO public.trip_offer_negotiations(offer_id,actor_id,actor_mfn_id,side,action,amount_cents) VALUES(oid,auth.uid(),(SELECT mfn_id FROM public.user_profiles WHERE user_id=auth.uid()),'source','accept',r.amount_cents);
 ELSE
  INSERT INTO public.trip_offer_negotiations(offer_id,actor_id,actor_mfn_id,side,action,amount_cents) VALUES(oid,auth.uid(),(SELECT mfn_id FROM public.user_profiles WHERE user_id=auth.uid()),'provider','accept',r.amount_cents);
 END IF;
 -- Existing leg transfer: only the offered legs change performing provider; siblings and the booking are untouched.
 PERFORM public.apply_referral_legs(did,m.trip_id,r.provider_workspace_id,r.amount_cents);
 IF (SELECT count(*) FROM public.trip_schedule_legs l WHERE l.referral_distribution_id=did AND l.performing_workspace_id=r.provider_workspace_id AND l.retired_at IS NULL)<>cardinality(m.leg_ids)
  OR EXISTS(SELECT 1 FROM public.trip_schedule_legs l WHERE l.referral_distribution_id=did AND NOT l.id=ANY(m.leg_ids)) THEN RAISE EXCEPTION 'Marketplace: the offered legs could not be transferred'; END IF;
 -- Selecting the provider is what the existing settlement trigger records: one settlement at the offer's amount.
 UPDATE public.trip_distributions SET selected_workspace_id=r.provider_workspace_id,selected_offer_id=oid,accepted_by=r.submitted_by,approved_by=auth.uid(),status='provider_selected',current_radius=radius,updated_at=now() WHERE id=did;
 UPDATE public.provider_trip_offers SET status='accepted',accepted_by=r.submitted_by,approved_by=auth.uid(),updated_at=now() WHERE id=oid;
 PERFORM public.network_audit(did,oid,'provider_selected',jsonb_build_object('provider_workspace_id',r.provider_workspace_id,'trip_id',m.trip_id,'amount_cents',r.amount_cents,'marketplace_listing',m.listing_code,'price_path',r.kind));
 PERFORM public.network_audit(did,oid,'trip_assignment_reserved',jsonb_build_object('trip_id',m.trip_id,'amount_cents',r.amount_cents,'leg_numbers',to_jsonb(m.leg_numbers)));
 UPDATE public.marketplace_listings SET status='awarded',awarded_workspace_id=r.provider_workspace_id,awarded_amount_cents=r.amount_cents,awarded_at=now(),awarded_distribution_id=did,awarded_response_id=r.id WHERE id=m.id;
 UPDATE public.marketplace_responses SET status='awarded',decided_at=now(),decided_by=auth.uid() WHERE id=r.id;
 FOR x IN UPDATE public.marketplace_responses SET status='closed',decided_at=now() WHERE listing_id=m.id AND status='pending' RETURNING id,provider_workspace_id,amount_cents LOOP
  PERFORM public.marketplace_event(m.id,x.id,x.provider_workspace_id,'poster','closed_other_awarded',x.amount_cents);
 END LOOP;
 PERFORM public.marketplace_event(m.id,r.id,r.provider_workspace_id,CASE WHEN r.kind='counter' THEN 'poster' ELSE 'provider' END,'awarded',r.amount_cents);
 PERFORM set_config('app.referral_mode',pm,true);PERFORM set_config('app.referral_receiver',pr,true);PERFORM set_config('app.network_write',pw,true);
 RETURN did;
END $$;

-- What the listing looks like now, for a caller that just acted on it.
CREATE FUNCTION public.marketplace_closed_result(_listing uuid,_ws uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE public.marketplace_listing_state(_listing,_ws)
  WHEN 'awarded_other' THEN jsonb_build_object('ok',false,'code','taken','message','Another provider was awarded this listing first. Nothing changed for you.')
  WHEN 'awarded' THEN jsonb_build_object('ok',false,'code','taken','message','This listing has already been awarded.')
  WHEN 'awarded_to_you' THEN jsonb_build_object('ok',false,'code','taken','message','This listing has already been awarded to you.')
  WHEN 'withdrawn' THEN jsonb_build_object('ok',false,'code','withdrawn','message','The posting provider withdrew this listing.')
  WHEN 'expired' THEN jsonb_build_object('ok',false,'code','expired','message','This listing expired before it was awarded.')
  WHEN 'unavailable' THEN jsonb_build_object('ok',false,'code','unavailable','message','These legs are no longer available to offer.')
  WHEN 'open' THEN NULL ELSE jsonb_build_object('ok',false,'code','unavailable','message','This listing is not available.') END $$;

-- A provider accepts the posted total, proposes one alternative total for all offered legs, or withdraws their pending counter.
CREATE FUNCTION public.marketplace_respond(_listing uuid,_ws uuid,_action text,_amount integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.marketplace_listings;r public.marketplace_responses;tid uuid;closed jsonb;did uuid;msg text;
BEGIN
 IF _ws IS NULL OR NOT public.network_workspace_access(_ws,true) THEN RAISE EXCEPTION 'Marketplace: provider access required'; END IF;
 IF _action IS NULL OR _action NOT IN ('accept','counter','withdraw_counter') THEN RAISE EXCEPTION 'Marketplace: choose Accept or Counter'; END IF;
 SELECT trip_id INTO tid FROM public.marketplace_listings WHERE id=_listing;
 IF tid IS NULL THEN RETURN jsonb_build_object('ok',false,'code','unavailable','message','This listing is not available.'); END IF;
 -- Booking first, then the listing: the same order every referral writer uses, so simultaneous responses queue instead of deadlocking.
 PERFORM 1 FROM public.trips WHERE id=tid FOR UPDATE;
 SELECT * INTO m FROM public.marketplace_listings WHERE id=_listing FOR UPDATE;
 IF m.source_workspace_id=_ws THEN RAISE EXCEPTION 'Marketplace: you posted this listing'; END IF;
 IF _action='withdraw_counter' THEN
  UPDATE public.marketplace_responses SET status='withdrawn',decided_at=now(),decided_by=auth.uid() WHERE listing_id=m.id AND provider_workspace_id=_ws AND status='pending' AND kind='counter' RETURNING * INTO r;
  IF r.id IS NOT NULL THEN PERFORM public.marketplace_event(m.id,r.id,_ws,'provider','counter_withdrawn',r.amount_cents); END IF;
  RETURN jsonb_build_object('ok',true,'code','counter_withdrawn','already',r.id IS NULL);
 END IF;
 IF m.status='awarded' AND m.awarded_workspace_id=_ws THEN RETURN jsonb_build_object('ok',true,'code','awarded','already',true,'amountCents',m.awarded_amount_cents); END IF;
 closed:=public.marketplace_closed_result(m.id,_ws);
 IF closed IS NOT NULL THEN RETURN closed; END IF;
 IF NOT public.marketplace_viewer_eligible(m.id,_ws) THEN RETURN jsonb_build_object('ok',false,'code','ineligible','message','Your account is not currently eligible for this listing. An active Network membership, a verified operating base and a first pickup inside your Marketplace radius are required.'); END IF;
 IF _amount IS NULL OR _amount<=0 OR _amount>10000000 THEN RAISE EXCEPTION 'Marketplace: enter one total amount for all offered legs'; END IF;
 IF _action='accept' THEN
  IF _amount<>m.amount_cents THEN RETURN jsonb_build_object('ok',false,'code','changed','message','The posted total is different from the one you reviewed. Review the listing again.'); END IF;
  BEGIN
   UPDATE public.marketplace_responses SET status='superseded',decided_at=now(),decided_by=auth.uid() WHERE listing_id=m.id AND provider_workspace_id=_ws AND status='pending';
   INSERT INTO public.marketplace_responses(listing_id,provider_workspace_id,kind,amount_cents,submitted_by) VALUES(m.id,_ws,'accept',m.amount_cents,auth.uid()) RETURNING * INTO r;
   PERFORM public.marketplace_event(m.id,r.id,_ws,'provider','accepted_as_posted',r.amount_cents);
   did:=public.marketplace_award(m.id,r.id);
  EXCEPTION WHEN raise_exception THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT;
   RETURN jsonb_build_object('ok',false,'code','blocked','message','This award could not be completed, so nothing was changed. '||regexp_replace(msg,'^Marketplace: ','')||'.');
  END;
  RETURN jsonb_build_object('ok',true,'code','awarded','already',false,'amountCents',m.amount_cents);
 END IF;
 IF _amount=m.amount_cents THEN RAISE EXCEPTION 'Marketplace: that is the posted total — use Accept instead of a counteroffer'; END IF;
 SELECT * INTO r FROM public.marketplace_responses WHERE listing_id=m.id AND provider_workspace_id=_ws AND status='pending' FOR UPDATE;
 IF r.id IS NOT NULL AND r.kind='counter' AND r.amount_cents=_amount THEN RETURN jsonb_build_object('ok',true,'code','counter_pending','already',true,'responseId',r.id,'amountCents',r.amount_cents); END IF;
 IF r.id IS NOT NULL THEN UPDATE public.marketplace_responses SET status='superseded',decided_at=now(),decided_by=auth.uid() WHERE id=r.id; END IF;
 INSERT INTO public.marketplace_responses(listing_id,provider_workspace_id,kind,amount_cents,submitted_by) VALUES(m.id,_ws,'counter',_amount,auth.uid()) RETURNING * INTO r;
 PERFORM public.marketplace_event(m.id,r.id,_ws,'provider','counter_submitted',_amount);
 RETURN jsonb_build_object('ok',true,'code','counter_pending','already',false,'responseId',r.id,'amountCents',r.amount_cents);
END $$;

-- The posting provider confirms one specific, still-current counteroffer at its proposed total, or declines it.
CREATE FUNCTION public.marketplace_decide(_response uuid,_action text,_amount integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.marketplace_listings;r public.marketplace_responses;lid uuid;tid uuid;closed jsonb;did uuid;msg text;
BEGIN
 IF _action IS NULL OR _action NOT IN ('confirm','decline') THEN RAISE EXCEPTION 'Marketplace: choose Confirm or Decline'; END IF;
 SELECT x.listing_id,l.trip_id INTO lid,tid FROM public.marketplace_responses x JOIN public.marketplace_listings l ON l.id=x.listing_id WHERE x.id=_response;
 IF lid IS NULL OR NOT public.network_workspace_access((SELECT source_workspace_id FROM public.marketplace_listings WHERE id=lid),true) THEN RAISE EXCEPTION 'Marketplace: only the posting provider can decide this counteroffer'; END IF;
 PERFORM 1 FROM public.trips WHERE id=tid FOR UPDATE;
 SELECT * INTO m FROM public.marketplace_listings WHERE id=lid FOR UPDATE;
 SELECT * INTO r FROM public.marketplace_responses WHERE id=_response FOR UPDATE;
 IF m.status='awarded' AND m.awarded_response_id=r.id AND _action='confirm' THEN RETURN jsonb_build_object('ok',true,'code','awarded','already',true,'amountCents',m.awarded_amount_cents); END IF;
 IF _action='decline' THEN
  IF r.status='declined' THEN RETURN jsonb_build_object('ok',true,'code','declined','already',true); END IF;
  IF r.status<>'pending' THEN RETURN jsonb_build_object('ok',false,'code','changed','message','This counteroffer is no longer pending.'); END IF;
  UPDATE public.marketplace_responses SET status='declined',decided_at=now(),decided_by=auth.uid() WHERE id=r.id;
  PERFORM public.marketplace_event(m.id,r.id,r.provider_workspace_id,'poster','counter_declined',r.amount_cents);
  RETURN jsonb_build_object('ok',true,'code','declined','already',false);
 END IF;
 closed:=public.marketplace_closed_result(m.id,m.source_workspace_id);
 IF closed IS NOT NULL THEN RETURN closed; END IF;
 IF r.status<>'pending' OR r.kind<>'counter' OR _amount IS DISTINCT FROM r.amount_cents THEN RETURN jsonb_build_object('ok',false,'code','changed','message','This counteroffer was changed or withdrawn. Review the provider''s latest total before confirming.'); END IF;
 BEGIN
  PERFORM public.marketplace_event(m.id,r.id,r.provider_workspace_id,'poster','counter_confirmed',r.amount_cents);
  did:=public.marketplace_award(m.id,r.id);
 EXCEPTION WHEN raise_exception THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT;
  RETURN jsonb_build_object('ok',false,'code','blocked','message','This award could not be completed, so nothing was changed. '||regexp_replace(msg,'^Marketplace: ','')||'.');
 END;
 RETURN jsonb_build_object('ok',true,'code','awarded','already',false,'amountCents',r.amount_cents);
END $$;

CREATE OR REPLACE FUNCTION public.withdraw_marketplace_listing(_listing uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.marketplace_listings;tid uuid;x record;
BEGIN
 SELECT trip_id INTO tid FROM public.marketplace_listings WHERE id=_listing;
 PERFORM 1 FROM public.trips WHERE id=tid FOR UPDATE;
 SELECT * INTO m FROM public.marketplace_listings WHERE id=_listing FOR UPDATE;
 IF m.id IS NULL OR NOT public.network_workspace_access(m.source_workspace_id,true) THEN RAISE EXCEPTION 'Marketplace: posting unavailable'; END IF;
 IF m.status='awarded' THEN RAISE EXCEPTION 'Marketplace: this listing was already awarded and can no longer be withdrawn'; END IF;
 IF m.status='open' THEN
  UPDATE public.marketplace_listings SET status='withdrawn',withdrawn_at=now(),withdrawn_by=auth.uid() WHERE id=_listing;
  PERFORM public.marketplace_event(m.id,NULL,NULL,'poster','listing_withdrawn',NULL);
  FOR x IN UPDATE public.marketplace_responses SET status='closed',decided_at=now() WHERE listing_id=m.id AND status='pending' RETURNING id,provider_workspace_id,amount_cents LOOP
   PERFORM public.marketplace_event(m.id,x.id,x.provider_workspace_id,'poster','closed_listing_withdrawn',x.amount_cents);
  END LOOP;
 END IF;
 RETURN true;
END $$;

-- One listing by ID for whoever may see it. Before an award everyone gets the approximate card; exact awarded-leg details go only to the poster and the awarded provider.
CREATE FUNCTION public.marketplace_listing_view(_listing uuid,_ws uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.marketplace_listings;my_role text;st text;poster_name text;res jsonb;entitled_view boolean;
BEGIN
 IF _ws IS NULL OR NOT public.network_workspace_access(_ws,false) OR NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_ws AND w.account_type='provider' AND w.status='active') THEN RAISE EXCEPTION 'Marketplace: provider access required'; END IF;
 SELECT * INTO m FROM public.marketplace_listings WHERE id=_listing;
 my_role:=CASE WHEN m.source_workspace_id=_ws THEN 'poster' ELSE 'provider' END;
 IF m.id IS NULL OR (my_role='provider' AND m.awarded_workspace_id IS DISTINCT FROM _ws AND NOT EXISTS(SELECT 1 FROM public.marketplace_responses x WHERE x.listing_id=m.id AND x.provider_workspace_id=_ws)
   AND NOT public.marketplace_viewer_eligible(m.id,_ws)) THEN RAISE EXCEPTION 'Marketplace: this listing is not available to your account'; END IF;
 st:=public.marketplace_listing_state(m.id,_ws);
 entitled_view:=m.status='awarded' AND (my_role='poster' OR m.awarded_workspace_id=_ws);
 SELECT display_name INTO poster_name FROM public.workspaces WHERE id=m.source_workspace_id;
 res:=public.marketplace_listing_card(m.id,CASE WHEN my_role='provider' THEN public.marketplace_viewer_miles(m.id,_ws) END)||jsonb_build_object('role',my_role,'state',st,
  'canRespond',my_role='provider' AND st='open' AND public.marketplace_viewer_eligible(m.id,_ws) AND public.network_workspace_access(_ws,true),
  'canDecide',my_role='poster' AND public.network_workspace_access(_ws,true),
  'history',(SELECT coalesce(jsonb_agg(h.e ORDER BY h.ts,h.ord),'[]'::jsonb) FROM (
    SELECT m.created_at ts,0 ord,jsonb_build_object('at',m.created_at,'type','posted','side','poster','amountCents',m.amount_cents,'by',poster_name) e
    UNION ALL SELECT ev.created_at,1,jsonb_build_object('at',ev.created_at,'type',ev.event_type,'side',ev.actor_side,'amountCents',ev.amount_cents,
      'by',CASE WHEN ev.actor_side='poster' THEN poster_name ELSE (SELECT display_name FROM public.workspaces WHERE id=ev.workspace_id) END,
      'about',CASE WHEN my_role='poster' AND ev.workspace_id IS NOT NULL THEN (SELECT display_name FROM public.workspaces WHERE id=ev.workspace_id) END)
     FROM public.marketplace_events ev WHERE ev.listing_id=m.id AND (my_role='poster' OR ev.workspace_id IS NULL OR ev.workspace_id=_ws)) h));
 IF my_role='poster' THEN
  res:=res||jsonb_build_object('responses',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'provider',w.display_name,'providerMfnId',w.mfn_id,'kind',x.kind,'amountCents',x.amount_cents,'status',x.status,
    'at',x.created_at,'connection',public.marketplace_connection_state(_ws,x.provider_workspace_id)) ORDER BY x.created_at DESC),'[]'::jsonb)
   FROM public.marketplace_responses x JOIN public.workspaces w ON w.id=x.provider_workspace_id WHERE x.listing_id=m.id AND x.status<>'superseded'));
 ELSE
  res:=res||jsonb_build_object('connection',public.marketplace_connection_state(_ws,m.source_workspace_id),
   'myResponse',(SELECT jsonb_build_object('id',x.id,'kind',x.kind,'amountCents',x.amount_cents,'status',x.status,'at',x.created_at) FROM public.marketplace_responses x
     WHERE x.listing_id=m.id AND x.provider_workspace_id=_ws ORDER BY x.created_at DESC LIMIT 1));
 END IF;
 IF entitled_view THEN
  res:=res||jsonb_build_object('awarded',jsonb_build_object('amountCents',m.awarded_amount_cents,'at',m.awarded_at,'provider',(SELECT display_name FROM public.workspaces WHERE id=m.awarded_workspace_id),
   'providerMfnId',(SELECT mfn_id FROM public.workspaces WHERE id=m.awarded_workspace_id),'distributionId',m.awarded_distribution_id,
   'offerId',(SELECT selected_offer_id FROM public.trip_distributions WHERE id=m.awarded_distribution_id),
   'pricePath',(SELECT kind FROM public.marketplace_responses WHERE id=m.awarded_response_id),
   'passenger',(SELECT nullif(btrim(coalesce(t.patient_first_name,'')||' '||left(coalesce(t.patient_last_name,''),1)),'') FROM public.trips t WHERE t.id=m.trip_id),
   'legs',public.network_referral_legs(m.awarded_distribution_id,true)));
 END IF;
 RETURN res;
END $$;

-- Marketplace Sent (this provider's postings) and Marketplace Received (listings this provider responded to or was awarded).
CREATE FUNCTION public.marketplace_activity(_ws uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF _ws IS NULL OR NOT public.network_workspace_access(_ws,false) OR NOT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=_ws AND w.account_type='provider' AND w.status='active') THEN RAISE EXCEPTION 'Marketplace: provider access required'; END IF;
 RETURN jsonb_build_object(
  'sent',(SELECT coalesce(jsonb_agg(public.marketplace_listing_card(m.id,NULL)||jsonb_build_object('role','poster','state',public.marketplace_listing_state(m.id,_ws),
     'pendingCounters',(SELECT count(*) FROM public.marketplace_responses x WHERE x.listing_id=m.id AND x.status='pending' AND x.kind='counter'),
     'awardedAmountCents',m.awarded_amount_cents,'awardedTo',(SELECT display_name FROM public.workspaces WHERE id=m.awarded_workspace_id)) ORDER BY m.created_at DESC),'[]'::jsonb)
    FROM public.marketplace_listings m WHERE m.source_workspace_id=_ws),
  'received',(SELECT coalesce(jsonb_agg(public.marketplace_listing_card(m.id,public.marketplace_viewer_miles(m.id,_ws))||jsonb_build_object('role','provider','state',public.marketplace_listing_state(m.id,_ws),
     'awardedAmountCents',CASE WHEN m.awarded_workspace_id=_ws THEN m.awarded_amount_cents END,
     'myResponse',(SELECT jsonb_build_object('id',x.id,'kind',x.kind,'amountCents',x.amount_cents,'status',x.status,'at',x.created_at) FROM public.marketplace_responses x
       WHERE x.listing_id=m.id AND x.provider_workspace_id=_ws ORDER BY x.created_at DESC LIMIT 1)) ORDER BY m.created_at DESC),'[]'::jsonb)
    FROM public.marketplace_listings m WHERE m.source_workspace_id<>_ws AND (m.awarded_workspace_id=_ws OR EXISTS(SELECT 1 FROM public.marketplace_responses x WHERE x.listing_id=m.id AND x.provider_workspace_id=_ws))));
END $$;

-- Request Connection reuses the existing Connections request; it never awards, shares contacts or is required for accepting.
CREATE FUNCTION public.marketplace_request_connection(_listing uuid,_ws uuid,_response uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.marketplace_listings;target uuid;st text;
BEGIN
 IF _ws IS NULL OR NOT public.network_workspace_access(_ws,true) THEN RAISE EXCEPTION 'Marketplace: provider access required'; END IF;
 SELECT * INTO m FROM public.marketplace_listings WHERE id=_listing;
 IF m.id IS NULL THEN RAISE EXCEPTION 'Marketplace: this listing is not available to your account'; END IF;
 IF m.source_workspace_id=_ws THEN SELECT x.provider_workspace_id INTO target FROM public.marketplace_responses x WHERE x.id=_response AND x.listing_id=m.id;
 ELSIF m.awarded_workspace_id=_ws OR EXISTS(SELECT 1 FROM public.marketplace_responses x WHERE x.listing_id=m.id AND x.provider_workspace_id=_ws) OR public.marketplace_viewer_eligible(m.id,_ws) THEN target:=m.source_workspace_id; END IF;
 IF target IS NULL THEN RAISE EXCEPTION 'Marketplace: this listing is not available to your account'; END IF;
 st:=public.marketplace_connection_state(_ws,target);
 IF st<>'none' THEN RETURN jsonb_build_object('status',st,'created',false); END IF;
 PERFORM public.request_existing_account_connection(_ws,target,true);
 RETURN jsonb_build_object('status','outgoing','created',true);
END $$;

REVOKE ALL ON FUNCTION public.guard_marketplace_event(),public.marketplace_event(uuid,uuid,uuid,text,text,integer),public.marketplace_viewer_miles(uuid,uuid),public.marketplace_viewer_eligible(uuid,uuid),
 public.marketplace_listing_state(uuid,uuid),public.marketplace_connection_state(uuid,uuid),public.marketplace_award(uuid,uuid),public.marketplace_closed_result(uuid,uuid),
 public.marketplace_respond(uuid,uuid,text,integer),public.marketplace_decide(uuid,text,integer),public.marketplace_listing_view(uuid,uuid),public.marketplace_activity(uuid),
 public.marketplace_request_connection(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_respond(uuid,uuid,text,integer),public.marketplace_decide(uuid,text,integer),public.marketplace_listing_view(uuid,uuid),public.marketplace_activity(uuid),
 public.marketplace_request_connection(uuid,uuid,uuid) TO authenticated;
