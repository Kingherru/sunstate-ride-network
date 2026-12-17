CREATE OR REPLACE FUNCTION public.network_list_settlements()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
 SELECT coalesce(jsonb_agg(x.j ORDER BY x.created_at DESC), '[]'::jsonb) FROM (
  SELECT s.created_at, jsonb_build_object(
    'id', s.id, 'mfn_id', s.mfn_id, 'source_mfn_id', s.source_mfn_id,
    'side', v.side,
    'sender_workspace_mfn_id', s.sender_workspace_mfn_id, 'receiver_workspace_mfn_id', s.receiver_workspace_mfn_id,
    'receiver_payout_cents', s.receiver_payout_cents, 'network_fee_cents', s.network_fee_cents, 'processing_fee_cents', s.processing_fee_cents,
    'processing_fee_rule', s.processing_fee_rule, 'sender_total_due_cents', s.sender_total_due_cents, 'currency', s.currency,
    'completed_at', s.completed_at, 'review_window_ends_at', s.review_window_ends_at, 'payment_deadline_at', s.payment_deadline_at,
    'payment_succeeded_at', s.payment_succeeded_at, 'verification_tier_snapshot', s.verification_tier_snapshot, 'hold_days', s.hold_days,
    'release_eligible_at', s.release_eligible_at, 'dispute_opened_at', s.dispute_opened_at, 'dispute_resolved_at', s.dispute_resolved_at,
    'transferred', s.transfer_status = 'created', 'paid_out', s.payout_status = 'paid', 'payout_status', s.payout_status, 'transfer_status', s.transfer_status,
    'completion_confirmed_at', s.completion_confirmed_at, 'refunded_at', s.refunded_at, 'stripe_environment', s.stripe_environment,
    'attempt_status', (SELECT a.status FROM public.network_payment_attempts a WHERE a.settlement_id=s.id ORDER BY a.created_at DESC LIMIT 1),
    'state', s.state, 'created_at', s.created_at,
    'events', (SELECT coalesce(jsonb_agg(jsonb_build_object('event_type', e.event_type, 'actor_mfn_id', e.actor_mfn_id, 'created_at', e.created_at) ORDER BY e.created_at), '[]'::jsonb) FROM public.network_settlement_events e WHERE e.settlement_id = s.id)
  ) || jsonb_build_object(
    -- Counterparty and direction come from this settlement's own sender/receiver, never from the browser.
    'counterparty_name', coalesce(cw.display_name, cw.legal_business_name),
    'counterparty_account_type', cw.account_type,
    'counterparty_organization_type', cw.organization_type,
    'counterparty_mfn_id', CASE v.side WHEN 'receiver' THEN s.sender_workspace_mfn_id WHEN 'sender' THEN s.receiver_workspace_mfn_id END,
    -- The accepted award (Marketplace award, else the accepted referral offer); NULL when a legacy record has neither.
    'accepted_amount_cents', coalesce(m.awarded_amount_cents, o.amount_cents),
    'posted_amount_cents', coalesce(m.amount_cents, d.amount_cents),
    'agreement_kind', CASE WHEN m.id IS NULL THEN 'referral' WHEN r.kind = 'counter' THEN 'counter' ELSE 'posted' END,
    'listing_code', m.listing_code,
    'awarded_legs', coalesce(to_jsonb(m.leg_numbers), (SELECT jsonb_agg(l.sequence + 1 ORDER BY l.sequence) FROM public.trip_schedule_legs l WHERE l.referral_distribution_id = s.distribution_id AND l.sequence IS NOT NULL)),
    'settlement_count', (SELECT count(*) FROM public.network_settlements z WHERE z.distribution_id = s.distribution_id)
  ) AS j
  FROM public.network_settlements s
  CROSS JOIN LATERAL (SELECT CASE WHEN public.network_workspace_access(s.receiver_workspace_id,false) THEN 'receiver' WHEN public.network_workspace_access(s.sender_workspace_id,false) THEN 'sender' ELSE 'admin' END AS side) v
  LEFT JOIN public.workspaces cw ON cw.id = CASE v.side WHEN 'receiver' THEN s.sender_workspace_id WHEN 'sender' THEN s.receiver_workspace_id END
  LEFT JOIN public.trip_distributions d ON d.id = s.distribution_id
  LEFT JOIN public.provider_trip_offers o ON o.id = s.offer_id
  LEFT JOIN public.marketplace_listings m ON m.awarded_distribution_id = s.distribution_id
  LEFT JOIN public.marketplace_responses r ON r.id = m.awarded_response_id
  WHERE public.network_workspace_access(s.receiver_workspace_id,false) OR public.network_workspace_access(s.sender_workspace_id,false)
     OR (public.admin_can('network','read') AND (public.admin_can_account(s.sender_workspace_id) OR public.admin_can_account(s.receiver_workspace_id)))
 ) x;
$function$;

-- Same completed-leg selection as my_driver_earnings, plus the assignment type; no patient or address fields.
CREATE FUNCTION public.my_driver_earnings_detail()
 RETURNS TABLE(id uuid, trip_id uuid, leg_key text, leg_date date, status text, completed_at timestamptz, payout_cents integer, provider_name text, driver_id uuid, assignment text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
SELECT s.id,s.trip_id,s.leg_key,s.leg_date,s.status,s.completed_at,s.payout_cents,coalesce(w.display_name,w.legal_business_name)::text,s.driver_id,
 CASE WHEN jsonb_typeof(to_jsonb(t.additional_stops))='array' AND jsonb_array_length(to_jsonb(t.additional_stops))>0 THEN 'Multi Trip' WHEN t.round_trip THEN 'Round Trip' WHEN t.id IS NULL THEN NULL ELSE 'One Way' END
FROM public.trip_schedule_legs s JOIN public.drivers d ON d.id=s.driver_id JOIN public.driver_account_links l ON l.driver_id=d.id AND l.workspace_id=d.workspace_id JOIN public.workspaces w ON w.id=l.workspace_id
LEFT JOIN public.trips t ON t.id=s.trip_id
WHERE l.status='connected' AND l.user_id=auth.uid() AND d.user_id=auth.uid() AND s.retired_at IS NULL AND s.status='completed' AND s.completed_at IS NOT NULL AND s.payout_cents IS NOT NULL;
$function$;

-- The signed-in driver's own recorded adjustments on connected provider links: date and amount only.
CREATE FUNCTION public.my_driver_adjustments()
 RETURNS TABLE(id uuid, driver_id uuid, applied_on date, amount_cents integer, provider_name text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
SELECT a.id,a.driver_id,a.applied_on,a.amount_cents,coalesce(w.display_name,w.legal_business_name)::text
FROM public.driver_earning_adjustments a JOIN public.drivers d ON d.id=a.driver_id JOIN public.driver_account_links l ON l.driver_id=d.id AND l.workspace_id=d.workspace_id JOIN public.workspaces w ON w.id=l.workspace_id
WHERE l.status='connected' AND l.user_id=auth.uid() AND d.user_id=auth.uid();
$function$;

REVOKE ALL ON FUNCTION public.my_driver_earnings_detail(), public.my_driver_adjustments() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_driver_earnings_detail(), public.my_driver_adjustments() TO authenticated;