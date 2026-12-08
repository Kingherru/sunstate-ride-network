-- Keeps contact.payer_id and payer.linked_contact_id agreeing for every writer (People, Edit Contact, Edit Payer). Runs as the caller, so row-level rules still decide; any refused side rolls back the whole save.
CREATE OR REPLACE FUNCTION public.sync_contact_payer_link() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'provider_contacts' THEN
    IF NEW.payer_id IS NOT DISTINCT FROM OLD.payer_id THEN RETURN NEW; END IF;
    IF OLD.payer_id IS NOT NULL THEN UPDATE public.payers SET linked_contact_id=NULL WHERE id=OLD.payer_id AND linked_contact_id=NEW.id; END IF;
    IF NEW.payer_id IS NOT NULL THEN
      UPDATE public.payers SET linked_contact_id=NEW.id WHERE id=NEW.payer_id AND linked_contact_id IS DISTINCT FROM NEW.id;
    END IF;
  ELSE
    IF NEW.linked_contact_id IS NOT DISTINCT FROM OLD.linked_contact_id THEN RETURN NEW; END IF;
    IF OLD.linked_contact_id IS NOT NULL THEN UPDATE public.provider_contacts SET payer_id=NULL WHERE id=OLD.linked_contact_id AND payer_id=NEW.id; END IF;
    IF NEW.linked_contact_id IS NOT NULL THEN
      UPDATE public.provider_contacts SET payer_id=NEW.id WHERE id=NEW.linked_contact_id AND payer_id IS DISTINCT FROM NEW.id;
      IF NOT FOUND AND NOT EXISTS(SELECT 1 FROM public.provider_contacts WHERE id=NEW.linked_contact_id AND payer_id=NEW.id) THEN RAISE EXCEPTION 'Link not saved. Check your access to this record.'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sync_contact_payer_link ON public.provider_contacts;
CREATE TRIGGER sync_contact_payer_link AFTER UPDATE OF payer_id ON public.provider_contacts FOR EACH ROW EXECUTE FUNCTION public.sync_contact_payer_link();
DROP TRIGGER IF EXISTS sync_contact_payer_link ON public.payers;
CREATE TRIGGER sync_contact_payer_link AFTER UPDATE OF linked_contact_id ON public.payers FOR EACH ROW EXECUTE FUNCTION public.sync_contact_payer_link();

-- One atomic People move/unlink: link the destination, then clear the source; all or nothing.
CREATE OR REPLACE FUNCTION public.set_payer_link(_payer uuid, _from_kind text, _from_id uuid, _to_kind text, _to_id uuid) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE n int;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.payers WHERE id=_payer AND active) THEN RAISE EXCEPTION 'Payer not available.'; END IF;
  IF _from_kind IS NOT DISTINCT FROM _to_kind AND _from_id IS NOT DISTINCT FROM _to_id THEN RETURN; END IF;
  IF _to_kind='patient' THEN
    UPDATE public.saved_patients SET default_payer_id=_payer WHERE id=_to_id AND active; GET DIAGNOSTICS n=ROW_COUNT;
    IF n=0 THEN RAISE EXCEPTION 'Link not saved. Check your access to this record.'; END IF;
  ELSIF _to_kind='contact' THEN
    UPDATE public.provider_contacts SET payer_id=_payer WHERE id=_to_id AND active; GET DIAGNOSTICS n=ROW_COUNT;
    IF n=0 THEN RAISE EXCEPTION 'Link not saved. Check your access to this record.'; END IF;
    UPDATE public.payers SET linked_contact_id=_to_id WHERE id=_payer AND linked_contact_id IS DISTINCT FROM _to_id;
  END IF;
  IF _from_kind='patient' THEN
    UPDATE public.saved_patients SET default_payer_id=NULL WHERE id=_from_id AND default_payer_id=_payer;
  ELSIF _from_kind='contact' THEN
    UPDATE public.provider_contacts SET payer_id=NULL WHERE id=_from_id AND payer_id=_payer;
    UPDATE public.payers SET linked_contact_id=NULL WHERE id=_payer AND linked_contact_id=_from_id;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_payer_link(uuid,text,uuid,text,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_payer_link(uuid,text,uuid,text,uuid) TO authenticated;