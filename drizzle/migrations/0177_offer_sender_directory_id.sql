DO $m$ DECLARE f text; BEGIN
SELECT pg_get_functiondef('public.network_offer_safe_detail(uuid)'::regprocedure) INTO f;
IF position('sender_mfn_id' in f)=0 THEN
f:=replace(f,$o$'sender_business',(SELECT display_name FROM public.workspaces WHERE id=d.source_workspace_id),$o$,$n$'sender_business',(SELECT display_name FROM public.workspaces WHERE id=d.source_workspace_id),'sender_mfn_id',(SELECT mfn_id FROM public.workspaces WHERE id=d.source_workspace_id),$n$);
IF position('sender_mfn_id' in f)=0 THEN RAISE EXCEPTION 'offer detail shape changed'; END IF;
EXECUTE f; END IF; END $m$;