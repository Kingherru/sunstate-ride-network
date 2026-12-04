CREATE OR REPLACE FUNCTION public.customer_sharing_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE n jsonb := to_jsonb(NEW); o jsonb := CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) END;
BEGIN
  IF current_setting('app.customer_sharing_confirmed',true) IS NOT DISTINCT FROM 'true' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME='provider_network_profiles' THEN
    IF (TG_OP='INSERT' AND n->'customer_communication_settings' IS NOT NULL AND n->'customer_communication_settings'<>'null'::jsonb)
       OR (TG_OP='UPDATE' AND n->'customer_communication_settings' IS DISTINCT FROM o->'customer_communication_settings') THEN
      RAISE EXCEPTION 'Explicit sharing confirmation required';
    END IF;
  ELSIF TG_TABLE_NAME='trips' AND TG_OP='UPDATE' THEN
    IF n->'customer_driver_withheld' IS DISTINCT FROM o->'customer_driver_withheld' OR n->'communication_timezone' IS DISTINCT FROM o->'communication_timezone' THEN
      RAISE EXCEPTION 'Authorized operations confirmation required';
    END IF;
  END IF;
  RETURN NEW;
END $$;