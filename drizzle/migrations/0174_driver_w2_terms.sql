CREATE OR REPLACE FUNCTION public.my_driver_w2_terms() RETURNS TABLE(driver_id uuid,pay_basis text,rate_cents integer,overtime_weekly_hours numeric,overtime_multiplier numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT d.id,coalesce(o.pay_basis,s.pay_basis,'hourly'),coalesce(o.rate_cents,s.rate_cents,0),coalesce(s.overtime_weekly_hours,40),coalesce(s.overtime_multiplier,1.5)
FROM public.drivers d JOIN public.driver_account_links l ON l.driver_id=d.id AND l.workspace_id=d.workspace_id AND l.status='connected' AND l.user_id=auth.uid()
LEFT JOIN public.provider_w2_pay_settings s ON s.workspace_id=d.workspace_id LEFT JOIN public.driver_pay_overrides o ON o.driver_id=d.id
WHERE d.user_id=auth.uid() AND coalesce(d.employment_type,'')<>'independent_contractor' AND (s.workspace_id IS NOT NULL OR o.driver_id IS NOT NULL) $$;
REVOKE EXECUTE ON FUNCTION public.my_driver_w2_terms() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_driver_w2_terms() TO authenticated;