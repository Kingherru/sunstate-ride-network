import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { type StripeEnv, createStripeClient, getStripeErrorMessage } from "@/lib/stripe.server";
import { BASE_MEMBERSHIP_PRICE, LEGACY_MEMBERSHIP_PRICE, NETWORK_ADDON_PRICE } from "@/lib/membership-pricing";

import { assertCheckoutConsent, type CheckoutConsent } from "@/lib/payment-policy";

type CheckoutResult = { clientSecret: string } | { error: string };
type PortalResult = { url: string } | { error: string };

async function resolveOrCreateCustomer(
  stripe: ReturnType<typeof createStripeClient>,
  opts: { email?: string; userId?: string },
): Promise<string> {
  if (opts.userId && !/^[a-zA-Z0-9_-]+$/.test(opts.userId)) throw new Error("Invalid userId");
  if (opts.userId) {
    const found = await stripe.customers.search({
      query: `metadata['userId']:'${opts.userId}'`,
      limit: 1,
    });
    if (found.data.length) return found.data[0].id;
  }
  if (opts.email) {
    const existing = await stripe.customers.list({ email: opts.email, limit: 1 });
    if (existing.data.length) {
      const c = existing.data[0];
      if (opts.userId && c.metadata?.userId !== opts.userId) {
        await stripe.customers.update(c.id, { metadata: { ...c.metadata, userId: opts.userId } });
      }
      return c.id;
    }
  }
  const created = await stripe.customers.create({
    ...(opts.email && { email: opts.email }),
    ...(opts.userId && { metadata: { userId: opts.userId } }),
  });
  return created.id;
}

export const createCheckoutSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: {
    priceId: string;
    policyConsent?: CheckoutConsent;
    customerEmail?: string;
    userId?: string;
    returnUrl: string;
    environment: StripeEnv;
    metadata?: Record<string, string>;
    includeNetworkAddon?: boolean;
  }) => {
    if (!/^[a-zA-Z0-9_-]+$/.test(data.priceId)) throw new Error("Invalid priceId");
    return data;
  })
  .handler(async ({ data, context }): Promise<CheckoutResult> => {
    try {
      assertCheckoutConsent(data.policyConsent);
      const { requireCheckoutPreparationEnabled, requireApprovedPurchaseTerms } = await import('@/lib/checkout-policy.server');
      await requireCheckoutPreparationEnabled();
      await requireApprovedPurchaseTerms();
      if (data.environment !== 'sandbox' && data.environment !== 'live') return { error: 'Choose a valid payment environment.' };
      if (data.userId && data.userId !== context.userId) return { error: 'Checkout must belong to the signed-in account.' };
      const stripe = createStripeClient(data.environment);
      // Only current, known products: published Training Shop courses or Provider Membership.
      const isMembership = data.priceId === BASE_MEMBERSHIP_PRICE;
      if (!isMembership) {
        const { data: course } = await context.supabase.from('courses').select('id').eq('price_id', data.priceId).eq('is_published', true).maybeSingle();
        if (!course) return { error: 'This payment link is no longer available.' };
      }
      const prices = await stripe.prices.list({ lookup_keys: [data.priceId], active: true });
      if (!prices.data.length) throw new Error("Price not found");
      const stripePrice = prices.data[0];
      const isRecurring = stripePrice.type === "recurring";
      let membershipWorkspace: string | undefined;
      let grantTrial = false;
      let addonPriceId: string | undefined;
      if (isMembership) {
        const { data: memberships } = await context.supabase.from('workspace_members').select('workspace_id,workspaces!inner(account_type,status,is_test_account)').eq('user_id', context.userId).eq('role', 'owner').eq('is_contractor', false).is('removed_at', null);
        const owners = (memberships ?? []).filter(m => m.workspaces.account_type === 'provider' && m.workspaces.status === 'active' && !m.workspaces.is_test_account);
        if (owners.length !== 1) return { error: 'One active provider business is required for membership checkout.' };
        membershipWorkspace = owners[0]?.workspace_id;
        // No duplicate subscriptions; the 30-day trial is granted once per business.
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const [{ data: current }, { data: trial }] = await Promise.all([
          supabaseAdmin.from('subscriptions').select('id').eq('workspace_id', membershipWorkspace ?? '').in('status', ['active', 'trialing', 'past_due', 'incomplete']).limit(1),
          supabaseAdmin.from('provider_membership_trials').select('workspace_id').eq('workspace_id', membershipWorkspace ?? '').maybeSingle(),
        ]);
        if (current?.length) return { error: 'This business already has a membership. Manage it from Settings → Membership.' };
        grantTrial = !trial;
        if (data.includeNetworkAddon) {
          const addon = await stripe.prices.list({ lookup_keys: [NETWORK_ADDON_PRICE], active: true });
          if (!addon.data[0]) return { error: 'The Referral Network add-on is not available yet.' };
          addonPriceId = addon.data[0].id;
        }
      }

      const customerId = (data.customerEmail || data.userId)
        ? await resolveOrCreateCustomer(stripe, { email: data.customerEmail, userId: data.userId })
        : undefined;

      const metadata: Record<string, string> = { ...(data.metadata ?? {}) };
      metadata.userId = context.userId;
      delete metadata.workspaceId;
      if (membershipWorkspace) metadata.workspaceId = membershipWorkspace;

      let productDescription: string | undefined;
      if (!isRecurring) {
        const pid = typeof stripePrice.product === "string" ? stripePrice.product : stripePrice.product.id;
        try {
          const product = await stripe.products.retrieve(pid);
          productDescription = product.name;
        } catch { /* ignore */ }
      }

      const session = await stripe.checkout.sessions.create({
        line_items: [{ price: stripePrice.id, quantity: 1 }, ...(addonPriceId ? [{ price: addonPriceId, quantity: 1 }] : [])],
        mode: isRecurring ? "subscription" : "payment",
        ui_mode: "embedded_page",
        return_url: data.returnUrl,
        ...(customerId && { customer: customerId }),
        ...(Object.keys(metadata).length && { metadata }),
        ...(isRecurring && { subscription_data: { metadata: { userId: context.userId, ...(membershipWorkspace && { workspaceId: membershipWorkspace }) }, ...(membershipWorkspace && grantTrial && { trial_period_days: 30 }) } }),
        ...(!isRecurring && productDescription && { payment_intent_data: { description: productDescription } }),
        managed_payments: { enabled: true },
      } as any);

      return { clientSecret: session.client_secret ?? "" };
    } catch (error) {
      return { error: getStripeErrorMessage(error) };
    }
  });

export const createPortalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { returnUrl?: string; environment: StripeEnv }) => data)
  .handler(async ({ data, context }): Promise<PortalResult> => {
    const { supabase, userId } = context;
    const { data: sub, error: subError } = await supabase
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", userId)
      .eq("environment", data.environment)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (subError || !sub?.stripe_customer_id) throw new Error("No subscription found");
    try {
      const stripe = createStripeClient(data.environment);
      const portal = await stripe.billingPortal.sessions.create({
        customer: sub.stripe_customer_id as string,
        ...(data.returnUrl && { return_url: data.returnUrl }),
      });
      return { url: portal.url };
    } catch (error) {
      return { error: getStripeErrorMessage(error) };
    }
  });

type CancelResult = { ok: true; effective_at: string | null } | { error: string };

const CANCEL_REASON_LABELS: Record<string, string> = {
  cost: "Too expensive",
  not_enough_trips: "Not receiving enough trips",
  no_longer_needed: "No longer need the service",
  technical_issues: "Technical issues",
  switching_services: "Switching to another service",
  other: "Other",
};

export const cancelMyMembership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: {
    environment: StripeEnv;
    workspaceId: string;
    confirmed: true;
    reason_code: keyof typeof CANCEL_REASON_LABELS | string;
    comment?: string;
  }) => {
    if (!/^[a-f0-9-]{36}$/i.test(data.workspaceId) || data.confirmed !== true || !["sandbox", "live"].includes(data.environment)) throw new Error("Confirmed provider subscription required");
    if (!Object.hasOwn(CANCEL_REASON_LABELS, data.reason_code)) throw new Error("Choose a cancellation reason");
    if (data.comment && data.comment.length > 1000) throw new Error("Comment is too long");
    return data;
  })
  .handler(async ({ data, context }): Promise<CancelResult> => {
    const { supabase, userId } = context;
    const { requireProviderOwner } = await import("@/lib/provider-financial-access.server");
    try { await requireProviderOwner(context, data.workspaceId); } catch (e) { return { error: getStripeErrorMessage(e) }; }
    const { data: sub, error: subError } = await supabase
      .from("subscriptions")
      .select("stripe_subscription_id, stripe_customer_id, price_id, status")
      .eq("workspace_id", data.workspaceId)
      .in("price_id", [BASE_MEMBERSHIP_PRICE, LEGACY_MEMBERSHIP_PRICE])
      .eq("user_id", userId)
      .eq("environment", data.environment)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (subError || !sub?.stripe_subscription_id) return { error: "No active membership found" };

    let effectiveAt: string | null = null;
    try {
      const stripe = createStripeClient(data.environment);
      const { cancelAtPeriodEnd } = await import('@/lib/subscription-cancellation');
      effectiveAt = await cancelAtPeriodEnd(stripe, sub.stripe_subscription_id, { cancellation_reason: data.reason_code, cancellation_comment: data.comment?.slice(0,500) ?? '' });
    } catch (error) {
      return { error: getStripeErrorMessage(error) };
    }

    const reasonLabel = CANCEL_REASON_LABELS[data.reason_code] ?? data.reason_code;
    const { error: logErr } = await supabase.from("subscription_cancellation_reasons").insert({
      user_id: userId,
      stripe_subscription_id: sub.stripe_subscription_id,
      stripe_customer_id: sub.stripe_customer_id,
      environment: data.environment,
      reason_code: data.reason_code,
      reason_label: reasonLabel,
      comment: data.comment?.trim() || null,
      price_id: sub.price_id,
      plan_tier: "paid",
      effective_at: effectiveAt,
    });
    if (logErr) console.error("Failed to log cancellation reason", logErr);

    return { ok: true, effective_at: effectiveAt };
  });

