-- NOTE (Pass 9): superseded. The Media Library was journaled as drizzle/migrations/0190_media_library.sql (access check from 0184 reused; alerts kept in their own table, no notification rows, no scheduled-runner change). Do not apply this file.
-- Version 1, UNAPPLIED: reuses private provider-docs; no bucket, config, backfill or delivery changes.
BEGIN;
CREATE FUNCTION public.media_access(_ws uuid, _driver uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id JOIN user_profiles p ON p.user_id=m.user_id WHERE w.id=_ws AND w.account_type='provider' AND w.status='active' AND m.user_id=auth.uid() AND m.removed_at IS NULL AND NOT m.is_contractor AND p.status='active' AND p.deleted_at IS NULL AND (m.role IN ('owner','admin') OR (_driver IS NOT NULL AND EXISTS(SELECT 1 FROM drivers d WHERE d.id=_driver AND d.workspace_id=_ws AND business_record_access(_ws,'drivers',_driver,'manage')))))
$$;
REVOKE ALL ON FUNCTION public.media_access(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.media_access(uuid,uuid) TO authenticated,service_role;
CREATE TABLE public.provider_media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, driver_id uuid,
 file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 200), content_type text NOT NULL CHECK(content_type IN ('application/pdf','image/png','image/jpeg','image/webp')),
 category text NOT NULL CHECK(category IN ('General','Driver Identification','Fleet','Insurance','Business')),
 storage_path text NOT NULL UNIQUE, uploaded_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), expires_on date, expiry_version integer NOT NULL DEFAULT 1
);
GRANT SELECT,INSERT,UPDATE ON public.provider_media TO authenticated;
GRANT ALL ON public.provider_media TO service_role;
ALTER TABLE public.provider_media ENABLE ROW LEVEL SECURITY;
CREATE POLICY media_read ON public.provider_media FOR SELECT TO authenticated USING(public.media_access(workspace_id,driver_id));
CREATE POLICY media_insert ON public.provider_media FOR INSERT TO authenticated WITH CHECK(public.media_access(workspace_id,driver_id));
CREATE POLICY media_update ON public.provider_media FOR UPDATE TO authenticated USING(public.media_access(workspace_id,driver_id)) WITH CHECK(public.media_access(workspace_id,driver_id));
CREATE FUNCTION public.guard_provider_media() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (NEW.id,NEW.workspace_id,NEW.driver_id,NEW.storage_path,NEW.uploaded_by,NEW.created_at,NEW.file_name,NEW.content_type) IS DISTINCT FROM (OLD.id,OLD.workspace_id,OLD.driver_id,OLD.storage_path,OLD.uploaded_by,OLD.created_at,OLD.file_name,OLD.content_type) THEN RAISE EXCEPTION 'Media identity is immutable'; END IF;
  NEW.expiry_version:=OLD.expiry_version+CASE WHEN NEW.expires_on IS DISTINCT FROM OLD.expires_on THEN 1 ELSE 0 END;
 ELSE
  NEW.uploaded_by:=auth.uid();NEW.expiry_version:=1;NEW.created_at:=now();
 END IF;
 IF NEW.storage_path <> 'media/'||NEW.workspace_id::text||'/'||NEW.id::text OR (NEW.driver_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM drivers WHERE id=NEW.driver_id AND workspace_id=NEW.workspace_id)) THEN RAISE EXCEPTION 'Invalid private media source'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_provider_media BEFORE INSERT OR UPDATE ON public.provider_media FOR EACH ROW EXECUTE FUNCTION public.guard_provider_media();
CREATE TABLE public.media_expiry_notices(document_id uuid NOT NULL REFERENCES public.provider_media(id), expiry_version integer NOT NULL, user_id uuid NOT NULL, PRIMARY KEY(document_id,expiry_version,user_id));
GRANT SELECT ON public.media_expiry_notices TO authenticated;
GRANT ALL ON public.media_expiry_notices TO service_role;
ALTER TABLE public.media_expiry_notices ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_expiry_notice ON public.media_expiry_notices FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE FUNCTION public.media_expiry_sweep_internal(_ws uuid DEFAULT NULL,_today date DEFAULT current_date) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer;
BEGIN
 WITH eligible AS (
 SELECT d.id,d.expiry_version,m.user_id FROM provider_media d JOIN workspaces w ON w.id=d.workspace_id JOIN workspace_members m ON m.workspace_id=d.workspace_id JOIN user_profiles p ON p.user_id=m.user_id
 WHERE (_ws IS NULL OR d.workspace_id=_ws) AND d.expires_on<_today AND w.account_type='provider' AND w.status='active' AND m.removed_at IS NULL AND NOT m.is_contractor AND p.status='active' AND p.deleted_at IS NULL AND (m.role IN ('owner','admin') OR (d.driver_id IS NOT NULL AND business_record_access(d.workspace_id,'drivers',d.driver_id,'manage') AND m.user_id=auth.uid()))
 ), fresh AS (INSERT INTO media_expiry_notices SELECT * FROM eligible ON CONFLICT DO NOTHING RETURNING *)
 INSERT INTO notifications(user_id,type,title,body,link,event_key) SELECT user_id,'document_expiry','Document expired','Review the expired document in your private Media Library.','/portal/media','media-expiry:'||document_id||':'||expiry_version||':'||user_id FROM fresh ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.media_expiry_sweep_internal(uuid,date) FROM PUBLIC,authenticated,anon;
GRANT EXECUTE ON FUNCTION public.media_expiry_sweep_internal(uuid,date) TO service_role;
CREATE FUNCTION public.media_expiry_sweep(_ws uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NOT media_access(_ws,NULL) THEN RAISE EXCEPTION 'Media unavailable';END IF;RETURN media_expiry_sweep_internal(_ws,current_date);END $$;
REVOKE ALL ON FUNCTION public.media_expiry_sweep(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.media_expiry_sweep(uuid) TO authenticated,service_role;
CREATE FUNCTION public.media_expiry_after_save() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM media_expiry_sweep_internal(NEW.workspace_id,current_date);RETURN NEW;END $$;
CREATE TRIGGER media_expiry_after_save AFTER INSERT OR UPDATE ON public.provider_media FOR EACH ROW EXECUTE FUNCTION public.media_expiry_after_save();
CREATE POLICY media_storage_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='provider-docs' AND EXISTS(SELECT 1 FROM public.provider_media d WHERE d.storage_path=name AND public.media_access(d.workspace_id,d.driver_id)));
CREATE POLICY media_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='provider-docs' AND name ~ '^media/[a-f0-9-]{36}/[a-f0-9-]{36}$' AND public.media_access(split_part(name,'/',2)::uuid,NULL));
CREATE POLICY media_storage_cleanup ON storage.objects FOR DELETE TO authenticated USING(bucket_id='provider-docs' AND name ~ '^media/[a-f0-9-]{36}/[a-f0-9-]{36}$' AND public.media_access(split_part(name,'/',2)::uuid,NULL));
-- Extend the existing scheduled lifecycle entry point, not a new timer or external delivery.
DO $$ DECLARE definition text; BEGIN
 IF to_regprocedure('public.provider_verification_scheduled_run()') IS NOT NULL THEN
  definition:=pg_get_functiondef('public.provider_verification_scheduled_run()'::regprocedure);
  IF position('PERFORM public.provider_verification_lifecycle();' IN definition)=0 THEN RAISE EXCEPTION 'Existing lifecycle runner changed; review before applying'; END IF;
  EXECUTE replace(definition,'PERFORM public.provider_verification_lifecycle();','PERFORM public.provider_verification_lifecycle(); PERFORM public.media_expiry_sweep_internal(NULL,current_date);');
 END IF;
END $$;
COMMIT;
