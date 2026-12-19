-- Pass 10. (1) The signed-in driver's own licence summary and currently assigned active Fleet vehicles, read from the provider's Fleet records.
-- Masked: only the last four licence characters leave the database; no file path, file name or other driver's data is returned.
CREATE FUNCTION public.my_driver_fleet() RETURNS TABLE(driver_id uuid, provider_name text, license_on_file boolean, license_last4 text, license_expiry date, license_file_at timestamptz, vehicles jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT d.id, coalesce(w.display_name,w.legal_business_name)::text,
  nullif(btrim(d.license_number),'') IS NOT NULL,
  CASE WHEN length(btrim(coalesce(d.license_number,'')))>=4 THEN right(btrim(d.license_number),4) END,
  d.license_expiry,
  (SELECT max(coalesce(e.updated_at,e.created_at)) FROM driver_employee_documents e WHERE e.driver_id=d.id),
  coalesce((SELECT jsonb_agg(jsonb_build_object('id',v.id,'unit',v.name,'make',v.make,'model',v.model,'year',v.model_year,'plate',v.plate,'type',v.vehicle_type,'primary',v.id IS NOT DISTINCT FROM d.primary_vehicle_id) ORDER BY (v.id IS NOT DISTINCT FROM d.primary_vehicle_id) DESC, v.name)
   FROM vehicles v WHERE v.workspace_id=d.workspace_id AND v.status='active' AND v.assigned_driver_id=d.id),'[]'::jsonb)
 FROM driver_account_links l JOIN drivers d ON d.id=l.driver_id AND d.user_id=auth.uid() JOIN workspaces w ON w.id=l.workspace_id
 WHERE l.status='connected' AND l.user_id=auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_driver_fleet() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_fleet() TO authenticated,service_role;

-- (2) General Media Library files can be replaced in place by the people who can already manage them: the record keeps its identity, workspace, driver link and access;
-- the file reference, name and type move together in one update and the dated version advances, which clears any earlier expiry snooze.
CREATE OR REPLACE FUNCTION public.guard_provider_media() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW.workspace_id,NEW.driver_id,NEW.uploaded_by,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.workspace_id,OLD.driver_id,OLD.uploaded_by,OLD.created_at) THEN RAISE EXCEPTION 'Media identity is immutable'; END IF;
  IF (NEW.file_name,NEW.content_type) IS DISTINCT FROM (OLD.file_name,OLD.content_type) AND NEW.storage_path=OLD.storage_path THEN RAISE EXCEPTION 'Media identity is immutable'; END IF;
  NEW.expiry_version:=OLD.expiry_version+CASE WHEN NEW.expires_on IS DISTINCT FROM OLD.expires_on OR NEW.storage_path<>OLD.storage_path THEN 1 ELSE 0 END;
  IF NEW.storage_path<>OLD.storage_path AND NEW.storage_path !~ ('^media/'||NEW.workspace_id::text||'/[a-f0-9-]{36}$') THEN RAISE EXCEPTION 'Invalid private media source'; END IF;
 ELSE
  NEW.uploaded_by:=auth.uid();NEW.expiry_version:=1;NEW.created_at:=now();
  IF NEW.storage_path <> 'media/'||NEW.workspace_id::text||'/'||NEW.id::text THEN RAISE EXCEPTION 'Invalid private media source'; END IF;
 END IF;
 IF NEW.driver_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM drivers WHERE id=NEW.driver_id AND workspace_id=NEW.workspace_id) THEN RAISE EXCEPTION 'Invalid private media source'; END IF;
 RETURN NEW;
END $$;
