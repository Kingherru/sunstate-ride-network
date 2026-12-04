DROP INDEX IF EXISTS public.trip_distribution_active_trip;
CREATE UNIQUE INDEX trip_distribution_active_whole_trip ON public.trip_distributions(trip_id) WHERE leg_ids IS NULL AND status <> ALL (ARRAY['closed','canceled','unavailable']);

CREATE OR REPLACE FUNCTION public.guard_referral_leg_scope() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE eff uuid[]; f public.trip_schedule_legs; total int;
BEGIN
  IF NEW.trip_id IS NULL THEN RETURN NEW; END IF;
  PERFORM 1 FROM public.trips WHERE id=NEW.trip_id FOR UPDATE;
  NEW.leg_ids := coalesce(NEW.leg_ids, nullif(current_setting('app.referral_legs',true),'')::uuid[]);
  PERFORM public.reconcile_trip_legs(NEW.trip_id);
  SELECT count(*) INTO total FROM public.trip_schedule_legs WHERE trip_id=NEW.trip_id AND retired_at IS NULL;
  IF NEW.leg_ids IS NOT NULL THEN
    SELECT array_agg(DISTINCT x ORDER BY x) INTO NEW.leg_ids FROM unnest(NEW.leg_ids) x;
    IF EXISTS(SELECT 1 FROM unnest(NEW.leg_ids) x LEFT JOIN public.trip_schedule_legs l ON l.id=x WHERE l.id IS NULL OR l.trip_id<>NEW.trip_id OR l.retired_at IS NOT NULL OR l.status<>'scheduled') THEN RAISE EXCEPTION 'Choose active legs of this booking'; END IF;
    IF array_length(NEW.leg_ids,1)=total THEN NEW.leg_ids := NULL; END IF;
  END IF;
  eff := coalesce(NEW.leg_ids,(SELECT array_agg(id) FROM public.trip_schedule_legs WHERE trip_id=NEW.trip_id AND retired_at IS NULL));
  IF EXISTS(SELECT 1 FROM public.trip_schedule_legs WHERE id=ANY(eff) AND referral_distribution_id IS NOT NULL)
     OR EXISTS(SELECT 1 FROM public.trip_distributions o WHERE o.trip_id=NEW.trip_id AND o.status <> ALL (ARRAY['closed','canceled','unavailable']) AND (o.leg_ids IS NULL OR NEW.leg_ids IS NULL OR o.leg_ids && NEW.leg_ids)) THEN
    RAISE EXCEPTION 'One of these legs is already offered or referred';
  END IF;
  IF NEW.leg_ids IS NOT NULL THEN
    SELECT * INTO f FROM public.trip_schedule_legs WHERE id=ANY(NEW.leg_ids) ORDER BY sequence LIMIT 1;
    NEW.pickup_area := coalesce(nullif(f.from_city,''),NEW.pickup_area); NEW.destination_area := coalesce(nullif(f.to_city,''),NEW.destination_area);
    NEW.pickup_date := f.leg_date; NEW.pickup_time := coalesce(f.start_time,NEW.pickup_time);
    IF array_length(NEW.leg_ids,1)=1 THEN NEW.trip_type := 'one_way'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_referral_leg_scope() FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trip_referral_legs(_trip uuid) RETURNS TABLE(id uuid, leg_key text, seq integer, from_city text, to_city text, leg_date date, start_time time, status text, held boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.trips; ws uuid;
BEGIN
  SELECT * INTO t FROM public.trips WHERE trips.id=_trip;
  ws := public.schedule_trip_workspace(t);
  IF t.id IS NULL OR ws IS NULL OR NOT public.network_workspace_access(ws,true) THEN RAISE EXCEPTION 'Trip sharing permission required'; END IF;
  PERFORM public.reconcile_trip_legs(_trip);
  RETURN QUERY SELECT l.id,l.leg_key,l.sequence,l.from_city,l.to_city,l.leg_date,l.start_time,l.status,
    (l.referral_distribution_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.trip_distributions o WHERE o.trip_id=_trip AND o.status <> ALL (ARRAY['closed','canceled','unavailable']) AND (o.leg_ids IS NULL OR l.id=ANY(o.leg_ids))))
  FROM public.trip_schedule_legs l WHERE l.trip_id=_trip AND l.retired_at IS NULL ORDER BY l.sequence;
END $$;