CREATE OR REPLACE FUNCTION public.contact_payer_scope_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$ DECLARE target_ws uuid; BEGIN
IF TG_TABLE_NAME='provider_contacts' THEN
  IF NEW.payer_id IS NULL THEN RETURN NEW; END IF;
  SELECT workspace_id INTO target_ws FROM public.payers WHERE id=NEW.payer_id AND active;
ELSIF TG_TABLE_NAME='payers' THEN
  IF NEW.linked_contact_id IS NULL THEN RETURN NEW; END IF;
  SELECT workspace_id INTO target_ws FROM public.provider_contacts WHERE id=NEW.linked_contact_id AND active;
ELSE RETURN NEW; END IF;
IF target_ws IS NULL OR target_ws IS DISTINCT FROM NEW.workspace_id THEN RAISE EXCEPTION 'Linked record not available'; END IF;
RETURN NEW; END $function$;