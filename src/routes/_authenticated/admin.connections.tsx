import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { listPeopleAndAccounts } from '@/lib/portal-account.functions';
import { PageHead } from '@/components/portal/PortalShell';
import { DsField, DsSelect } from '@/components/ds/controls';
import { ReadOnlyBadge } from '@/components/ds/ReadOnlyBadge';
import { useAdminLevel } from '@/lib/use-admin-level';
import { ConnectionsPanel } from '@/components/portal/ConnectionsPanel';

export const Route = createFileRoute('/_authenticated/admin/connections')({
  head: () => ({ meta: [{ title: 'Connections — MY FLORIDA NEMT Admin' }, { name: 'description', content: 'Administer scoped account connections and requests as an administrator.' }, { property: 'og:title', content: 'Connections — MY FLORIDA NEMT Admin' }, { property: 'og:description', content: 'Scoped administrator connection management.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex, nofollow' }] }),
  loader: () => listPeopleAndAccounts(), component: AdminConnections,
});
function AdminConnections() {
  const people = Route.useLoaderData(), level = useAdminLevel('people');
  const accounts = useMemo(() => [...new Map(people.flatMap(p => p.accounts).map(a => [a.id, a])).values()].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')), [people]);
  const [selected, setSelected] = useState(''), workspaceId = selected || accounts[0]?.id || '';
  return <><PageHead title="Connections">Administer relationships as Admin, never as the business. {level === 'read' && <ReadOnlyBadge />}</PageHead>
    <div className="mb-4 max-w-xl"><DsField label="Account to administer">{p => <DsSelect {...p} value={workspaceId} onChange={e => setSelected(e.target.value)}>{accounts.map(a => <option key={a.id} value={a.id}>{a.name || a.mfnId} · {a.mfnId}</option>)}</DsSelect>}</DsField></div>
    {workspaceId ? <ConnectionsPanel key={workspaceId} workspaceId={workspaceId} provider={accounts.find(a => a.id === workspaceId)?.type === 'provider'} admin canManage={level === 'manage'} /> : <p>No accounts are available in your administrator scope.</p>}
  </>;
}
