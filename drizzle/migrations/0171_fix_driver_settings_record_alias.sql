DO $$ DECLARE definition text; BEGIN
SELECT pg_get_functiondef('public.save_my_driver_settings(text,text,text,text,jsonb,jsonb)'::regprocedure) INTO definition;
definition:=replace(definition,'d public.drivers;','owned_driver public.drivers;');
definition:=replace(definition,'SELECT * INTO d FROM public.drivers WHERE id=','SELECT * INTO owned_driver FROM public.drivers WHERE id=');
definition:=replace(definition,'IF d.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.driver_account_links l WHERE l.driver_id=d.id AND l.workspace_id=d.workspace_id','IF owned_driver.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.driver_account_links l WHERE l.driver_id=owned_driver.id AND l.workspace_id=owned_driver.workspace_id');
definition:=replace(definition,'WHERE id=d.id;','WHERE id=owned_driver.id;');
EXECUTE definition;
END $$;