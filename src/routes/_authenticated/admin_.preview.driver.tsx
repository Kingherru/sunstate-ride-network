import { createFileRoute, redirect } from '@tanstack/react-router';
import { getAccessState } from '@/lib/access.functions';
import { DriverShell } from '@/components/driver/DriverShell';
import { DriverPortalView } from '@/components/driver/DriverPortalView';
import { driverDemo } from '@/components/driver/driver-demo';
import { todayInZone } from '@/lib/driver-portal';

/** Master-Admin read-only Driver Portal preview: same screens, synthetic data, no server calls or actions. */
export const Route = createFileRoute('/_authenticated/admin_/preview/driver')({
  head: () => ({ meta: [{ title: 'Driver Portal Preview — MY FLORIDA NEMT' }, { name: 'description', content: 'Read-only sample driver schedule, earnings and private settings.' }, { property: 'og:title', content: 'Driver Preview — MY FLORIDA NEMT' }, { property: 'og:description', content: 'Synthetic read-only driver portal preview.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  beforeLoad: async () => { const access = await getAccessState(); if (!access.isMasterAdmin) throw redirect({ to: '/admin/settings' }); },
  component: DriverPreview,
});
function DriverPreview() {
  const data = driverDemo(todayInZone());
  return <DriverShell preview providerName={data.profiles[0]?.provider_name}>
    <p role="note" className="ds-caption rounded-ds bg-ds-surface-muted px-3 py-2">Preview with sample data. Buttons are disabled and nothing is saved.</p>
    <h1 className="sr-only">Driver Portal</h1>
    <DriverPortalView data={data} readOnly />
  </DriverShell>;
}
