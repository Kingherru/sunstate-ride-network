-- STAGED ONLY: apply after 20261212_connections_pass20_v1.sql.
-- Driver-owned private conversations; no business-inbox impersonation or delivery.
CREATE TABLE public.driver_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz,
  UNIQUE(workspace_id,driver_id)
);
CREATE TABLE public.driver_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.driver_conversations(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  sender_kind text NOT NULL CHECK(sender_kind IN ('provider','driver')),
  sent_by_user_id uuid NOT NULL,
  body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(conversation_id,client_id)
);
CREATE TABLE public.driver_conversation_reads (
  conversation_id uuid NOT NULL REFERENCES public.driver_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(conversation_id,user_id)
);
GRANT ALL ON public.driver_conversations,public.driver_messages,public.driver_conversation_reads TO service_role;
ALTER TABLE public.driver_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_conversation_reads ENABLE ROW LEVEL SECURITY;
CREATE INDEX driver_messages_conversation_created ON public.driver_messages(conversation_id,created_at);
CREATE INDEX driver_links_workspace_user_status ON public.driver_account_links(workspace_id,user_id,status);

CREATE FUNCTION public.driver_relationship_active(_ws uuid,_driver uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.driver_account_links l JOIN public.drivers d ON d.id=l.driver_id
    JOIN public.workspaces w ON w.id=l.workspace_id
    WHERE l.workspace_id=_ws AND l.driver_id=_driver AND l.status='connected' AND l.user_id IS NOT NULL
      AND d.status='active' AND w.status='active' AND NOT w.is_test_account
      AND (d.employment_type='employee_w2' OR (d.employment_type='independent_contractor' AND EXISTS(
        SELECT 1 FROM public.account_business_connections c
        JOIN public.workspace_members cm ON cm.user_id=l.user_id AND cm.removed_at IS NULL AND NOT cm.is_contractor AND cm.role IN ('owner','admin')
        JOIN public.workspaces cw ON cw.id=cm.workspace_id AND cw.status='active' AND cw.account_type='provider' AND cw.provider_subtype='independent_contractor'
        WHERE c.active AND c.relationship_kind='contractor'
          AND ((c.workspace_a=l.workspace_id AND c.workspace_b=cm.workspace_id) OR (c.workspace_b=l.workspace_id AND c.workspace_a=cm.workspace_id))
      )))
  )
$$;
CREATE FUNCTION public.driver_conversation_side(_conversation uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT CASE
    WHEN EXISTS(SELECT 1 FROM public.driver_conversations c JOIN public.driver_account_links l ON l.driver_id=c.driver_id AND l.workspace_id=c.workspace_id WHERE c.id=_conversation AND l.user_id=auth.uid()) THEN 'driver'
    WHEN EXISTS(SELECT 1 FROM public.driver_conversations c WHERE c.id=_conversation AND public.can_access_workspace_messages(c.workspace_id)) THEN 'provider'
    ELSE NULL END
$$;
REVOKE ALL ON FUNCTION public.driver_relationship_active(uuid,uuid),public.driver_conversation_side(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.driver_relationship_active(uuid,uuid),public.driver_conversation_side(uuid) TO authenticated;

CREATE FUNCTION public.driver_messaging_inbox(_ws uuid DEFAULT NULL) RETURNS TABLE(
  conversation_id uuid,workspace_id uuid,driver_id uuid,other_name text,category text,can_send boolean,
  last_message text,last_message_at timestamptz,unread_count integer
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF _ws IS NOT NULL AND NOT public.can_access_workspace_messages(_ws) THEN RAISE EXCEPTION 'Workspace messaging permission required';END IF;
  IF _ws IS NULL AND NOT EXISTS(SELECT 1 FROM public.driver_account_links WHERE user_id=auth.uid()) THEN RAISE EXCEPTION 'Verified driver identity required';END IF;
  RETURN QUERY
  WITH recipients AS (
    SELECT c.id conversation_id,l.workspace_id,d.id driver_id,
      CASE WHEN _ws IS NOT NULL THEN btrim(d.first_name||' '||coalesce(d.last_name,'')) ELSE coalesce(w.display_name,w.legal_business_name) END other_name,
      CASE WHEN _ws IS NULL AND d.employment_type='employee_w2' THEN 'providers' WHEN d.employment_type='employee_w2' THEN 'employees_w2' ELSE 'contractors' END category,
      true can_send
    FROM public.driver_account_links l JOIN public.drivers d ON d.id=l.driver_id JOIN public.workspaces w ON w.id=l.workspace_id
    LEFT JOIN public.driver_conversations c ON c.workspace_id=l.workspace_id AND c.driver_id=d.id
    WHERE ((_ws IS NOT NULL AND l.workspace_id=_ws) OR (_ws IS NULL AND l.user_id=auth.uid())) AND public.driver_relationship_active(l.workspace_id,d.id)
  ), history AS (
    SELECT c.id conversation_id,c.workspace_id,c.driver_id,
      CASE WHEN _ws IS NOT NULL THEN btrim(d.first_name||' '||coalesce(d.last_name,'')) ELSE coalesce(w.display_name,w.legal_business_name) END other_name,
      CASE WHEN _ws IS NULL AND d.employment_type='employee_w2' THEN 'providers' WHEN d.employment_type='employee_w2' THEN 'employees_w2' ELSE 'contractors' END category,
      false can_send
    FROM public.driver_conversations c JOIN public.drivers d ON d.id=c.driver_id JOIN public.workspaces w ON w.id=c.workspace_id
    WHERE ((_ws IS NOT NULL AND c.workspace_id=_ws) OR (_ws IS NULL AND public.driver_conversation_side(c.id)='driver'))
      AND public.driver_conversation_side(c.id) IS NOT NULL AND NOT public.driver_relationship_active(c.workspace_id,c.driver_id)
  ), rows AS (SELECT * FROM recipients UNION ALL SELECT * FROM history)
  SELECT r.conversation_id,r.workspace_id,r.driver_id,r.other_name,r.category,r.can_send,m.body last_message,c.last_message_at,
    (SELECT count(*)::integer FROM public.driver_messages u WHERE u.conversation_id=r.conversation_id AND u.sender_kind<>CASE WHEN _ws IS NOT NULL THEN 'provider' ELSE 'driver' END
      AND u.created_at>coalesce((SELECT rd.last_read_at FROM public.driver_conversation_reads rd WHERE rd.conversation_id=r.conversation_id AND rd.user_id=auth.uid()),'-infinity'::timestamptz)) unread_count
  FROM rows r LEFT JOIN public.driver_conversations c ON c.id=r.conversation_id LEFT JOIN LATERAL(SELECT dm.body FROM public.driver_messages dm WHERE dm.conversation_id=r.conversation_id ORDER BY dm.created_at DESC LIMIT 1)m ON true
  ORDER BY c.last_message_at DESC NULLS LAST,r.other_name;
END $$;

CREATE FUNCTION public.open_driver_conversation(_ws uuid,_driver uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid;own boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required';END IF;
  SELECT id INTO c FROM public.driver_conversations WHERE workspace_id=_ws AND driver_id=_driver;
  IF c IS NOT NULL THEN IF public.driver_conversation_side(c) IS NULL THEN RAISE EXCEPTION 'Conversation unavailable';END IF;RETURN c;END IF;
  SELECT EXISTS(SELECT 1 FROM public.driver_account_links l WHERE l.workspace_id=_ws AND l.driver_id=_driver AND l.user_id=auth.uid() AND l.status='connected') INTO own;
  IF NOT public.driver_relationship_active(_ws,_driver) OR NOT (own OR public.can_access_workspace_messages(_ws)) THEN RAISE EXCEPTION 'An active authorized driver connection is required';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_ws::text||_driver::text,20));
  INSERT INTO public.driver_conversations(workspace_id,driver_id) VALUES(_ws,_driver) ON CONFLICT(workspace_id,driver_id) DO UPDATE SET driver_id=EXCLUDED.driver_id RETURNING id INTO c;
  RETURN c;
END $$;

CREATE FUNCTION public.driver_conversation_messages(_conversation uuid) RETURNS TABLE(id uuid,sender_kind text,sender_name text,body text,created_at timestamptz) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF public.driver_conversation_side(_conversation) IS NULL THEN RAISE EXCEPTION 'Conversation unavailable';END IF;
  RETURN QUERY SELECT m.id,m.sender_kind,coalesce(nullif(p.display_name,''),'Participant'),m.body,m.created_at FROM public.driver_messages m LEFT JOIN public.user_profiles p ON p.user_id=m.sent_by_user_id WHERE m.conversation_id=_conversation ORDER BY m.created_at,m.id LIMIT 500;
END $$;

CREATE FUNCTION public.send_driver_message(_conversation uuid,_body text,_client_id uuid,_sender_side text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.driver_conversations;side text;message_id uuid;
BEGIN
  SELECT * INTO c FROM public.driver_conversations WHERE id=_conversation;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Conversation unavailable';END IF;
  side:=public.driver_conversation_side(c.id);
  IF _sender_side='provider' AND public.can_access_workspace_messages(c.workspace_id) THEN side:='provider';
  ELSIF _sender_side='driver' AND side<>'driver' THEN side:=NULL;END IF;
  IF side IS NULL THEN RAISE EXCEPTION 'Conversation unavailable';END IF;
  IF NOT public.driver_relationship_active(c.workspace_id,c.driver_id) THEN RAISE EXCEPTION 'This connection has ended. History remains read-only.';END IF;
  IF char_length(btrim(coalesce(_body,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Message must contain 1 to 2000 characters';END IF;
  INSERT INTO public.driver_messages(conversation_id,client_id,sender_kind,sent_by_user_id,body) VALUES(c.id,_client_id,side,auth.uid(),btrim(_body)) ON CONFLICT(conversation_id,client_id) DO NOTHING RETURNING driver_messages.id INTO message_id;
  IF message_id IS NULL THEN SELECT dm.id INTO message_id FROM public.driver_messages dm WHERE dm.conversation_id=c.id AND dm.client_id=_client_id;RETURN message_id;END IF;
  UPDATE public.driver_conversations SET last_message_at=now() WHERE id=c.id;
  INSERT INTO public.driver_conversation_reads(conversation_id,user_id,last_read_at) VALUES(c.id,auth.uid(),now()) ON CONFLICT(conversation_id,user_id) DO UPDATE SET last_read_at=EXCLUDED.last_read_at;
  RETURN message_id;
END $$;

CREATE FUNCTION public.mark_driver_conversation_read(_conversation uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF public.driver_conversation_side(_conversation) IS NULL THEN RAISE EXCEPTION 'Conversation unavailable';END IF;
  INSERT INTO public.driver_conversation_reads(conversation_id,user_id,last_read_at) VALUES(_conversation,auth.uid(),now()) ON CONFLICT(conversation_id,user_id) DO UPDATE SET last_read_at=GREATEST(driver_conversation_reads.last_read_at,EXCLUDED.last_read_at);
END $$;
REVOKE ALL ON FUNCTION public.driver_messaging_inbox(uuid),public.open_driver_conversation(uuid,uuid),public.driver_conversation_messages(uuid),public.send_driver_message(uuid,text,uuid,text),public.mark_driver_conversation_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.driver_messaging_inbox(uuid),public.open_driver_conversation(uuid,uuid),public.driver_conversation_messages(uuid),public.send_driver_message(uuid,text,uuid,text),public.mark_driver_conversation_read(uuid) TO authenticated;

CREATE FUNCTION public.notify_driver_connection(_link uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE l public.driver_account_links;d public.drivers;r record;title text:='New connection accepted';
BEGIN
  SELECT * INTO l FROM public.driver_account_links WHERE id=_link;SELECT * INTO d FROM public.drivers WHERE id=l.driver_id;
  IF l.user_id IS NULL OR NOT public.driver_relationship_active(l.workspace_id,l.driver_id) THEN RETURN;END IF;
  INSERT INTO public.notifications(user_id,type,title,body,link,communication)
  SELECT m.user_id,'driver_connection',title,btrim(d.first_name||' '||coalesce(d.last_name,'')),'/portal/messaging?driver='||d.id::text||'&provider='||l.workspace_id::text,
    jsonb_build_object('dedupeKey','driver-connection:'||l.id::text||':'||m.user_id::text,'state','prepared','channel','in_app','workspaceId',l.workspace_id,'driverId',d.id,'otherWorkspaceId',l.workspace_id,'deliveryEnabled',false)
  FROM public.workspace_members m JOIN public.user_profiles p ON p.user_id=m.user_id WHERE m.workspace_id=l.workspace_id AND m.role IN ('owner','admin') AND m.removed_at IS NULL AND NOT m.is_contractor AND p.status='active' AND NOT p.is_test_account AND p.deleted_at IS NULL ON CONFLICT DO NOTHING;
  INSERT INTO public.notifications(user_id,type,title,body,link,communication) VALUES(l.user_id,'driver_connection',title,(SELECT display_name FROM public.workspaces WHERE id=l.workspace_id),'/driver?tab=messaging&driver='||d.id::text||'&provider='||l.workspace_id::text,
    jsonb_build_object('dedupeKey','driver-connection:'||l.id::text||':'||l.user_id::text,'state','prepared','channel','in_app','workspaceId',l.workspace_id,'driverId',d.id,'otherWorkspaceId',l.workspace_id,'deliveryEnabled',false)) ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.driver_connection_notices() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NEW.status='connected' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN PERFORM public.notify_driver_connection(NEW.id);END IF;RETURN NEW;END $$;
CREATE TRIGGER driver_connection_notices AFTER INSERT OR UPDATE OF status ON public.driver_account_links FOR EACH ROW EXECUTE FUNCTION public.driver_connection_notices();

CREATE OR REPLACE FUNCTION public.accepted_connection_notices() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ws uuid;other_ws uuid;recipient uuid;other_name text;other_type text;link_row record;BEGIN
IF NOT NEW.active OR (TG_OP='UPDATE' AND OLD.active) THEN RETURN NEW;END IF;
IF NEW.relationship_kind='contractor' THEN
  FOR link_row IN SELECT link.* FROM public.driver_account_links link WHERE link.status='connected' AND (link.workspace_id=NEW.workspace_a OR link.workspace_id=NEW.workspace_b) LOOP PERFORM public.notify_driver_connection(link_row.id);END LOOP;
  RETURN NEW;
END IF;
FOREACH ws IN ARRAY ARRAY[NEW.workspace_a,NEW.workspace_b] LOOP
other_ws:=CASE WHEN ws=NEW.workspace_a THEN NEW.workspace_b ELSE NEW.workspace_a END;
SELECT display_name,account_type INTO other_name,other_type FROM public.workspaces WHERE id=other_ws;
FOR recipient IN SELECT m.user_id FROM public.workspace_members m JOIN public.workspaces w ON w.id=m.workspace_id JOIN public.user_profiles p ON p.user_id=m.user_id WHERE m.workspace_id=ws AND m.role IN ('owner','admin') AND NOT m.is_contractor AND m.removed_at IS NULL AND w.status='active' AND NOT w.is_test_account AND p.status='active' AND NOT p.is_test_account LOOP
INSERT INTO public.notifications(user_id,type,title,body,link,communication) VALUES(recipient,'accepted_connection','New connection accepted',coalesce(other_name,'Connected account'),'/portal/messaging?to='||other_ws::text,jsonb_build_object('dedupeKey','accepted-connection:'||NEW.id||':'||recipient,'state','prepared','channel','in_app','workspaceId',ws,'connectionId',NEW.id,'otherWorkspaceId',other_ws,'accountType',other_type,'relationshipType',NEW.relationship_kind,'acceptedAt',NEW.created_at,'emailTemplate','connection-accepted','emailState','not_configured','deliveryEnabled',false)) ON CONFLICT DO NOTHING;
END LOOP;END LOOP;RETURN NEW;END $$;
