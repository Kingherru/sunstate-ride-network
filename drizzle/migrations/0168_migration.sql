CREATE OR REPLACE FUNCTION public.network_record_completion(_distribution uuid, _confirmed boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE d public.trip_distributions; t public.trips; ts timestamptz:=now();
BEGIN
 SELECT * INTO d FROM public.trip_distributions WHERE id=_distribution FOR UPDATE;
 IF d.id IS NULL OR NOT coalesce(_confirmed,false) OR d.selected_workspace_id IS NULL OR NOT public.network_workspace_access(d.selected_workspace_id,true) OR NOT EXISTS(SELECT 1 FROM public.workspaces WHERE id=d.source_workspace_id AND account_type='provider' AND status='active' AND NOT is_test_account) OR NOT EXISTS(SELECT 1 FROM public.workspaces WHERE id=d.selected_workspace_id AND account_type='provider' AND status='active' AND NOT is_test_account) THEN RAISE EXCEPTION 'Receiving provider completion permission required'; END IF;
 SELECT * INTO t FROM public.trips WHERE id=d.trip_id FOR UPDATE;
 -- Leg-scoped referral: complete when every referred leg is completed by the receiving provider.
 IF EXISTS(SELECT 1 FROM public.trip_schedule_legs WHERE referral_distribution_id=d.id AND retired_at IS NULL) THEN
   IF EXISTS(SELECT 1 FROM public.trip_schedule_legs WHERE referral_distribution_id=d.id AND retired_at IS NULL AND (status<>'completed' OR performing_workspace_id IS DISTINCT FROM d.selected_workspace_id)) THEN RAISE EXCEPTION 'Complete every referred leg first'; END IF;
 ELSIF t.id IS NULL OR t.network_distribution_id IS DISTINCT FROM d.id OR t.network_provider_workspace_id IS DISTINCT FROM d.selected_workspace_id OR t.status<>'completed' OR t.completed_at IS NULL THEN RAISE EXCEPTION 'Complete the assigned trip and required completion information first'; END IF;
 IF d.network_completed_at IS NOT NULL THEN RETURN; END IF;
 UPDATE public.trip_distributions SET network_completed_at=ts,completion_information_submitted_at=ts,payment_due_at=public.network_payment_due_at(ts),network_payment_state='due',updated_at=ts WHERE id=d.id;
 PERFORM public.network_audit(d.id,d.selected_offer_id,'network_completion',jsonb_build_object('completed_at',ts,'payment_due_at',public.network_payment_due_at(ts)));
 PERFORM public.network_notify(d.source_workspace_id,'Network trip completed — payment due',d.selected_offer_id,true);
 PERFORM public.network_notify(d.selected_workspace_id,'Network completion recorded',d.selected_offer_id,false);
END $function$;

CREATE OR REPLACE FUNCTION public.complete_schedule_leg(_leg uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE l public.trip_schedule_legs; ts text; remaining int; parent_done boolean := false;
BEGIN
  SELECT * INTO l FROM public.trip_schedule_legs WHERE id=_leg AND retired_at IS NULL FOR UPDATE;
  IF l.id IS NULL OR NOT public.network_workspace_access(coalesce(l.performing_workspace_id,l.workspace_id),true) THEN RAISE EXCEPTION 'Leg completion permission required'; END IF;
  IF l.status='completed' THEN RETURN jsonb_build_object('ok',true,'already',true,'completed_at',l.completed_at); END IF;
  SELECT status INTO ts FROM public.trips WHERE id=l.trip_id FOR UPDATE;
  IF l.status='canceled' OR ts IN ('canceled','cancelled','no_show') THEN RAISE EXCEPTION 'Canceled legs cannot be completed'; END IF;
  IF l.driver_id IS NULL THEN RAISE EXCEPTION 'Assign a driver before completing this leg'; END IF;
  UPDATE public.trip_schedule_legs SET status='completed',completed_at=now(),completed_by=auth.uid(),updated_at=now() WHERE id=l.id;
  INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(l.trip_id,'leg_completed','mfn',jsonb_build_object('actor_id',auth.uid(),'leg_id',l.id,'leg',l.leg_key,'driver_id',l.driver_id,'performing_workspace_id',coalesce(l.performing_workspace_id,l.workspace_id)));
  SELECT count(*) INTO remaining FROM public.trip_schedule_legs WHERE trip_id=l.trip_id AND retired_at IS NULL AND status NOT IN ('completed','canceled');
  IF remaining=0 THEN
    UPDATE public.trips SET status='completed', completed_at=coalesce(completed_at,now()), updated_at=now() WHERE id=l.trip_id AND status IS DISTINCT FROM 'completed';
    parent_done := FOUND;
    IF parent_done THEN INSERT INTO public.trip_dispatch_events(trip_id,event_type,vendor,payload) VALUES(l.trip_id,'booking_completed_all_legs','mfn',jsonb_build_object('actor_id',auth.uid())); END IF;
  END IF;
  RETURN jsonb_build_object('ok',true,'already',false,'remaining',remaining,'booking_completed',parent_done);
END $function$;