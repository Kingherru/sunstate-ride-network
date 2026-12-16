-- NOTE (Pass 2B): everything in this file is already applied as drizzle/migrations/0184_pass2b_credential_driver_documents.sql; do not re-apply that part.
-- Version 1, UNAPPLIED: compact source-file replacement/deletion for Media Library references.
-- Apply after 20261212_media_library_v1.sql. No hosted data, bucket, configuration or delivery changes.
BEGIN;
ALTER TABLE public.driver_employee_documents ADD COLUMN IF NOT EXISTS updated_at timestamptz;
GRANT UPDATE ON public.driver_employee_documents TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_driver_employee_document_update() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF (NEW.id,NEW.driver_id,NEW.workspace_id,NEW.uploaded_by,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.driver_id,OLD.workspace_id,OLD.uploaded_by,OLD.created_at) THEN RAISE EXCEPTION 'Document identity is immutable'; END IF;
 IF split_part(NEW.storage_path,'/',1)<>NEW.driver_id::text OR length(NEW.file_name) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid document path or filename'; END IF;
 NEW.updated_at:=now();RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_driver_employee_document_update ON public.driver_employee_documents;
CREATE TRIGGER guard_driver_employee_document_update BEFORE UPDATE ON public.driver_employee_documents FOR EACH ROW EXECUTE FUNCTION public.guard_driver_employee_document_update();
CREATE POLICY owner_manage_update ON public.driver_employee_documents FOR UPDATE TO authenticated USING(public.business_record_access(workspace_id,'drivers',driver_id,'manage')) WITH CHECK(public.business_record_access(workspace_id,'drivers',driver_id,'manage'));
ALTER TABLE public.provider_credentials ADD COLUMN IF NOT EXISTS document_name text;
COMMENT ON COLUMN public.provider_credentials.document_name IS 'Original private filename shown by the authorized source field and Media Library; credential identity and shared references are unchanged on replacement.';
COMMENT ON COLUMN public.driver_employee_documents.updated_at IS 'Set only when an authorized manager replaces the file on the same source record.';
COMMIT;
