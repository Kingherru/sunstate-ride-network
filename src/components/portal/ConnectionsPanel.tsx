import { useState } from 'react';
import { useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { DsButton, DsField, DsInput } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { PortalTabbedLayout } from './PortalTabbedLayout';
import { SegTabs } from './SegTabs';
import { RecordTable, type RecordColumn } from './RecordTable';
import { SplitView, SplitProfile, SplitGroup, SplitFacts, SplitActions } from './SplitView';
import { ProviderVerificationBadge } from './ProviderVerificationBadge';
import { ContractorNetwork } from './ContractorNetwork';
import { ProviderDirectory } from '@/components/network/ProviderDirectory';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';
import { getAccountConnections, searchConnectionBusinesses, manageConnectionInvitation, removeAccountConnection, openConnectionConversation, requestAccountConnection, saveRelationshipPreference } from '@/lib/account-connections.functions';
import { getAdminAccountConnections, searchAdminConnectionBusinesses, adminConnectionAction } from '@/lib/admin-connections.functions';
import { ShareSwitch, useConnectionSharing } from './ContactSharing';
import { connectionCategory, type ConnectionsData, type ConnectionRecord } from '@/lib/connections-view';

type SearchResult = { workspace_id: string; business_name: string; mfn_id: string | null; business_type: string; location: string | null };
type Confirm = { label: string; run: () => Promise<unknown> };
type View = 'connections' | 'requests';
type Tool = 'add' | 'contractors' | null;
type Invitation = ConnectionsData['incoming'][number];

function BusinessName({ id, name, accountType }: { id: string; name: string; accountType?: string | null }) {
  return <span className="flex min-w-0 items-start gap-2">{accountType === 'provider' && <ProviderVerificationBadge workspaceId={id} earnedOnly />}<span className="ds-label min-w-0 break-words text-ds-primary">{name}</span></span>;
}

/** Compact relationship tables; all writes keep their existing server authority. */
export function ConnectionsPanel({ workspaceId, provider, admin = false, canManage = true }: { workspaceId: string; provider: boolean; admin?: boolean; canManage?: boolean }) {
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
  const [view, setView] = useState<View>('connections'), [requestView, setRequestView] = useState<'incoming' | 'outgoing'>('incoming');
  const [tool, setTool] = useState<Tool>(requestedView === 'add' ? 'add' : requestedView === 'contractors' && provider && !admin ? 'contractors' : null);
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
  const requestRows = requestView === 'incoming' ? incoming : outgoing;

  if (requestedProvider) return <div className="portal-compact-module min-w-0 space-y-4"><div><DsButton size="sm" variant="ghost" onClick={() => router.history.back()}>← Back</DsButton></div><ProviderDirectory initialMfn={requestedProvider} providerOperations={provider} /></div>;

  return <div className="portal-compact-module min-w-0 space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><p className="ds-support max-w-3xl">Accepted connections allow authorized conversation and explicitly shared workflows only. Connected status is separate from membership, verification and payment status.</p><div className="flex flex-wrap gap-3" role="group" aria-label="Connection tools"><DsButton size="sm" variant="secondary" aria-expanded={tool === 'add'} onClick={() => setTool(tool === 'add' ? null : 'add')}>{tool === 'add' ? 'Close Add Connection' : '+ Add Connection'}</DsButton>{provider && !admin && <DsButton size="sm" variant="secondary" aria-expanded={tool === 'contractors'} onClick={() => setTool(tool === 'contractors' ? null : 'contractors')}>{tool === 'contractors' ? 'Close Contractors' : 'Contractor relationships'}</DsButton>}</div></div>
    {tool === 'add' && <section aria-label="Add Connection" className="portal-business-section"><h2 className="portal-business-heading ds-label">Add Connection</h2><div className="portal-business-body space-y-4"><div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"><DsField label="Business name" hint="Only opted-in public business identities appear. Exact email and phone search remain disabled by the current privacy gate.">{p => <DsInput {...p} value={value} maxLength={254} onChange={e => { setValue(e.target.value); setSearched(false); }} />}</DsField><DsButton variant="secondary" disabled={busy || value.trim().length < 2} onClick={() => void findBusinesses()}>Search directory</DsButton></div>{searched && !results.length && <p className="ds-support" role="status">No matching opted-in businesses. Check the public business name; disconnected private accounts are never revealed.</p>}<RecordTable tableId={`connection-directory-${admin ? 'admin' : 'account'}`} rows={results} rowKey={r => r.workspace_id} empty={searched ? 'No matching businesses.' : 'Search the directory to add a connection.'} columns={[
      { id: 'name', label: 'Name', width: 300, minWidth: 240, wrap: true, render: r => <BusinessName id={r.workspace_id} name={r.business_name} accountType={r.business_type} /> },
      { id: 'category', label: 'Category', width: 160, minWidth: 130, render: r => connectionCategory(r.business_type) },
      { id: 'status', label: 'Status', width: 150, minWidth: 130, render: () => <StatusPill status="Not connected" /> },
      { id: 'action', label: 'Action', width: 190, minWidth: 170, wrap: true, render: r => <DsButton size="sm" disabled={busy || !canManage} onClick={() => setConfirm({ label: `Request a connection with ${r.business_name}? The business must accept before it becomes Connected. No email is sent.`, run: () => admin ? adminAction('request', undefined, r.workspace_id) : request({ data: { workspaceId, targetId: r.workspace_id, confirmed: true } }) })}>Request connection</DsButton> },
    ]} /></div></section>}
    {tool === 'contractors' && provider && !admin && <section aria-label="Contractor relationships"><ContractorNetwork /></section>}
    <PortalTabbedLayout label="Connections sections" queryKey="view" value={view} onChange={setView} options={[{ value: 'connections', label: 'My Connections' }, { value: 'requests', label: 'Requests', badge: incoming.filter(i => i.status === 'pending').length }]}>
      {view === 'connections' ? (() => { const other = (c: ConnectionRecord) => c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a; const columns: RecordColumn<ConnectionRecord>[] = [
        { id: 'name', label: 'Name', width: 300, minWidth: 240, wrap: true, render: c => { const other = c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a; const shared = sharing.forConnection(c.id); return <div className="min-w-0"><BusinessName id={other} name={name(other)} accountType={type(other)} />{c.active && !admin && <p className="ds-caption mt-1 break-words" data-shared-contact>{shared.theirEmail || shared.theirPhone ? <>Shared with you: {[shared.theirEmail, shared.theirPhone].filter(Boolean).join(' · ')}</> : 'No contact details shared with you'}</p>}</div>; } },
        { id: 'category', label: 'Category', width: 160, minWidth: 130, render: c => connectionCategory(type(c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a)) },
        { id: 'status', label: 'Status / sharing', width: 210, minWidth: 190, wrap: true, render: c => { const mine = sharing.forConnection(c.id); return <div className="grid min-w-0 gap-2"><div><StatusPill status={c.active ? 'Connected' : 'Disconnected'} /></div>{c.active && !admin && <div className="grid gap-1.5" role="group" aria-label={`Contact sharing with ${name(c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a)}`}><ShareSwitch label="Share my email" checked={mine.shareEmail} disabled={sharing.busy || !canManage} onChange={v => void sharing.setConnection(c.id, v, mine.sharePhone)} /><ShareSwitch label="Share my phone" checked={mine.sharePhone} disabled={sharing.busy || !canManage} onChange={v => void sharing.setConnection(c.id, mine.shareEmail, v)} /></div>}</div>; } },
        { id: 'action', label: 'Action', width: 350, minWidth: 280, wrap: true, render: c => { const other = c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a; return c.active ? <div className="flex flex-wrap items-center gap-x-2 gap-y-2">{!admin && <DsButton size="sm" variant="secondary" disabled={busy} onClick={() => void openMessage(c.id)}>Message</DsButton>}{!admin && !provider && type(other) === 'provider' && (data?.preferences?.preferred_provider_id === other ? <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: 'Remove this usual provider? Existing trips and the accepted connection stay unchanged.', run: () => preference({ data: { workspaceId, kind: 'preferred', targetId: null, name: '', confirmed: true, source: 'settings' } }) })}>Remove usual provider</DsButton> : <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: `Make ${name(other)} your usual provider? This does not assign trips or share records.`, run: () => preference({ data: { workspaceId, kind: 'preferred', targetId: other, name: '', confirmed: true, source: 'settings' } }) })}>Set usual provider</DsButton>)}{canManage && <DsButton size="sm" variant="secondary" data-connection-disconnect disabled={busy} onClick={() => setConfirm({ label: `Disconnect from ${name(other)}? Historical records and conversations remain unchanged.`, run: () => admin ? adminAction('disconnect', c.id) : remove({ data: { workspaceId, connectionId: c.id, confirmed: true } }) })}>Disconnect</DsButton>}</div> : <span className="ds-caption">History retained</span>; } },
      ];
        return <SplitView<ConnectionRecord> label="My connections" rows={connections} rowKey={c => c.id} empty="No business connections yet."
          item={c => ({ title: name(other(c)), pill: <StatusPill status={c.active ? 'Connected' : 'Disconnected'} />, sub: connectionCategory(type(other(c))) })}
          detail={c => { const shared = sharing.forConnection(c.id); return <>
            <SplitProfile name={name(other(c))} title={<BusinessName id={other(c)} name={name(other(c))} accountType={type(other(c))} />} sub={connectionCategory(type(other(c)))} pill={<StatusPill status={c.active ? 'Connected' : 'Disconnected'} />} />
            {c.active && !admin && <SplitGroup title="Shared with you"><SplitFacts items={[['Shared phone', shared.theirPhone || 'Private'], ['Shared email', shared.theirEmail || 'Private']]} /></SplitGroup>}
            <SplitGroup title={c.active && !admin ? 'Status and your sharing' : 'Status'}>{columns[2]!.render(c)}</SplitGroup>
            <SplitActions>{columns[3]!.render(c)}</SplitActions>
          </>; }} />; })() : <div className="space-y-3"><SegTabs label="Connection requests" value={requestView} onChange={setRequestView} options={[{ value: 'incoming', label: `Incoming (${incoming.length})` }, { value: 'outgoing', label: `Outgoing (${outgoing.length})` }]} />{(() => { const target = (i: Invitation) => requestView === 'incoming' ? i.inviter_workspace_id : i.recipient_workspace_id; const title = (i: Invitation) => target(i) ? name(target(i)) : `Invited ${i.intended_type}`; const columns: RecordColumn<Invitation>[] = [
        { id: 'name', label: 'Name', width: 300, minWidth: 240, wrap: true, render: i => { const target = requestView === 'incoming' ? i.inviter_workspace_id : i.recipient_workspace_id; return target ? <BusinessName id={target} name={name(target)} accountType={type(target)} /> : <span className="ds-label">Invited {i.intended_type}</span>; } },
        { id: 'category', label: 'Category', width: 160, minWidth: 130, render: i => connectionCategory((requestView === 'incoming' ? type(i.inviter_workspace_id) : type(i.recipient_workspace_id)) ?? i.intended_type) },
        { id: 'status', label: 'Status', width: 170, minWidth: 140, wrap: true, render: i => <div><StatusPill status={i.status} /><p className="ds-caption mt-1">{i.mfn_id} · email {i.delivery_status.replaceAll('_', ' ')}</p></div> },
        { id: 'action', label: 'Action', width: 280, minWidth: 220, wrap: true, render: i => <div className="flex flex-wrap gap-2">{requestView === 'incoming' && i.status === 'pending' && canManage && <><DsButton size="sm" disabled={busy} onClick={() => respond(i.id, 'accept')}>Accept</DsButton><DsButton size="sm" variant="ghost" disabled={busy} onClick={() => respond(i.id, 'decline')}>Decline</DsButton></>}{requestView === 'outgoing' && i.status === 'pending' && canManage && <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm({ label: 'Withdraw this outgoing request? Its acceptance link will stop working.', run: () => admin ? adminAction('cancel', i.id) : invite({ data: { workspaceId, action: 'cancel', invitationId: i.id, confirmed: true } }) })}>Withdraw</DsButton>}{!admin && requestView === 'outgoing' && ['pending', 'expired'].includes(i.status) && <DsButton size="sm" variant="secondary" disabled={busy || preview.active} onClick={() => setConfirm({ label: 'Resend with a new seven-day invitation? The old link will stop working.', run: async () => { const r = await invite({ data: { workspaceId, action: 'resend', invitationId: i.id, confirmed: true } }); if (!r.ok) throw new Error(r.error ?? 'Invitation not delivered.'); } })}>Resend</DsButton>}</div> },
      ];
        return <SplitView<Invitation> key={requestView} label={`${requestView === 'incoming' ? 'Incoming' : 'Outgoing'} requests`} rows={requestRows} rowKey={i => i.id} empty={`No ${requestView} requests.`}
          item={i => ({ title: title(i), pill: <StatusPill status={i.status} />, sub: `${connectionCategory(type(target(i)) ?? i.intended_type)} · ${i.mfn_id}` })}
          detail={i => <>
            <SplitProfile name={title(i)} title={columns[0]!.render(i)} sub={`${requestView === 'incoming' ? 'Incoming request' : 'Outgoing request'} · ${connectionCategory(type(target(i)) ?? i.intended_type)}`} />
            <SplitGroup title="Request status"><SplitFacts items={[['Status', <StatusPill status={i.status} />], ['Request ID', <span className="font-mono">{i.mfn_id}</span>], ['Email', i.delivery_status.replaceAll('_', ' ')]]} /></SplitGroup>
            <SplitGroup title="Shared information"><p className="ds-body">Contact details stay private until the request is accepted. No membership, trip, medical or financial access is granted.</p></SplitGroup>
            <SplitActions>{columns[3]!.render(i)}</SplitActions>
          </>} />; })()}</div>}
    </PortalTabbedLayout>
    {confirm && <section role="region" aria-label="Confirm connection change" className="portal-business-section"><h2 className="portal-business-heading ds-label">Confirm connection change</h2><div className="portal-business-body"><p className="ds-body">{confirm.label}</p><div className="mt-3 flex flex-wrap gap-2"><DsButton disabled={busy} onClick={() => void perform(confirm.run)}>{busy ? 'Working…' : 'Confirm'}</DsButton><DsButton variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>Keep as is</DsButton></div></div></section>}
    {q.isLoading && !preview.active && <p role="status" className="ds-support">Loading connections…</p>}{q.isError && !preview.active && <p role="alert" className="ds-support text-ds-error">Connections are unavailable. Your existing records have not changed.</p>}
  </div>;
}
