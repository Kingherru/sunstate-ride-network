ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS leg_miles numeric[], ADD COLUMN IF NOT EXISTS leg_miles_key text, ADD COLUMN IF NOT EXISTS leg_miles_at timestamptz;
CREATE OR REPLACE FUNCTION public.trips_clear_stale_leg_miles() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF (NEW.pickup_address,NEW.pickup_city,NEW.pickup_state,NEW.pickup_zip,NEW.dropoff_address,NEW.dropoff_city,NEW.dropoff_state,NEW.dropoff_zip,NEW.additional_stops,NEW.round_trip)
   IS DISTINCT FROM (OLD.pickup_address,OLD.pickup_city,OLD.pickup_state,OLD.pickup_zip,OLD.dropoff_address,OLD.dropoff_city,OLD.dropoff_state,OLD.dropoff_zip,OLD.additional_stops,OLD.round_trip)
   AND NEW.leg_miles_key IS NOT DISTINCT FROM OLD.leg_miles_key THEN
  NEW.leg_miles:=NULL; NEW.leg_miles_key:=NULL; NEW.leg_miles_at:=NULL;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trips_clear_stale_leg_miles ON public.trips;
CREATE TRIGGER trips_clear_stale_leg_miles BEFORE UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.trips_clear_stale_leg_miles();
DO $patch$ DECLARE f text; n text; BEGIN
 SELECT pg_get_functiondef('public.network_referral_legs(uuid,boolean)'::regprocedure) INTO f;
 n:=replace(f,'''estimatedMiles'',CASE','''estimatedMiles'',CASE WHEN t.leg_miles IS NOT NULL AND t.leg_miles[l.sequence+1] IS NOT NULL THEN t.leg_miles[l.sequence+1]');
 IF n=f THEN RAISE EXCEPTION 'network_referral_legs mileage patch did not apply'; END IF;
 EXECUTE n;
END $patch$;