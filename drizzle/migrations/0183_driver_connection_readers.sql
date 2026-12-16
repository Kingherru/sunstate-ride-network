-- Pass 2A: the two read-only driver connection readers from the reviewed staged connections v1 file, unchanged.
-- The staged membership-evidence change, tier visibility and administrator connection actions are NOT included.
-- Driver-specific connection identity. W-2 uses the verified active employer link.
-- W-9 additionally requires an accepted active contractor relationship per provider.
CREATE OR REPLACE FUNCTION public.my_driver_connections()
RETURNS TABLE(
  driver_id uuid, provider_workspace_id uuid, provider_name text,
  employment_type text, link_id uuid, status text, basis text,
  contractor_workspace_id uuid
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT d.id,w.id,coalesce(w.display_name,w.legal_business_name)::text,
    d.employment_type,l.id,
    CASE WHEN d.employment_type='independent_contractor' AND cw.workspace_id IS NULL
      THEN 'connection_required' ELSE 'active' END,
    CASE WHEN d.employment_type='independent_contractor'
      THEN 'W-9 accepted provider connection required'
      ELSE 'W-2 verified employer link' END,
    cw.workspace_id
  FROM public.driver_account_links l
  JOIN public.drivers d ON d.id=l.driver_id AND d.user_id=auth.uid()
  JOIN public.workspaces w ON w.id=l.workspace_id AND w.status='active' AND NOT w.is_test_account
  LEFT JOIN LATERAL (
    SELECT cm.workspace_id FROM public.workspace_members cm
    JOIN public.workspaces c ON c.id=cm.workspace_id
      AND c.account_type='provider' AND c.provider_subtype='independent_contractor'
      AND c.status='active' AND NOT c.is_test_account
    WHERE cm.user_id=auth.uid() AND cm.role IN ('owner','admin') AND cm.removed_at IS NULL
      AND EXISTS(
        SELECT 1 FROM public.account_business_connections bc
        WHERE bc.active AND bc.relationship_kind='contractor'
          AND least(bc.workspace_a,bc.workspace_b)=least(w.id,cm.workspace_id)
          AND greatest(bc.workspace_a,bc.workspace_b)=greatest(w.id,cm.workspace_id)
      )
    ORDER BY cm.created_at LIMIT 1
  ) cw ON d.employment_type='independent_contractor'
  WHERE l.status='connected' AND l.user_id=auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_driver_connections() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_connections() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_driver_connection_invitations()
RETURNS TABLE(id uuid,provider_workspace_id uuid,provider_name text,driver_name text,invited_at timestamptz,employment_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT l.id,w.id,coalesce(w.display_name,w.legal_business_name)::text,
    (d.first_name||' '||coalesce(d.last_name,''))::text,l.invited_at,d.employment_type
  FROM public.driver_account_links l
  JOIN public.drivers d ON d.id=l.driver_id
  JOIN public.workspaces w ON w.id=l.workspace_id AND w.status='active' AND NOT w.is_test_account
  WHERE l.status='pending' AND auth.uid() IS NOT NULL AND public.driver_verified_identity_matches(d)
    AND (d.user_id IS NULL OR d.user_id=auth.uid())
    AND NOT EXISTS(SELECT 1 FROM public.driver_account_links c WHERE c.workspace_id=l.workspace_id AND c.user_id=auth.uid() AND c.status='connected')
$$;
REVOKE ALL ON FUNCTION public.my_driver_connection_invitations() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_driver_connection_invitations() TO authenticated;
COMMENT ON FUNCTION public.my_driver_connections() IS 'Verified driver-owned links only. W-2 employer links are automatic; W-9 requires a separate active accepted contractor connection per provider.';
