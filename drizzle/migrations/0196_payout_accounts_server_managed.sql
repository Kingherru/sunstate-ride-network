-- Provider payout accounts become server-managed only. Additive and non-destructive: no rows are changed or deleted.

-- 1. Remove arbitrary client writes and the broad admin read.
DROP POLICY IF EXISTS "Owner creates their payout account" ON public.provider_payout_accounts;
DROP POLICY IF EXISTS "Owner or admin can view payout account" ON public.provider_payout_accounts;
REVOKE ALL ON public.provider_payout_accounts FROM PUBLIC, anon, authenticated;
-- Owners read status only; the Stripe account id and capability detail never reach a browser.
GRANT SELECT (user_id, workspace_id, environment, status, payouts_enabled, charges_enabled, details_submitted, identity_ready, requirements_due, disabled_reason_code, created_at, updated_at)
  ON public.provider_payout_accounts TO authenticated;
GRANT ALL ON public.provider_payout_accounts TO service_role;

-- 2. One binding per business and environment; environment is always explicit when present.
ALTER TABLE public.provider_payout_accounts
  ADD CONSTRAINT provider_payout_accounts_environment_check CHECK (environment IS NULL OR environment IN ('sandbox','live'));
CREATE UNIQUE INDEX provider_payout_accounts_workspace_environment_key
  ON public.provider_payout_accounts (workspace_id, environment) WHERE workspace_id IS NOT NULL;

-- 3. A binding is valid only for the active owner of an active provider business. Missing scope fails closed.
CREATE FUNCTION public.payout_binding_valid(_user uuid, _workspace uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user IS NOT NULL AND _workspace IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.workspace_members m
    JOIN public.workspaces w ON w.id = m.workspace_id
    JOIN public.user_profiles p ON p.user_id = m.user_id
    WHERE m.workspace_id = _workspace AND m.user_id = _user AND m.role = 'owner' AND NOT m.is_contractor AND m.removed_at IS NULL
      AND w.account_type = 'provider' AND w.status = 'active' AND p.status = 'active' AND p.deleted_at IS NULL)
$$;
REVOKE ALL ON FUNCTION public.payout_binding_valid(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.payout_binding_valid(uuid, uuid) TO service_role;

-- The signed-in caller's own binding only; no other user's ownership can be probed.
CREATE FUNCTION public.my_payout_binding_valid(_workspace uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND public.payout_binding_valid(auth.uid(), _workspace)
$$;
REVOKE ALL ON FUNCTION public.my_payout_binding_valid(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_payout_binding_valid(uuid) TO authenticated, service_role;

CREATE POLICY "Active owner reads own payout status" ON public.provider_payout_accounts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND environment IN ('sandbox','live') AND public.my_payout_binding_valid(workspace_id));

-- 4. Sanitized support status for admins with Payouts permission, limited to their account scope. No Stripe ids, no requirements.
CREATE FUNCTION public.admin_payout_account_status()
RETURNS TABLE(workspace_id uuid, environment text, status text, charges_enabled boolean, payouts_enabled boolean, details_submitted boolean, identity_ready boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.workspace_id, a.environment, a.status::text, a.charges_enabled, a.payouts_enabled, a.details_submitted, a.identity_ready
  FROM public.provider_payout_accounts a
  WHERE auth.uid() IS NOT NULL AND public.admin_can('payouts','read')
    AND a.workspace_id IS NOT NULL AND a.environment IN ('sandbox','live') AND public.admin_can_account(a.workspace_id)
$$;
REVOKE ALL ON FUNCTION public.admin_payout_account_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_payout_account_status() TO authenticated, service_role;

-- 5. Server-only binding. Repeating the same attempt returns the existing binding; any conflict is refused and nothing is overwritten.
CREATE FUNCTION public.bind_provider_payout_account(_user uuid, _workspace uuid, _environment text, _account text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.provider_payout_accounts;
BEGIN
  IF _environment IS NULL OR _environment NOT IN ('sandbox','live') OR coalesce(btrim(_account),'') = '' THEN RAISE EXCEPTION 'Payout binding scope is invalid'; END IF;
  IF NOT public.payout_binding_valid(_user, _workspace) THEN RAISE EXCEPTION 'An active provider business owner is required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('payout-binding:' || _workspace::text || ':' || _environment, 0));
  SELECT * INTO r FROM public.provider_payout_accounts WHERE user_id = _user FOR UPDATE;
  IF r.user_id IS NOT NULL THEN
    IF r.stripe_account_id IS NOT NULL THEN
      IF r.workspace_id IS DISTINCT FROM _workspace OR r.environment IS DISTINCT FROM _environment OR r.stripe_account_id <> _account THEN
        RAISE EXCEPTION 'Payout account does not match this business and environment';
      END IF;
      RETURN 'existing';
    END IF;
    IF (r.workspace_id IS NOT NULL AND r.workspace_id <> _workspace) OR (r.environment IS NOT NULL AND r.environment <> _environment) THEN
      RAISE EXCEPTION 'Payout account does not match this business and environment';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM public.provider_payout_accounts a WHERE a.user_id <> _user AND ((a.workspace_id = _workspace AND a.environment = _environment) OR a.stripe_account_id = _account)) THEN
    RAISE EXCEPTION 'This business or account already has a payout binding';
  END IF;
  IF r.user_id IS NOT NULL THEN
    UPDATE public.provider_payout_accounts SET workspace_id = _workspace, environment = _environment, stripe_account_id = _account, status = 'pending', updated_at = now() WHERE user_id = _user;
    RETURN 'bound';
  END IF;
  INSERT INTO public.provider_payout_accounts(user_id, workspace_id, environment, stripe_account_id, status) VALUES (_user, _workspace, _environment, _account, 'pending');
  RETURN 'created';
END $$;
REVOKE ALL ON FUNCTION public.bind_provider_payout_account(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bind_provider_payout_account(uuid, uuid, text, text) TO service_role;

-- 6. Server-only payout destination: exactly one ready binding of a still-valid owner in the named environment, otherwise nothing.
CREATE FUNCTION public.payout_destination(_user uuid, _environment text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.stripe_account_id FROM public.provider_payout_accounts a
  WHERE _user IS NOT NULL AND a.user_id = _user AND _environment IN ('sandbox','live') AND a.environment = _environment
    AND a.stripe_account_id IS NOT NULL AND a.payouts_enabled AND a.status = 'active'
    AND public.payout_binding_valid(a.user_id, a.workspace_id)
    AND (SELECT count(*) FROM public.provider_payout_accounts b WHERE b.workspace_id = a.workspace_id AND b.environment = a.environment) = 1
$$;
REVOKE ALL ON FUNCTION public.payout_destination(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.payout_destination(uuid, text) TO service_role;

-- 7. Cash-out requests stay closed until separately approved (launch flag missing = off). Nothing is debited while closed.
CREATE OR REPLACE FUNCTION public.fin_request_cashout(_amount_cents bigint) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE b record; uid uuid := auth.uid(); new_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF NOT coalesce((SELECT f.enabled FROM public.platform_launch_flags f WHERE f.key = 'provider_cash_out'), false) THEN
    RAISE EXCEPTION 'Cash-out is not available yet';
  END IF;
  IF _amount_cents < 100 THEN RAISE EXCEPTION 'Minimum cash-out is $1.00'; END IF;
  SELECT * INTO b FROM public.provider_balances WHERE provider_user_id=uid FOR UPDATE;
  IF b IS NULL OR b.available_cents < _amount_cents THEN
    RAISE EXCEPTION 'Insufficient available balance';
  END IF;
  INSERT INTO public.provider_cashouts(provider_user_id,amount_cents) VALUES (uid, _amount_cents) RETURNING id INTO new_id;
  UPDATE public.provider_balances SET
    available_cents = available_cents - _amount_cents, updated_at=now()
  WHERE provider_user_id = uid;
  INSERT INTO public.provider_balance_entries(provider_user_id,cashout_id,kind,amount_cents,state,note)
  VALUES (uid, new_id, 'cashout', -_amount_cents, 'paid_out', 'Cash-out requested');
  RETURN new_id;
END $function$;

-- 8. Connected-account payout events update only settlements whose transfer went to that same account in the same environment.
CREATE OR REPLACE FUNCTION public.network_record_payout(_account text, _payout text, _status text, _payout_created timestamp with time zone) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE ws uuid; env text; n integer;
BEGIN
  SELECT count(*) INTO n FROM public.provider_payout_accounts WHERE stripe_account_id=_account;
  IF n <> 1 THEN RETURN; END IF;
  SELECT workspace_id, environment INTO ws, env FROM public.provider_payout_accounts WHERE stripe_account_id=_account;
  IF ws IS NULL OR env IS NULL THEN RETURN; END IF;
  IF _status='paid' THEN
    WITH u AS (UPDATE public.network_settlements s SET payout_ref=_payout, payout_status='paid', paid_out_at=now()
      WHERE s.receiver_workspace_id=ws AND s.stripe_environment=env AND s.transfer_status='created' AND s.payout_ref IS NULL AND s.transfer_created_at <= _payout_created
        AND EXISTS (SELECT 1 FROM public.network_transfers tr WHERE tr.settlement_id=s.id AND tr.destination_ref=_account AND tr.stripe_environment=env) RETURNING s.id)
    INSERT INTO public.network_settlement_events(settlement_id, event_type) SELECT id, 'payout_paid' FROM u;
  ELSIF _status='failed' THEN
    WITH u AS (UPDATE public.network_settlements s SET payout_status='failed'
      WHERE s.receiver_workspace_id=ws AND s.stripe_environment=env AND s.transfer_status='created' AND s.payout_ref IS NULL AND coalesce(s.payout_status,'') <> 'failed'
        AND EXISTS (SELECT 1 FROM public.network_transfers tr WHERE tr.settlement_id=s.id AND tr.destination_ref=_account AND tr.stripe_environment=env) RETURNING s.id)
    INSERT INTO public.network_settlement_events(settlement_id, event_type) SELECT id, 'payout_failed' FROM u;
  END IF;
END $function$;

-- 9. Test settlement transfers route only to a binding whose owner is still valid.
DO $patch$
DECLARE f text; n text;
BEGIN
  SELECT pg_get_functiondef('public.network_claim_transfer(uuid,text,uuid)'::regprocedure) INTO f;
  n := replace(f, 'AND stripe_account_id IS NOT NULL ORDER BY updated_at DESC LIMIT 1;', 'AND stripe_account_id IS NOT NULL AND public.payout_binding_valid(user_id, workspace_id) ORDER BY updated_at DESC LIMIT 1;');
  IF n = f THEN RAISE EXCEPTION 'network_claim_transfer binding patch did not apply'; END IF;
  EXECUTE n;
END $patch$;