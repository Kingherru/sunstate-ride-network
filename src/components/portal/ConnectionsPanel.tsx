import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { DsButton, DsField, DsInput } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { PortalTabbedLayout } from './PortalTabbedLayout';
import { SegTabs } from './SegTabs';
import { ProviderVerificationBadge } from './ProviderVerificationBadge';
import { ContractorNetwork } from './ContractorNetwork';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';
import { getAccountConnections, searchConnectionBusinesses, manageConnectionInvitation, removeAccountConnection, openConnectionConversation, requestAccountConnection, saveRelationshipPreference } from '@/lib/account-connections.functions';
import { getAdminAccountConnections, searchAdminConnectionBusinesses, adminConnectionAction } from '@/lib/admin-connections.functions';
import type { ConnectionsData } from '@/lib/connections-view';

type SearchResult = { workspace_id: string; business_name: string; mfn_id: string | null; business_type: string; location: string | null };
type Confirm = { label: string; run: () => Promise<unknown> };
type View = 'connections' | 'requests' | 'add' | 'contractors';

function BusinessName({ id, name, accountType }: { id: string; name: string; accountType?: string | null }) {
  return <span className="flex min-w-0 items-start gap-2">
    {accountType === 'provider' && <ProviderVerificationBadge workspaceId={id} earnedOnly />}
    <span className="ds-label min-w-0 break-words text-ds-primary">{name}</span>
  </span>;
}

/** One compact relationship surface for account owners/admins and scoped admins.
 * Every mutation still uses its existing connection-specific server authority. */
export function ConnectionsPanel({ workspaceId, provider, admin = false, canManage = true }: { workspaceId: string; provider: boolean; admin?: boolean; canManage?: boolean }) {
  const preview = usePortalPreview(), navigate = useNavigate();
  const get = useServerFn(getAccountConnections), adminGet = useServerFn(getAdminAccountConnections);
  const search = useServerFn(searchConnectionBusinesses), adminSearch = useServerFn(searchAdminConnectionBusinesses);
  const request = useServerFn(requestAccountConnection), adminAct = useServerFn(adminConnectionAction);
  const invite = useServerFn(manageConnectionInvitation), remove = useServerFn(removeAccountConnection), message = useServerFn(openConnectionConversation), preference = useServerFn(saveRelationshipPreference);
  const q = usePortalQuery<ConnectionsData>({ queryKey: ['account-connections', admin ? 'admin' : 'account', workspaceId], queryFn: async () => (admin ? await adminGet({ data: { workspaceId } }) : await get({ data: { workspaceId } })) as ConnectionsData });
  const [view, setView] = useState<View>('connections'), [requestView, setRequestView] = useState<'incoming' | 'outgoing'>('incoming');
  const [value, setValue] = useState(''), [results, setResults] = useState<SearchResult[]>([]), [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false), [confirm, setConfirm] = useState<Confirm | null>(null);
  const data = q.data, names = data?.names ?? [];
  const name = (id: string | null | undefined) => names.find(n => n.id === id)?.display_name ?? 'Business';
  const type = (id: string | null | undefined) => names.find(n => n.id === id)?.account_type;
  const incoming = data?.incoming ?? [], outgoing = data?.sent ?? [], connections = data?.connections ?? [];

  async function perform(run: () => Promise<unknown>, success = 'Connections updated.') {
    if (preview.active) return previewBlocked();
    setBusy(true);
    try { await run(); setConfirm(null); await q.refetch(); toast.success(success); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Connection update unavailable.'); }
    finally { setBusy(false); }
  }
  function adminAction(action: 'request' | 'accept' | 'decline' | 'cancel' | 'disconnect', id?: string, targetId?: string) {
    return adminAct({ data: { workspaceId, action, invitationId: id, targetId, confirmed: true } });
  }
  function respond(id: string, action: 'accept' | 'decline') {
    setConfirm({ label: `${action === 'accept' ? 'Accept' : 'Decline'} this connection request? No membership, trip, medical or financial access is granted.`, run: () => admin ? adminAction(action, id) : invite({ data: { workspaceId, action, invitationId: id, confirmed: true } }) });
  }
  async function findBusinesses() {
    if (preview.active) { setResults(value.toLowerCase().includes('sunshine') ? [{ workspace_id: 'demo-provider-add', business_name: 'Sunshine Coast Transport (Demo)', mfn_id: 'MFN-A-DEMO-ADD', business_type: 'provider', location: 'Orlando' }] : []); setSearched(true); return; }
    setBusy(true); setSearched(false);
    try { const fn = admin ? adminSearch : search; setResults(await fn({ data: { workspaceId, mode: 'name', value } }) as SearchResult[]); setSearched(true); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Business search unavailable.'); }
    finally { setBusy(false); }
  }
  async function openMessage(connectionId: string) {
    if (preview.active) return previewBlocked();
    setBusy(true);
    try { const r = await message({ data: { workspaceId, connectionId } }); await navigate({ to: '/portal/messaging', search: { c: r.conversationId } }); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Conversation unavailable.'); }
    finally { setBusy(false); }
  }

  return <div className="min-w-0 space-y-4">
    <p className="ds-support">Accepted connections allow authorized conversation and explicitly shared workflows only. Connected status is separate from membership, verification and payment status.</p>
    <PortalTabbedLayout label="Connections sections" queryKey="view" value={view} onChange={setView} options={[
      { value: 'connections', label: 'My Connections' }, { value: 'requests', label: 'Requests', badge: incoming.filter(i => i.status === 'pending').length },
      { value: 'add', label: 'Add Connection' }, ...(provider && !admin ? [{ value: 'contractors' as const, label: 'Contractors' }] : []),
    ]}>
      {view === 'connections' && <section aria-label="My Connections" className="space-y-2">
        {!connections.length && <p className="ds-support">No business connections yet.</p>}
        <ul className="divide-y divide-ds-border">{connections.map(c => {
          const other = c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a;
          return <li key={c.id} className="grid min-w-0 gap-3 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="min-w-0"><BusinessName id={other} name={name(other)} accountType={type(other)} /><div className="mt-1 flex flex-wrap items-center gap-2"><StatusPill status={c.active ? 'Connected' : 'Disconnected'} /><span className="ds-caption">No unrelated record access</span></div></div>
            {c.active && <div className="flex flex-wrap gap-2">
              {!admin && <DsButton size="sm" variant="secondary" disabled={busy} onClick={() => void openMessage(c.id)}>Message</DsButton>}
              {!admin && !provider && type(other) === 'provider' && (data?.preferences?.preferred_provider_id === other ? <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: 'Remove this usual provider? Existing trips and the accepted connection stay unchanged.', run: () => preference({ data: { workspaceId, kind: 'preferred', targetId: null, name: '', confirmed: true, source: 'settings' } }) })}>Remove usual provider</DsButton> : <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: `Make ${name(other)} your usual provider? This does not assign trips or share records.`, run: () => preference({ data: { workspaceId, kind: 'preferred', targetId: other, name: '', confirmed: true, source: 'settings' } }) })}>Set usual provider</DsButton>)}
              {canManage && <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: `Disconnect from ${name(other)}? Historical records and conversations remain unchanged.`, run: () => admin ? adminAction('disconnect', c.id) : remove({ data: { workspaceId, connectionId: c.id, confirmed: true } }) })}>Disconnect</DsButton>}
            </div>}
          </li>;
        })}</ul>
      </section>}
      {view === 'requests' && <div className="space-y-3"><SegTabs label="Connection requests" value={requestView} onChange={setRequestView} options={[{ value: 'incoming', label: `Incoming (${incoming.length})` }, { value: 'outgoing', label: `Outgoing (${outgoing.length})` }]} />
        <ul className="divide-y divide-ds-border">{requestView === 'incoming' ? (incoming.length ? incoming.map(i => <li key={i.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div><BusinessName id={i.inviter_workspace_id} name={name(i.inviter_workspace_id)} accountType={type(i.inviter_workspace_id)} /><p className="ds-caption">{i.mfn_id} · {i.status}</p></div>{i.status === 'pending' && canManage ? <div className="flex gap-2"><DsButton size="sm" disabled={busy} onClick={() => respond(i.id, 'accept')}>Accept</DsButton><DsButton size="sm" variant="ghost" disabled={busy} onClick={() => respond(i.id, 'decline')}>Decline</DsButton></div> : <StatusPill status={i.status} />}</li>) : <p className="ds-support">No incoming requests.</p>) : (outgoing.length ? outgoing.map(i => {
          const target = i.recipient_workspace_id;
          return <li key={i.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div>{target ? <BusinessName id={target} name={name(target)} accountType={type(target)} /> : <span className="ds-label">Invited {i.intended_type}</span>}<p className="ds-caption">{i.mfn_id} · {i.status} · email {i.delivery_status.replaceAll('_', ' ')}</p></div><div className="flex flex-wrap gap-2">{i.status === 'pending' && canManage && <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: 'Cancel this outgoing request? Its acceptance link will stop working.', run: () => admin ? adminAction('cancel', i.id) : invite({ data: { workspaceId, action: 'cancel', invitationId: i.id, confirmed: true } }) })}>Cancel request</DsButton>}{!admin && ['pending', 'expired'].includes(i.status) && <DsButton size="sm" variant="secondary" disabled={busy || preview.active} onClick={() => setConfirm({ label: 'Resend with a new seven-day invitation? The old link will stop working.', run: async () => { const r = await invite({ data: { workspaceId, action: 'resend', invitationId: i.id, confirmed: true } }); if (!r.ok) throw new Error(r.error ?? 'Invitation not delivered.'); } })}>Resend</DsButton>}</div></li>;
        }) : <p className="ds-support">No outgoing requests.</p>)}</ul>
      </div>}
      {view === 'add' && <section aria-label="Add Connection" className="space-y-4"><div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"><DsField label="Business name" hint="Only opted-in public business identities appear. Exact email and phone search remain disabled by the current privacy gate.">{p => <DsInput {...p} value={value} maxLength={254} onChange={e => { setValue(e.target.value); setSearched(false); }} />}</DsField><DsButton variant="secondary" disabled={busy || value.trim().length < 2} onClick={() => void findBusinesses()}>Search directory</DsButton></div>
        {searched && !results.length && <p className="ds-support" role="status">No matching opted-in businesses. Check the public business name; disconnected private accounts are never revealed.</p>}
        <ul className="divide-y divide-ds-border">{results.map(r => <li key={r.workspace_id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div><BusinessName id={r.workspace_id} name={r.business_name} accountType={r.business_type} /><p className="ds-caption">{r.mfn_id} · {r.location || 'Location not listed'}</p></div><DsButton size="sm" disabled={busy || !canManage} onClick={() => setConfirm({ label: `Request a connection with ${r.business_name}? The business must accept before it becomes Connected. No email is sent.`, run: () => admin ? adminAction('request', undefined, r.workspace_id) : request({ data: { workspaceId, targetId: r.workspace_id, confirmed: true } }) })}>Request connection</DsButton></li>)}</ul>
      </section>}
      {view === 'contractors' && provider && !admin && <ContractorNetwork />}
    </PortalTabbedLayout>
    {confirm && <section role="region" aria-label="Confirm connection change" className="portal-business-section"><h2 className="portal-business-heading ds-label">Confirm connection change</h2><div className="portal-business-body"><p className="ds-body">{confirm.label}</p><div className="mt-3 flex flex-wrap gap-2"><DsButton disabled={busy} onClick={() => void perform(confirm.run)}>{busy ? 'Working…' : 'Confirm'}</DsButton><DsButton variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>Keep as is</DsButton></div></div></section>}
    {q.isLoading && !preview.active && <p role="status" className="ds-support">Loading connections…</p>}
    {q.isError && !preview.active && <p role="alert" className="ds-support text-ds-error">Connections are unavailable. Your existing records have not changed.</p>}
  </div>;
}
