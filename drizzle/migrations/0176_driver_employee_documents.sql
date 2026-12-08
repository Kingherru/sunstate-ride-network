CREATE TABLE public.driver_employee_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
  workspace_id uuid,
  file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 200),
  storage_path text NOT NULL UNIQUE,
  content_type text,
  uploaded_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.driver_employee_documents TO authenticated;
GRANT ALL ON public.driver_employee_documents TO service_role;
ALTER TABLE public.driver_employee_documents ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.stamp_driver_employee_document() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  SELECT workspace_id INTO NEW.workspace_id FROM public.drivers WHERE id=NEW.driver_id;
  NEW.uploaded_by := auth.uid();
  IF split_part(NEW.storage_path,'/',1) <> NEW.driver_id::text THEN RAISE EXCEPTION 'Invalid document path'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_driver_employee_document BEFORE INSERT ON public.driver_employee_documents FOR EACH ROW EXECUTE FUNCTION public.stamp_driver_employee_document();
CREATE POLICY owner_manage_read ON public.driver_employee_documents FOR SELECT TO authenticated USING (public.business_record_access(workspace_id,'drivers',driver_id,'manage'));
CREATE POLICY owner_manage_insert ON public.driver_employee_documents FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.drivers d WHERE d.id=driver_id AND public.business_record_access(d.workspace_id,'drivers',d.id,'manage')));
CREATE POLICY owner_manage_delete ON public.driver_employee_documents FOR DELETE TO authenticated USING (public.business_record_access(workspace_id,'drivers',driver_id,'manage'));
CREATE OR REPLACE FUNCTION public.can_manage_driver_folder(_folder text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
  SELECT EXISTS (SELECT 1 FROM public.drivers d WHERE d.id::text=_folder AND public.business_record_access(d.workspace_id,'drivers',d.id,'manage'))
$$;
CREATE POLICY driver_emp_docs_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='driver-employee-docs' AND public.can_manage_driver_folder((storage.foldername(name))[1]));
CREATE POLICY driver_emp_docs_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='driver-employee-docs' AND public.can_manage_driver_folder((storage.foldername(name))[1]));
CREATE POLICY driver_emp_docs_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id='driver-employee-docs' AND public.can_manage_driver_folder((storage.foldername(name))[1]));