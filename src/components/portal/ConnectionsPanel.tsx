import { useState } from 'react';
import { useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { DsButton, DsField, DsInput } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { SplitBoard, SplitProfile, SplitGroup, SplitFacts, SplitActions } from './SplitView';
import type { ExportColumn } from '@/lib/table-export';
import { ProviderVerificationBadge } from './ProviderVerificationBadge';
import { ContractorNetwork } from './ContractorNetwork';
import { ProviderDirectory } from '@/components/network/ProviderDirectory';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';
import { getAccountConnections, searchConnectionBusinesses, manageConnectionInvitation, removeAccountConnection, openConnectionConversation, requestAccountConnection, saveRelationshipPreference } from '@/lib/account-connections.functions';
import { getAdminAccountConnections, searchAdminConnectionBusinesses, adminConnectionAction } from '@/lib/admin-connections.functions';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { getProviderProfile } from '@/lib/provider-profile.functions';
import { hoursLabel } from '@/lib/provider-profile';
import { useLegClock } from './use-leg-clock';
import { ShareSwitch, useConnectionSharing, ContactSharingDefaults } from './ContactSharing';
import { connectionCategory, type ConnectionsData, type ConnectionRecord } from '@/lib/connections-view';

type SearchResult = { workspace_id: string; business_name: string; mfn_id: string | null; business_type: string; location: string | null };
type Confirm = { label: string; run: () => Promise<unknown> };
type View = 'connections' | 'incoming' | 'sent' | 'contractors';
type Tool = 'add' | 'sharing' | null;
type Row = { key: string; c?: ConnectionRecord; i?: Invitation; dir?: 'incoming' | 'outgoing' };
type Invitation = ConnectionsData['incoming'][number];

function BusinessName({ id, name, accountType }: { id: string; name: string; accountType?: string | null }) {
  return <span className="flex min-w-0 items-start gap-2">{accountType === 'provider' && <ProviderVerificationBadge workspaceId={id} earnedOnly />}<span className="ds-label min-w-0 break-words text-ds-primary">{name}</span></span>;
}


function SharedProviderCard({ id, workspaceId, name }: { id: string; workspaceId: string; name: string }) {
  const preview = usePortalPreview(), get = useServerFn(getProviderProfile), clock = useLegClock();
  const q = useQuery({ queryKey: ['provider-profile', id, workspaceId], queryFn: () => get({ data: { providerId: id, viewerWorkspaceId: workspaceId } }), enabled: !preview.active && /^[0-9a-f-]{36}$/i.test(id) && /^[0-9a-f-]{36}$/i.test(workspaceId), retry: false });
  const p = q.data?.profile;
  return <><header className="psv-profile">{p?.logoUrl ? <img src={p.logoUrl} width={54} height={54} alt={`${name} logo`} className="psv-avatar" /> : <span className="psv-avatar" aria-hidden>{name.split(' ').slice(0,2).map(w => w[0]).join('')}</span>}<div><ProviderVerificationBadge workspaceId={id} earnedOnly /><h2>{p?.name || name}</h2></div></header>{p && <SplitGroup title="Shared provider profile"><SplitFacts items={[["Provider vehicles", p.vehicles.join(' · ') || 'Private'], ["Services", p.services.join(' · ') || 'Private'], ["Location", p.place || 'Private'], ["Hours", p.hours ? hoursLabel(p.hours.days,p.hours.from,p.hours.to,clock === '24') : 'Private'], ...p.facts.map(f => [f.label, f.value] as [string,string])]} /></SplitGroup>}</>;
}

/** Compact relationship tables; all writes keep their existing server authority. */
export function ConnectionsPanel({ workspaceId, provider, admin = false, canManage = true, requestsOnly = false }: { workspaceId: string; provider: boolean; admin?: boolean; canManage?: boolean; /** Messaging → Requests: incoming and sent requests only. */ requestsOnly?: boolean }) {
  const preview = usePortalPreview(), navigate = useNavigate(), router = useRouter();
  const requestedProvider = useRouterState({ select: s => {
    const value = (s.location.search as Record<string, unknown>)['provider'];
    return typeof value === 'string' && /^MFN-[A-Z]-/.test(value) ? value : null;
  } });
  const requestedView = useRouterState({ select: s => {
    const value = (s.location.search as Record<string, unknown>)['view'];
    return typeof value === 'string' ? value : undefined;
  } });
  const get = useServerFn(getAccountConnections), adminGet = useServerFn(getAdminAccountConnections);
  const search = useServerFn(searchConnectionBusinesses), adminSearch = useServerFn(searchAdminConnectionBusinesses);
  const request = useServerFn(requestAccountConnection), adminAct = useServerFn(adminConnectionAction);
  const invite = useServerFn(manageConnectionInvitation), remove = useServerFn(removeAccountConnection), message = useServerFn(openConnectionConversation), preference = useServerFn(saveRelationshipPreference);
  const q = usePortalQuery<ConnectionsData>({ queryKey: ['account-connections', admin ? 'admin' : 'account', workspaceId], queryFn: async () => (admin ? await adminGet({ data: { workspaceId } }) : await get({ data: { workspaceId } })) as ConnectionsData });
  const sharing = useConnectionSharing(workspaceId, !admin);
  const [view, setView] = useState<View>(requestsOnly ? 'incoming' : requestedView === 'contractors' && provider && !admin ? 'contractors' : requestedView === 'requests' || requestedView === 'incoming' ? 'incoming' : requestedView === 'sent' ? 'sent' : 'connections');
  const [tool, setTool] = useState<Tool>(requestedView === 'add' ? 'add' : null);
  const [value, setValue] = useState(''), [results, setResults] = useState<SearchResult[]>([]), [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false), [confirm, setConfirm] = useState<Confirm | null>(null);
  const data = q.data, names = data?.names ?? [];
  const name = (id: string | null | undefined) => names.find(n => n.id === id)?.display_name ?? 'Business';
  const type = (id: string | null | undefined) => names.find(n => n.id === id)?.account_type;
  const incoming = data?.incoming ?? [], outgoing = data?.sent ?? [], connections = data?.connections ?? [];

  async function perform(run: () => Promise<unknown>, success = 'Connections updated.') {
    if (preview.active) return previewBlocked(); setBusy(true);
    try { await run(); setConfirm(null); await q.refetch(); toast.success(success); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Connection update unavailable.'); }
    finally { setBusy(false); }
  }
  function adminAction(action: 'request' | 'accept' | 'decline' | 'cancel' | 'disconnect', id?: string, targetId?: string) { return adminAct({ data: { workspaceId, action, invitationId: id, targetId, confirmed: true } }); }
  function respond(id: string, action: 'accept' | 'decline') { setConfirm({ label: `${action === 'accept' ? 'Accept' : 'Decline'} this connection request? No membership, trip, medical or financial access is granted.`, run: () => admin ? adminAction(action, id) : invite({ data: { workspaceId, action, invitationId: id, confirmed: true } }) }); }
  async function findBusinesses() {
    if (preview.active) { setResults(value.toLowerCase().includes('sunshine') ? [{ workspace_id: 'demo-provider-add', business_name: 'Sunshine Coast Transport (Demo)', mfn_id: 'MFN-A-DEMO-ADD', business_type: 'provider', location: 'Orlando' }] : []); setSearched(true); return; }
    setBusy(true); setSearched(false);
    try { const fn = admin ? adminSearch : search; setResults(await fn({ data: { workspaceId, mode: 'name', value } }) as SearchResult[]); setSearched(true); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Business search unavailable.'); }
    finally { setBusy(false); }
  }
  async function openMessage(connectionId: string) {
    if (preview.active) return previewBlocked(); setBusy(true);
    try { const r = await message({ data: { workspaceId, connectionId } }); await navigate({ to: '/portal/messaging', search: { c: r.conversationId } }); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Conversation unavailable.'); }
    finally { setBusy(false); }
  }
  if (requestedProvider) return <div className="portal-compact-module min-w-0 space-y-4"><div><DsButton size="sm" variant="ghost" onClick={() => router.history.back()}>← Back</DsButton></div><ProviderDirectory initialMfn={requestedProvider} providerOperations={provider} /></div>;

  const other = (c: ConnectionRecord) => c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a;
  const target = (x: Row) => x.c ? other(x.c) : x.dir === 'incoming' ? x.i!.inviter_workspace_id : x.i!.recipient_workspace_id;
  const title = (x: Row) => x.c || target(x) ? name(target(x)) : `Invited ${x.i!.intended_type}`;
  const category = (x: Row) => connectionCategory(type(target(x)) ?? x.i?.intended_type);
  const status = (x: Row) => x.c ? (x.c.active ? 'Connected' : 'Disconnected') : x.i!.status;
  const sets: Record<View, Row[]> = { connections: connections.map(c => ({ key: c.id, c })), incoming: incoming.map(i => ({ key: i.id, i, dir: 'incoming' as const })), sent: outgoing.map(i => ({ key: i.id, i, dir: 'outgoing' as const })), contractors: [] };
  const columns: ExportColumn<Row>[] = [
    { label: 'Name', value: title }, { label: 'Category', value: category }, { label: 'Status', value: status },
    { label: 'Record', value: x => x.c ? 'Connection' : x.dir === 'incoming' ? 'Incoming request' : 'Sent request' },
    { label: 'Request ID', value: x => x.i?.mfn_id }, { label: 'Invitation email', value: x => x.i?.delivery_status.replaceAll('_', ' ') },
    // Only details the other business chose to share with this account; requests never carry contact details.
    { label: 'Shared phone', value: x => x.c?.active && !admin ? sharing.forConnection(x.c.id).theirPhone || 'Private' : '' }, { label: 'Shared email', value: x => x.c?.active && !admin ? sharing.forConnection(x.c.id).theirEmail || 'Private' : '' },
    { label: 'I share my email', value: x => x.c?.active && !admin ? (sharing.forConnection(x.c.id).shareEmail ? 'Yes' : 'No') : '' }, { label: 'I share my phone', value: x => x.c?.active && !admin ? (sharing.forConnection(x.c.id).sharePhone ? 'Yes' : 'No') : '' },
  ];
  const detail = (x: Row) => { if (x.c) { const c = x.c, o = other(c), shared = sharing.forConnection(c.id); return <>
      <SharedProviderCard id={o} workspaceId={workspaceId} name={name(o)} />
      {c.active && !admin && <SplitGroup title="Shared with you"><SplitFacts items={[['Shared phone', shared.theirPhone || 'Private'], ['Shared email', shared.theirEmail || 'Private']]} /></SplitGroup>}
      <SplitGroup title={c.active && !admin ? 'Status and your sharing' : 'Status'}><div className="grid min-w-0 gap-2"><div><StatusPill status={status(x)} /></div>{c.active && !admin && <Link to="/portal/account" search={{ section: "profile" }} className="psv-link">Sharing in Settings</Link>}</div></SplitGroup>
      <SplitActions>{c.active ? <>{!admin && <DsButton size="sm" disabled={busy} onClick={() => void openMessage(c.id)}>Message</DsButton>}{!admin && !provider && type(o) === 'provider' && (data?.preferences?.preferred_provider_id === o ? <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: 'Remove this usual provider? Existing trips and the accepted connection stay unchanged.', run: () => preference({ data: { workspaceId, kind: 'preferred', targetId: null, name: '', confirmed: true, source: 'settings' } }) })}>Remove usual provider</DsButton> : <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: `Make ${name(o)} your usual provider? This does not assign trips or share records.`, run: () => preference({ data: { workspaceId, kind: 'preferred', targetId: o, name: '', confirmed: true, source: 'settings' } }) })}>Set usual provider</DsButton>)}{canManage && <DsButton size="sm" variant="secondary" data-connection-disconnect disabled={busy} onClick={() => setConfirm({ label: `Disconnect from ${name(o)}? Historical records and conversations remain unchanged.`, run: () => admin ? adminAction('disconnect', c.id) : remove({ data: { workspaceId, connectionId: c.id, confirmed: true } }) })}>Disconnect</DsButton>}</> : <span className="ds-caption">History retained</span>}</SplitActions>
    </>; }
    const i = x.i!, t = target(x), inbound = x.dir === 'incoming'; return <>
      <SplitProfile name={title(x)} title={t ? <BusinessName id={t} name={name(t)} accountType={type(t)} /> : title(x)} sub={`${inbound ? 'Incoming request' : 'Sent request'} · ${category(x)}`} pill={<StatusPill status={i.status} />} />
      <SplitGroup title="Request status"><SplitFacts items={[['Status', <StatusPill status={i.status} />], ['Request ID', <span className="font-mono">{i.mfn_id}</span>], ['Email', i.delivery_status.replaceAll('_', ' ')]]} /></SplitGroup>
      <SplitGroup title="Shared information"><p className="ds-body">Contact details stay private until the request is accepted. No membership, trip, medical or financial access is granted.</p></SplitGroup>
      <SplitActions>{inbound && i.status === 'pending' && canManage && <><DsButton size="sm" disabled={busy} onClick={() => respond(i.id, 'accept')}>Accept</DsButton><DsButton size="sm" variant="ghost" disabled={busy} onClick={() => respond(i.id, 'decline')}>Decline</DsButton></>}{!inbound && i.status === 'pending' && canManage && <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: 'Cancel this sent request? Its acceptance link will stop working.', run: () => admin ? adminAction('cancel', i.id) : invite({ data: { workspaceId, action: 'cancel', invitationId: i.id, confirmed: true } }) })}>Cancel request</DsButton>}{!admin && !inbound && ['pending', 'expired'].includes(i.status) && <DsButton size="sm" variant="secondary" disabled={busy || preview.active} onClick={() => setConfirm({ label: 'Resend with a new seven-day invitation? The old link will stop working.', run: async () => { const r = await invite({ data: { workspaceId, action: 'resend', invitationId: i.id, confirmed: true } }); if (!r.ok) throw new Error(r.error ?? 'Invitation not delivered.'); } })}>Resend</DsButton>}</SplitActions>
    </>; };
  const banner = <>
    {confirm && <section role="region" aria-label="Confirm connection change" className="psv-banner"><p className="ds-body">{confirm.label}</p><div className="mt-3 flex flex-wrap gap-2"><DsButton disabled={busy} onClick={() => void perform(confirm.run)}>{busy ? 'Working…' : 'Confirm'}</DsButton><DsButton variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>Keep as is</DsButton></div></section>}
    {tool === 'sharing' && !admin && <div className="psv-banner"><ContactSharingDefaults workspaceId={workspaceId} /></div>}
    {tool === 'add' && <section aria-label="Add connection" className="psv-banner space-y-3"><div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"><DsField label="Business name" hint="Only opted-in public business identities appear. Exact email and phone search remain disabled by the current privacy gate.">{p => <DsInput {...p} value={value} maxLength={254} onChange={e => { setValue(e.target.value); setSearched(false); }} />}</DsField><DsButton variant="secondary" disabled={busy || value.trim().length < 2} onClick={() => void findBusinesses()}>Search directory</DsButton></div>{searched && !results.length && <p className="ds-support" role="status">No matching opted-in businesses. Check the public business name; disconnected private accounts are never revealed.</p>}{results.map(r => <div key={r.workspace_id} className="psv-bar" data-directory-result><div className="psv-grow"><BusinessName id={r.workspace_id} name={r.business_name} accountType={r.business_type} /><p>{[r.location, connectionCategory(r.business_type)].filter(Boolean).join(' · ')}</p></div><DsButton size="sm" disabled={busy || !canManage} onClick={() => setConfirm({ label: `Request a connection with ${r.business_name}? The business must accept before it becomes Connected. No email is sent.`, run: () => admin ? adminAction('request', undefined, r.workspace_id) : request({ data: { workspaceId, targetId: r.workspace_id, confirmed: true } }) })}>Send request</DsButton></div>)}</section>}
  </>;
  return <div className="portal-compact-module min-w-0">
    <SplitBoard<Row> title={requestsOnly ? 'Connection requests' : 'Connections'} sub={requestsOnly ? 'Accept, decline or cancel requests. Changes show on Connections too.' : 'Manage provider relationships and requests. Connected status is separate from membership, verification and payment status.'} label={view === 'connections' ? 'My connections' : view === 'incoming' ? 'Incoming requests' : 'Sent requests'}
      actions={<>{provider && !admin && !requestsOnly && <button type="button" className="psv-btn" aria-pressed={view === 'contractors'} onClick={() => setView(view === 'contractors' ? 'connections' : 'contractors')}>{view === 'contractors' ? '← Back to connections' : 'Contractor relationships'}</button>}{!admin && <Link to="/portal/account" search={{ section: "profile" }} className="psv-btn">Sharing settings</Link>}<button type="button" className="psv-btn psv-btn-primary" aria-expanded={tool === 'add'} onClick={() => setTool(tool === 'add' ? null : 'add')}>+ Add connection</button></>}
      banner={banner}
      tabs={[...(requestsOnly ? [] : [{ id: 'connections', label: 'My connections', count: connections.length }]), { id: 'incoming', label: 'Incoming', count: incoming.length }, { id: 'sent', label: 'Sent requests', count: outgoing.length }]}
      tab={view} onTab={t => setView(t as View)} rows={sets[view]} rowKey={x => x.key}
      item={x => ({ title: title(x), pill: <StatusPill status={status(x)} />, sub: `${category(x)}${x.i ? ` · ${x.i.mfn_id}` : ''}` })} detail={detail}
      searchPlaceholder="Search business or category" searchText={x => [title(x), category(x), status(x), x.i?.mfn_id].join(' ')} filterLabel="All categories" filterOf={category}
      note={view === 'connections' ? 'Accepted connections' : 'Requests never see your contact details'} empty={view === 'connections' ? 'No business connections yet.' : `No ${view === 'incoming' ? 'incoming' : 'sent'} requests.`}
      body={view === 'contractors' ? <section aria-label="Contractor relationships"><ContractorNetwork /></section> : q.isLoading && !preview.active ? <p role="status" className="ds-support">Loading connections…</p> : q.isError && !preview.active ? <p role="alert" className="ds-support text-ds-error">Connections are unavailable. Your existing records have not changed.</p> : undefined}
      csv={{ file: 'connections', columns }} />
  </div>;
}
