/** Only the recurring membership is touched. Stripe/webhooks remain entitlement authority. */
export async function cancelAtPeriodEnd(stripe: any, subscriptionId: string, metadata: Record<string,string>) {
  const current = await stripe.subscriptions.retrieve(subscriptionId);
  const updated = current.cancel_at_period_end || current.status === 'canceled' ? current : await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true, metadata: { ...current.metadata, ...metadata } }, { idempotencyKey: `membership-cancel-${subscriptionId}` });
  const end = updated.cancel_at ?? updated.items?.data?.[0]?.current_period_end ?? updated.current_period_end;
  return typeof end === 'number' ? new Date(end * 1000).toISOString() : null;
}
