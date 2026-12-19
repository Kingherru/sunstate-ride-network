-- NOTE (Pass 10): applied unchanged as drizzle/migrations/0192_vehicle_media_slots.sql. Do not apply this file again.
-- Apply after 20261212_compact_upload_rows_v1.sql. No hosted data, bucket, configuration or delivery changes.
BEGIN;
CREATE FUNCTION public.vehicle_media_access(_ws uuid,_vehicle uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(
  SELECT 1 FROM workspaces w
  JOIN workspace_members m ON m.workspace_id=w.id
  JOIN user_profiles p ON p.user_id=m.user_id
  JOIN vehicles v ON v.id=_vehicle AND v.workspace_id=w.id
  WHERE w.id=_ws AND w.account_type='provider' AND w.status='active'
   AND m.user_id=auth.uid() AND m.removed_at IS NULL AND NOT m.is_contractor
   AND p.status='active' AND p.deleted_at IS NULL
   AND (m.role IN ('owner','admin') OR public.business_record_access(_ws,'vehicles',_vehicle,'manage'))
 )
$$;
REVOKE ALL ON FUNCTION public.vehicle_media_access(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vehicle_media_access(uuid,uuid) TO authenticated,service_role;
CREATE TABLE public.vehicle_media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,
 vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
 slot text NOT NULL CHECK(slot IN ('insurance','photo1','photo2','photo3')),
 file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 200),
 content_type text NOT NULL CHECK(content_type IN ('application/pdf','image/png','image/jpeg','image/webp')),
 storage_path text NOT NULL UNIQUE,
 uploaded_by uuid NOT NULL DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz,
 UNIQUE(vehicle_id,slot)
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.vehicle_media TO authenticated;
GRANT ALL ON public.vehicle_media TO service_role;
ALTER TABLE public.vehicle_media ENABLE ROW LEVEL SECURITY;
CREATE POLICY vehicle_media_read ON public.vehicle_media FOR SELECT TO authenticated USING(public.vehicle_media_access(workspace_id,vehicle_id));
CREATE POLICY vehicle_media_insert ON public.vehicle_media FOR INSERT TO authenticated WITH CHECK(public.vehicle_media_access(workspace_id,vehicle_id));
CREATE POLICY vehicle_media_update ON public.vehicle_media FOR UPDATE TO authenticated USING(public.vehicle_media_access(workspace_id,vehicle_id)) WITH CHECK(public.vehicle_media_access(workspace_id,vehicle_id));
CREATE POLICY vehicle_media_delete ON public.vehicle_media FOR DELETE TO authenticated USING(public.vehicle_media_access(workspace_id,vehicle_id));
CREATE FUNCTION public.guard_vehicle_media() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW.workspace_id,NEW.vehicle_id,NEW.slot,NEW.uploaded_by,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.workspace_id,OLD.vehicle_id,OLD.slot,OLD.uploaded_by,OLD.created_at) THEN RAISE EXCEPTION 'Vehicle media identity is immutable'; END IF;
  NEW.updated_at:=now();
 ELSE
  NEW.uploaded_by:=auth.uid();NEW.created_at:=now();NEW.updated_at:=NULL;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM vehicles WHERE id=NEW.vehicle_id AND workspace_id=NEW.workspace_id) THEN RAISE EXCEPTION 'Invalid vehicle media source'; END IF;
 IF NEW.storage_path NOT LIKE 'media/'||NEW.workspace_id::text||'/vehicles/'||NEW.vehicle_id::text||'/'||NEW.slot||'/'||NEW.id::text||'/%' THEN RAISE EXCEPTION 'Invalid vehicle media path'; END IF;
 IF NEW.slot='insurance' THEN
  IF NEW.content_type NOT IN ('application/pdf','image/png','image/jpeg','image/webp') THEN RAISE EXCEPTION 'Invalid insurance file type'; END IF;
 ELSIF NEW.content_type NOT IN ('image/png','image/jpeg','image/webp') THEN RAISE EXCEPTION 'Vehicle photos must be images'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_vehicle_media BEFORE INSERT OR UPDATE ON public.vehicle_media FOR EACH ROW EXECUTE FUNCTION public.guard_vehicle_media();
CREATE POLICY vehicle_media_storage_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='provider-docs' AND EXISTS(SELECT 1 FROM public.vehicle_media d WHERE d.storage_path=name AND public.vehicle_media_access(d.workspace_id,d.vehicle_id)));
CREATE POLICY vehicle_media_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='provider-docs' AND name ~ '^media/[a-f0-9-]{36}/vehicles/[a-f0-9-]{36}/(insurance|photo[123])/[a-f0-9-]{36}/[a-f0-9-]{36}$' AND public.vehicle_media_access(split_part(name,'/',2)::uuid,split_part(name,'/',4)::uuid));
CREATE POLICY vehicle_media_storage_cleanup ON storage.objects FOR DELETE TO authenticated USING(bucket_id='provider-docs' AND name ~ '^media/[a-f0-9-]{36}/vehicles/[a-f0-9-]{36}/(insurance|photo[123])/[a-f0-9-]{36}/[a-f0-9-]{36}$' AND public.vehicle_media_access(split_part(name,'/',2)::uuid,split_part(name,'/',4)::uuid));
COMMENT ON TABLE public.vehicle_media IS 'Private vehicle-specific source rows referenced by Media Library; one independent optional row per vehicle and slot, without copied files or mandatory expiry.';
COMMIT;
