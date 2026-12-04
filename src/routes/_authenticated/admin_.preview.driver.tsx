import { createFileRoute, redirect } from '@tanstack/react-router';
import { getAccessState } from '@/lib/access.functions';
import { DriverShell } from '@/components/driver/DriverShell';
import { DriverPortalView } from '@/components/driver/DriverPortalView';
import { DRIVER_DEMO } from '@/components/driver/driver-demo';

/** Master-Admin read-only Driver Portal preview: same screens, synthetic data, no server calls or actions. */
export const Route = createFileRoute('/_authenticated/admin_/preview/driver')({
  head: () => ({ meta: [{ title: 'Driver Portal Preview — MY FLORIDA NEMT' }, { name: 'robots', content: 'noindex' }] }),
  beforeLoad: async () => { const access = await getAccessState(); if (!access.isMasterAdmin) throw redirect({ to: '/admin/settings' }); },
  component: () => <DriverShell preview providerName={DRIVER_DEMO.profiles[0]?.provider_name}>
    <p role="note" className="ds-caption rounded-ds bg-ds-surface-muted px-3 py-2">Preview with sample data. Buttons are disabled and nothing is saved.</p>
    <h1 className="sr-only">Driver Portal</h1>
    <DriverPortalView data={DRIVER_DEMO} readOnly />
  </DriverShell>,
});
