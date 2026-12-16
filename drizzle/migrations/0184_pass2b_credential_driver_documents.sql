-- Pass 2B: only what the Provider Credentials document row and the Fleet driver's-license row need.
-- No Media Library table, no bucket or storage-policy change, no backfill, no data edits.
CREATE OR REPLACE FUNCTION public.media_access(_ws uuid, _driver uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id JOIN user_profiles p ON p.user_id=m.user_id WHERE w.id=_ws AND w.account_type='provider' AND w.status='active' AND m.user_id=auth.uid() AND m.removed_at IS NULL AND NOT m.is_contractor AND p.status='active' AND p.deleted_at IS NULL AND (m.role IN ('owner','admin') OR (_driver IS NOT NULL AND EXISTS(SELECT 1 FROM drivers d WHERE d.id=_driver AND d.workspace_id=_ws AND business_record_access(_ws,'drivers',_driver,'manage')))))
$$;
REVOKE ALL ON FUNCTION public.media_access(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.media_access(uuid,uuid) TO authenticated, service_role;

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
DROP POLICY IF EXISTS owner_manage_update ON public.driver_employee_documents;
CREATE POLICY owner_manage_update ON public.driver_employee_documents FOR UPDATE TO authenticated USING(public.business_record_access(workspace_id,'drivers',driver_id,'manage')) WITH CHECK(public.business_record_access(workspace_id,'drivers',driver_id,'manage'));

ALTER TABLE public.provider_credentials ADD COLUMN IF NOT EXISTS document_name text;
COMMENT ON COLUMN public.provider_credentials.document_name IS 'Original private filename shown beside the credential document; NULL for documents saved before this column existed.';
COMMENT ON COLUMN public.driver_employee_documents.updated_at IS 'Set only when an authorized manager replaces the file on the same record.';