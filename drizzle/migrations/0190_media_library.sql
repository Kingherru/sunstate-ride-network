-- Pass 9: general Media Library on the existing private provider-docs bucket. public.media_access(uuid,uuid) is already journaled (0184) and is reused unchanged.
CREATE TABLE public.provider_media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, driver_id uuid,
 file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 200), content_type text NOT NULL CHECK(content_type IN ('application/pdf','image/png','image/jpeg','image/webp')),
 category text NOT NULL CHECK(category IN ('General','Driver Identification','Fleet','Insurance','Business')),
 storage_path text NOT NULL UNIQUE, uploaded_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), expires_on date, expiry_version integer NOT NULL DEFAULT 1
);
CREATE INDEX provider_media_workspace_idx ON public.provider_media (workspace_id, created_at DESC);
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

-- One row per recipient and document. version_key names the dated version the row belongs to; a renewed, replaced or corrected document changes it, which clears the snooze.
CREATE TABLE public.media_expiry_notices(
 source text NOT NULL CHECK(source IN ('library','credential')), document_id uuid NOT NULL, user_id uuid NOT NULL, workspace_id uuid NOT NULL,
 version_key text NOT NULL, first_seen_at timestamptz NOT NULL DEFAULT now(), dismissed_until timestamptz,
 PRIMARY KEY(source,document_id,user_id)
);
CREATE INDEX media_expiry_notices_user_idx ON public.media_expiry_notices (user_id, workspace_id);
GRANT SELECT ON public.media_expiry_notices TO authenticated;
GRANT ALL ON public.media_expiry_notices TO service_role;
ALTER TABLE public.media_expiry_notices ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_expiry_notice ON public.media_expiry_notices FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));

-- Expired, dated, current files the caller may already open: library rows under media_access, and the caller's own credential documents. Undated files never appear.
CREATE FUNCTION public.media_expired_current(_ws uuid,_today date) RETURNS TABLE(source text,document_id uuid,version_key text,file_name text,category text,expires_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT 'library',d.id,d.expiry_version::text,d.file_name,d.category,d.expires_on FROM provider_media d
  WHERE d.workspace_id=_ws AND d.expires_on<_today AND media_access(d.workspace_id,d.driver_id)
 UNION ALL
 SELECT 'credential',c.id,c.expires_at::text||'|'||md5(c.doc_path),coalesce(c.document_name,c.label),'Business',c.expires_at FROM provider_credentials c
  WHERE c.provider_user_id=auth.uid() AND c.workspace_id=_ws AND c.doc_path IS NOT NULL AND c.expires_at<_today AND media_access(_ws,NULL)
$$;
CREATE FUNCTION public.media_expiry_alerts_internal(_ws uuid,_today date,_now timestamptz) RETURNS TABLE(source text,document_id uuid,file_name text,category text,expires_on date)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _uid uuid:=auth.uid();
BEGIN
 IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 DELETE FROM media_expiry_notices n WHERE n.user_id=_uid AND n.workspace_id=_ws
  AND NOT EXISTS(SELECT 1 FROM media_expired_current(_ws,_today) c WHERE c.source=n.source AND c.document_id=n.document_id AND c.version_key=n.version_key);
 INSERT INTO media_expiry_notices(source,document_id,user_id,workspace_id,version_key,first_seen_at)
  SELECT c.source,c.document_id,_uid,_ws,c.version_key,_now FROM media_expired_current(_ws,_today) c ON CONFLICT DO NOTHING;
 RETURN QUERY SELECT c.source,c.document_id,c.file_name,c.category,c.expires_on FROM media_expired_current(_ws,_today) c
  JOIN media_expiry_notices n ON n.source=c.source AND n.document_id=c.document_id AND n.user_id=_uid AND n.version_key=c.version_key
  WHERE n.dismissed_until IS NULL OR n.dismissed_until<=_now ORDER BY c.expires_on,c.file_name;
END $$;
CREATE FUNCTION public.media_expiry_dismiss_internal(_ws uuid,_source text,_document uuid,_today date,_now timestamptz) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _uid uuid:=auth.uid(); n integer;
BEGIN
 IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 UPDATE media_expiry_notices x SET dismissed_until=_now+interval '7 days' WHERE x.user_id=_uid AND x.workspace_id=_ws AND x.source=_source AND x.document_id=_document
  AND EXISTS(SELECT 1 FROM media_expired_current(_ws,_today) c WHERE c.source=x.source AND c.document_id=x.document_id AND c.version_key=x.version_key);
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n=1;
END $$;
CREATE FUNCTION public.media_expiry_alerts(_ws uuid) RETURNS TABLE(source text,document_id uuid,file_name text,category text,expires_on date)
LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT * FROM media_expiry_alerts_internal(_ws,current_date,now()) $$;
CREATE FUNCTION public.media_expiry_dismiss(_ws uuid,_source text,_document uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT media_expiry_dismiss_internal(_ws,_source,_document,current_date,now()) $$;
REVOKE ALL ON FUNCTION public.media_expired_current(uuid,date),public.media_expiry_alerts_internal(uuid,date,timestamptz),public.media_expiry_dismiss_internal(uuid,text,uuid,date,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.media_expired_current(uuid,date),public.media_expiry_alerts_internal(uuid,date,timestamptz),public.media_expiry_dismiss_internal(uuid,text,uuid,date,timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.media_expiry_alerts(uuid),public.media_expiry_dismiss(uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.media_expiry_alerts(uuid),public.media_expiry_dismiss(uuid,text,uuid) TO authenticated,service_role;

-- Additive storage rules for the new media/<workspace>/<file> paths only; existing provider-docs rules and bucket visibility are untouched.
CREATE POLICY media_storage_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='provider-docs' AND EXISTS(SELECT 1 FROM public.provider_media d WHERE d.storage_path=name AND public.media_access(d.workspace_id,d.driver_id)));
CREATE POLICY media_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='provider-docs' AND name ~ '^media/[a-f0-9-]{36}/[a-f0-9-]{36}$' AND public.media_access(split_part(name,'/',2)::uuid,NULL));
CREATE POLICY media_storage_cleanup ON storage.objects FOR DELETE TO authenticated USING(bucket_id='provider-docs' AND name ~ '^media/[a-f0-9-]{36}/[a-f0-9-]{36}$' AND public.media_access(split_part(name,'/',2)::uuid,NULL));
