CREATE TABLE public.driver_leg_offers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), leg_id uuid NOT NULL REFERENCES public.trip_schedule_legs(id), driver_id uuid NOT NULL REFERENCES public.drivers(id), workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 leg_date date NOT NULL, start_time time, end_time time, vehicle_id uuid, payout_cents integer, payout_kind text,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','withdrawn')), created_at timestamptz NOT NULL DEFAULT now(), responded_at timestamptz
);
GRANT SELECT ON public.driver_leg_offers TO authenticated;
GRANT ALL ON public.driver_leg_offers TO service_role;
ALTER TABLE public.driver_leg_offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY driver_own_leg_offer ON public.driver_leg_offers FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.driver_account_links a JOIN public.drivers d ON d.id=a.driver_id WHERE a.driver_id=driver_leg_offers.driver_id AND a.workspace_id=driver_leg_offers.workspace_id AND a.user_id=auth.uid() AND d.user_id=auth.uid() AND a.status='connected'));
CREATE POLICY provider_leg_offer_read ON public.driver_leg_offers FOR SELECT TO authenticated USING(public.network_workspace_access(workspace_id,false));
CREATE UNIQUE INDEX driver_leg_offer_current ON public.driver_leg_offers(leg_id) WHERE status IN ('pending','accepted');
CREATE INDEX driver_leg_offer_driver_date ON public.driver_leg_offers(driver_id,leg_date);

CREATE FUNCTION public.capture_driver_leg_offer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE needs_response boolean;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.driver_id,NEW.vehicle_id,NEW.leg_date,NEW.start_time,NEW.end_time,NEW.payout_cents,NEW.payout_kind,NEW.referral_distribution_id,NEW.retired_at) IS NOT DISTINCT FROM (OLD.driver_id,OLD.vehicle_id,OLD.leg_date,OLD.start_time,OLD.end_time,OLD.payout_cents,OLD.payout_kind,OLD.referral_distribution_id,OLD.retired_at) THEN RETURN NULL; END IF;
 END IF;
 UPDATE public.driver_leg_offers SET status='withdrawn' WHERE leg_id=NEW.id AND status IN ('pending','accepted');
 IF NEW.driver_id IS NULL OR NEW.retired_at IS NOT NULL OR NEW.status<>'scheduled' THEN RETURN NULL; END IF;
 SELECT d.employment_type='independent_contractor' OR NEW.referral_distribution_id IS NOT NULL INTO needs_response FROM public.drivers d WHERE d.id=NEW.driver_id AND d.workspace_id=coalesce(NEW.performing_workspace_id,NEW.workspace_id);
 IF coalesce(needs_response,false) THEN
 INSERT INTO public.driver_leg_offers(leg_id,driver_id,workspace_id,leg_date,start_time,end_time,vehicle_id,payout_cents,payout_kind)
 VALUES(NEW.id,NEW.driver_id,coalesce(NEW.performing_workspace_id,NEW.workspace_id),NEW.leg_date,NEW.start_time,NEW.end_time,NEW.vehicle_id,NEW.payout_cents,NEW.payout_kind);
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.capture_driver_leg_offer() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_driver_leg_offer AFTER INSERT OR UPDATE OF driver_id,vehicle_id,leg_date,start_time,end_time,payout_cents,payout_kind,referral_distribution_id,retired_at ON public.trip_schedule_legs FOR EACH ROW EXECUTE FUNCTION public.capture_driver_leg_offer();
-- Existing active assignments receive a pending response, never fabricated acceptance/history.
INSERT INTO public.driver_leg_offers(leg_id,driver_id,workspace_id,leg_date,start_time,end_time,vehicle_id,payout_cents,payout_kind)
SELECT s.id,s.driver_id,coalesce(s.performing_workspace_id,s.workspace_id),s.leg_date,s.start_time,s.end_time,s.vehicle_id,s.payout_cents,s.payout_kind FROM public.trip_schedule_legs s JOIN public.drivers d ON d.id=s.driver_id AND d.workspace_id=coalesce(s.performing_workspace_id,s.workspace_id) JOIN public.trips t ON t.id=s.trip_id WHERE s.retired_at IS NULL AND s.status='scheduled' AND t.status NOT IN ('completed','canceled','cancelled','no_show') AND (d.employment_type='independent_contractor' OR s.referral_distribution_id IS NOT NULL);

CREATE FUNCTION public.respond_to_driver_leg(_offer uuid,_accept boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.driver_leg_offers; s public.trip_schedule_legs; t public.trips; d public.drivers; svc text; shift jsonb;
BEGIN
 IF auth.uid() IS NULL OR _accept IS NULL THEN RAISE EXCEPTION 'Sign in and choose Accept or Decline'; END IF;
 SELECT * INTO o FROM public.driver_leg_offers WHERE id=_offer;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Own connected driver offer required'; END IF;
 -- Same lock order as provider assignment: booking, leg, driver/link, offer.
 SELECT t2.* INTO t FROM public.trips t2 JOIN public.trip_schedule_legs s2 ON s2.trip_id=t2.id WHERE s2.id=o.leg_id FOR UPDATE OF t2;
 SELECT * INTO s FROM public.trip_schedule_legs WHERE id=o.leg_id FOR UPDATE;
 SELECT * INTO d FROM public.drivers WHERE id=o.driver_id AND user_id=auth.uid() FOR UPDATE;
 PERFORM a.id FROM public.driver_account_links a WHERE a.driver_id=o.driver_id AND a.workspace_id=o.workspace_id AND a.user_id=auth.uid() AND a.status='connected' FOR UPDATE;
 IF d.id IS NULL OR NOT FOUND OR d.workspace_id IS DISTINCT FROM o.workspace_id THEN RAISE EXCEPTION 'Own connected driver offer required'; END IF;
 SELECT * INTO o FROM public.driver_leg_offers WHERE id=_offer FOR UPDATE;
 IF (o.status='accepted' AND _accept) OR (o.status='declined' AND NOT _accept) THEN RETURN jsonb_build_object('ok',true,'already',true,'status',o.status); END IF;
 IF o.status<>'pending' OR s.driver_id IS DISTINCT FROM o.driver_id OR s.retired_at IS NOT NULL OR s.status<>'scheduled' OR t.status IN ('completed','canceled','cancelled','no_show') OR (s.leg_date,s.start_time,s.end_time,s.vehicle_id,s.payout_cents) IS DISTINCT FROM (o.leg_date,o.start_time,o.end_time,o.vehicle_id,o.payout_cents) THEN RAISE EXCEPTION 'This offer is no longer available; refresh your schedule'; END IF;
 IF d.employment_type IS DISTINCT FROM 'independent_contractor' AND s.referral_distribution_id IS NULL THEN RAISE EXCEPTION 'Only W-9 or referral driver offers can be answered'; END IF;
 IF _accept THEN
  IF o.payout_cents IS NULL THEN RAISE EXCEPTION 'The provider must set the payout before you accept'; END IF;
  svc:=CASE WHEN t.transport_type='gurney' THEN 'stretcher' ELSE t.transport_type END;
  IF NOT public.provider_driver_available(d.id,o.workspace_id,svc,s.leg_date) THEN RAISE EXCEPTION 'Driver is no longer available for this leg'; END IF;
  IF d.availability->>'mode'='weekly' THEN
   shift:=d.availability->'days'->(extract(dow FROM s.leg_date)::int::text);
   IF shift IS NULL OR coalesce((shift->>'off')::boolean,false) OR s.start_time IS NULL OR s.end_time IS NULL OR s.start_time<coalesce(shift->>'start','09:00')::time OR s.end_time<s.start_time OR s.end_time>coalesce(shift->>'end','17:00')::time THEN RAISE EXCEPTION 'Driver is off duty for this leg time'; END IF;
  END IF;
  IF s.vehicle_id IS NOT NULL THEN
   PERFORM v.id FROM public.vehicles v WHERE v.id=s.vehicle_id AND v.workspace_id=o.workspace_id AND v.status='active' AND v.capacity>=coalesce(t.passenger_count,1) AND public.pass4p_service_eligible(o.workspace_id,svc,v.id) FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Assigned vehicle is no longer eligible'; END IF;
   IF EXISTS(SELECT 1 FROM public.trip_schedule_legs x JOIN public.trips xt ON xt.id=x.trip_id WHERE x.id<>s.id AND x.vehicle_id=s.vehicle_id AND x.retired_at IS NULL AND x.status='scheduled' AND xt.status NOT IN ('completed','canceled','cancelled','no_show') AND public.schedule_leg_range(s.leg_date,s.start_time,s.end_time,public.schedule_trip_zone(t)) && public.schedule_leg_range(x.leg_date,x.start_time,x.end_time,public.schedule_trip_zone(xt))) THEN RAISE EXCEPTION 'Vehicle is already booked at this time'; END IF;
  END IF;
 END IF;
 UPDATE public.driver_leg_offers SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,responded_at=now() WHERE id=o.id;
 IF NOT _accept THEN
  UPDATE public.trip_schedule_legs SET driver_id=NULL,vehicle_id=NULL,payout_cents=NULL,payout_kind=NULL,updated_by=auth.uid(),updated_at=now() WHERE id=s.id;
  IF s.leg_key='outbound' AND coalesce(s.performing_workspace_id,s.workspace_id)=public.schedule_trip_workspace(t) THEN
   PERFORM set_config('app.resource_assignment_trip',t.id::text,true); PERFORM set_config('app.leg_mirror',t.id::text,true);
   UPDATE public.trips SET driver_id=NULL,vehicle_id=NULL WHERE id=t.id;
   PERFORM set_config('app.leg_mirror','',true); PERFORM set_config('app.resource_assignment_trip','',true);
  END IF;
 END IF;
 INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(s.trip_id,'driver_leg_response','mfn',jsonb_build_object('actor_id',auth.uid(),'offer_id',o.id,'leg_id',s.id,'driver_id',o.driver_id,'response',CASE WHEN _accept THEN 'accepted' ELSE 'declined' END));
 RETURN jsonb_build_object('ok',true,'already',false,'status',CASE WHEN _accept THEN 'accepted' ELSE 'declined' END);
END $$;
REVOKE ALL ON FUNCTION public.respond_to_driver_leg(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.respond_to_driver_leg(uuid,boolean) TO authenticated,service_role;

CREATE FUNCTION public.guard_driver_offer_completion() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed' AND EXISTS(SELECT 1 FROM public.driver_leg_offers o WHERE o.leg_id=NEW.id AND o.status='pending') THEN RAISE EXCEPTION 'The W-9 or referral driver must accept this leg before completion'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_driver_offer_completion() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_driver_offer_completion BEFORE UPDATE OF status ON public.trip_schedule_legs FOR EACH ROW EXECUTE FUNCTION public.guard_driver_offer_completion();

CREATE FUNCTION public.my_driver_schedule_responses(_from date,_to date) RETURNS TABLE(id uuid,trip_id uuid,leg_key text,leg_date date,start_time time,end_time time,status text,completed_at timestamptz,payout_cents integer,payout_kind text,from_address text,from_city text,to_address text,to_city text,patient text,patient_first_name text,patient_last_name text,provider_name text,driver_id uuid,offer_id uuid,response_status text,response_required boolean) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR _from IS NULL OR _to IS NULL OR _to<_from OR _to-_from>366 THEN RAISE EXCEPTION 'Choose a valid calendar range'; END IF;
 RETURN QUERY
 WITH mine AS (SELECT d.id,d.workspace_id FROM public.drivers d JOIN public.driver_account_links a ON a.driver_id=d.id AND a.workspace_id=d.workspace_id WHERE d.user_id=auth.uid() AND a.user_id=auth.uid() AND a.status='connected'),
 latest AS (SELECT DISTINCT ON(o.leg_id,o.driver_id) o.* FROM public.driver_leg_offers o JOIN mine m ON m.id=o.driver_id AND m.workspace_id=o.workspace_id ORDER BY o.leg_id,o.driver_id,o.created_at DESC,o.id DESC),
 entries AS (SELECT s.id leg_id,m.id driver_id,NULL::uuid history_offer FROM public.trip_schedule_legs s JOIN mine m ON m.id=s.driver_id WHERE s.retired_at IS NULL AND s.leg_date BETWEEN _from AND _to
 UNION ALL SELECT o.leg_id,o.driver_id,o.id FROM latest o JOIN public.trip_schedule_legs s ON s.id=o.leg_id WHERE o.leg_date BETWEEN _from AND _to AND (s.driver_id IS DISTINCT FROM o.driver_id OR s.retired_at IS NOT NULL))
 SELECT s.id,s.trip_id,s.leg_key,CASE WHEN e.history_offer IS NULL THEN s.leg_date ELSE o.leg_date END,CASE WHEN e.history_offer IS NULL THEN s.start_time ELSE o.start_time END,CASE WHEN e.history_offer IS NULL THEN s.end_time ELSE o.end_time END,s.status,CASE WHEN e.history_offer IS NULL THEN s.completed_at END,CASE WHEN e.history_offer IS NULL THEN s.payout_cents ELSE o.payout_cents END,CASE WHEN e.history_offer IS NULL THEN s.payout_kind ELSE o.payout_kind END,
 CASE WHEN e.history_offer IS NULL THEN s.from_address END,CASE WHEN e.history_offer IS NULL THEN s.from_city END,CASE WHEN e.history_offer IS NULL THEN s.to_address END,CASE WHEN e.history_offer IS NULL THEN s.to_city END,CASE WHEN e.history_offer IS NULL THEN concat_ws(' ',t.patient_first_name,t.patient_last_name)::text END,CASE WHEN e.history_offer IS NULL THEN t.patient_first_name::text END,CASE WHEN e.history_offer IS NULL THEN t.patient_last_name::text END,coalesce(w.display_name,w.legal_business_name)::text,e.driver_id,o.id,
 CASE WHEN s.retired_at IS NOT NULL OR s.status='canceled' OR t.status IN ('canceled','cancelled','no_show') THEN 'withdrawn' WHEN e.history_offer IS NOT NULL AND s.driver_id IS NOT NULL AND (s.status='completed' OR NOT EXISTS(SELECT 1 FROM public.driver_leg_offers c WHERE c.leg_id=s.id AND c.status='pending')) THEN 'fulfilled' ELSE o.status END,o.id IS NOT NULL
 FROM entries e JOIN public.trip_schedule_legs s ON s.id=e.leg_id JOIN public.trips t ON t.id=s.trip_id JOIN mine m ON m.id=e.driver_id JOIN public.workspaces w ON w.id=m.workspace_id LEFT JOIN latest o ON o.leg_id=s.id AND o.driver_id=e.driver_id ORDER BY 4,5,1;
END $$;
REVOKE ALL ON FUNCTION public.my_driver_schedule_responses(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_schedule_responses(date,date) TO authenticated,service_role;
COMMENT ON FUNCTION public.my_driver_schedule_responses(date,date) IS 'Own active driver links only; former offers expose status/date/payout without patient/address data. No new partner access or Network acceptance.';