import { useRouteContext } from '@tanstack/react-router';
import { ConnectionsPanel } from '@/components/portal/ConnectionsPanel';
import '@/components/portal/SplitView.css';
import { NotificationIndicator } from '@/components/portal/NotificationIndicator';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { ThreadRelationship, useConnectionState } from './ThreadRelationship';
import { downloadCsv } from '@/components/portal/SplitView';
import { Archive, ArchiveRestore, Send, Search, X } from 'lucide-react';
import { NewMessageLookup } from './NewMessageLookup';
import { DsButton, DsSelect } from '@/components/ds/controls';
import {
  listMyMessagingWorkspaces, listConversations, getConversation, sendMessage, markAccessibleConversationsRead, archiveConversation,
  listAdminConversations, getAdminConversation, adminSendMessage, adminArchiveConversation, startConnectedConversation,
  type ConversationRow, type MessageRow,
} from '@/lib/workspace-messages.functions';
import { listMessagingRecipients } from '@/lib/categorized-messaging.functions';
import { getDriverConversation, listDriverMessaging, markDriverConversationRead, openDriverConversation, sendDriverMessage } from '@/lib/driver-messaging.functions';
import { MESSAGE_CATEGORIES, messageCategoryLabel, type MessagingRecipient } from '@/lib/categorized-messaging';
import { usePortalPreview, previewBlocked } from '@/components/portal/preview-data';
import { previewConversations, previewDriverConversations, PREVIEW_SELF_WORKSPACE } from '@/components/messaging/preview-conversations';

const NOTICE = 'Safety: do not include diagnoses, unnecessary health details, payment credentials or sensitive documents in ordinary messages.';
const driverId = (id: string | null) => id?.startsWith('driver:') ? id.slice(7) : null;

type Props = {
  mode: 'portal' | 'admin'; workspaceId?: string; readOnly?: boolean; driverMode?: boolean;
  initialConversationId?: string | null; initialTargetWorkspaceId?: string; initialDriverId?: string;
  onConversationChange?: (id: string | null) => void;
};

export function WorkspaceMessaging({ mode, workspaceId, readOnly, driverMode = false, initialConversationId, initialTargetWorkspaceId, initialDriverId, onConversationChange }: Props) {
  const qc = useQueryClient();
  const { access } = useRouteContext({ strict: false }) as { access?: { portalKind?: string; primary?: { id?: string } } };
  const [connectionsOpen, setConnectionsOpen] = useState(false), [listPage, setListPage] = useState(0), [unreadOnly, setUnreadOnly] = useState(false);
  const listMine = useServerFn(listMyMessagingWorkspaces), listMineConvos = useServerFn(listConversations), getConvo = useServerFn(getConversation);
  const send = useServerFn(sendMessage), markReadFn = useServerFn(markAccessibleConversationsRead), archiveFn = useServerFn(archiveConversation);
  const listAdminConvos = useServerFn(listAdminConversations), getAdminConvo = useServerFn(getAdminConversation), sendAdmin = useServerFn(adminSendMessage), archiveAdmin = useServerFn(adminArchiveConversation);
  const listRecipients = useServerFn(listMessagingRecipients), listDrivers = useServerFn(listDriverMessaging), openDriver = useServerFn(openDriverConversation);
  const getDriver = useServerFn(getDriverConversation), sendDriver = useServerFn(sendDriverMessage), readDriver = useServerFn(markDriverConversationRead), startBusiness = useServerFn(startConnectedConversation);
  const [showArchived, setShowArchived] = useState(false), [selected, setSelected] = useState<string | null>(initialConversationId ?? null);
  const [draft, setDraft] = useState(''), [search, setSearch] = useState(''), [category, setCategory] = useState('all');
  const [sending, setSending] = useState(false), [sendError, setSendError] = useState(''), [opening, setOpening] = useState(false), [reading, setReading] = useState(false);
  const retryClient = useRef<string | null>(null), openedInitial = useRef(false);
  const preview = usePortalPreview();
  const demo = preview.active ? (driverMode ? previewDriverConversations() : previewConversations(preview.kind)) : driverMode && readOnly ? previewDriverConversations() : null;

  useEffect(() => { onConversationChange?.(selected); }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const wsQuery = useQuery({ queryKey: ['messaging-workspaces'], queryFn: () => listMine(), enabled: !demo && mode === 'portal' && !driverMode && !workspaceId });
  const effectiveWorkspaceId = demo ? (driverMode ? 'driver-self' : PREVIEW_SELF_WORKSPACE) : driverMode ? null : workspaceId ?? wsQuery.data?.[0]?.id ?? null;
  const convosQuery = useQuery({
    queryKey: ['workspace-conversations', mode, effectiveWorkspaceId, showArchived],
    queryFn: () => mode === 'admin' ? listAdminConvos() : listMineConvos({ data: { workspaceId: effectiveWorkspaceId as string, includeArchived: showArchived } }),
    enabled: !demo && !driverMode && (mode === 'admin' || !!effectiveWorkspaceId),
  });
  const recipientsQuery = useQuery({
    queryKey: ['messaging-recipients', driverMode ? 'driver' : effectiveWorkspaceId],
    queryFn: async (): Promise<MessagingRecipient[]> => driverMode ? ((await listDrivers({ data: { workspaceId: null } })) ?? []).filter(r => r.can_send).map(r => ({ key: `driver:${r.workspace_id}:${r.driver_id}`, kind: 'driver', targetWorkspaceId: r.workspace_id, driverId: r.driver_id, name: r.other_name, category: r.category })) : listRecipients({ data: { workspaceId: effectiveWorkspaceId as string } }),
    enabled: !demo && mode === 'portal' && (driverMode || !!effectiveWorkspaceId),
  });
  const driversQuery = useQuery({
    queryKey: ['driver-messaging', driverMode ? 'driver' : effectiveWorkspaceId],
    queryFn: () => listDrivers({ data: { workspaceId: driverMode ? null : effectiveWorkspaceId as string } }),
    enabled: !demo && mode === 'portal' && (driverMode || !!effectiveWorkspaceId),
  });

  const demoRecipients: MessagingRecipient[] = driverMode ? [
    { key: 'demo-w2', kind: 'driver', targetWorkspaceId: 'demo-provider-w2', driverId: 'demo-driver-w2', name: 'Gulf Coast Transport (Demo)', category: 'providers' },
    { key: 'demo-w9', kind: 'driver', targetWorkspaceId: 'demo-provider-w9', driverId: 'demo-driver-w9', name: 'Sunshine Rides (Demo)', category: 'contractors' },
  ] : preview.kind === 'provider' ? [
    { key: 'demo-business-new', kind: 'business', targetWorkspaceId: 'demo-business-new', name: 'Sunshine Coast Transport (Demo)', category: 'providers' },
    { key: 'demo-w2-new', kind: 'driver', targetWorkspaceId: PREVIEW_SELF_WORKSPACE, driverId: 'demo-driver-w2', name: 'Jordan Employee (Demo)', category: 'employees_w2' },
    { key: 'demo-w9-new', kind: 'driver', targetWorkspaceId: PREVIEW_SELF_WORKSPACE, driverId: 'demo-driver-w9', name: 'Alex Contractor (Demo)', category: 'contractors' },
  ] : [{ key: 'demo-business-new', kind: 'business', targetWorkspaceId: 'demo-business-new', name: 'Sunshine Coast Transport (Demo)', category: 'providers' }];

  const allConversations = useMemo(() => {
    const rows = (demo ? demo.map(d => d.convo) : driverMode ? [] : convosQuery.data ?? []) as ConversationRow[];
    const actualDrivers: ConversationRow[] = (driversQuery.data ?? []).filter(r => r.conversation_id).map(r => ({
      id: `driver:${r.conversation_id}`, otherWorkspaceId: r.workspace_id, otherName: r.other_name, otherMfnId: null,
      lastMessage: r.last_message, lastMessageAt: r.last_message_at, unreadCount: r.unread_count, archived: false, isTest: false,
      category: r.category, canSend: r.can_send, driverId: r.driver_id,
    } satisfies ConversationRow));
    const merged: ConversationRow[] = [...rows, ...actualDrivers];
    for (const r of demo ? demoRecipients : recipientsQuery.data ?? []) {
      if (merged.some(c => c.driverId ? c.driverId === r.driverId && c.otherWorkspaceId === r.targetWorkspaceId : r.kind === 'business' && c.otherWorkspaceId === r.targetWorkspaceId)) continue;
      merged.push({ id: `new:${r.key}`, otherWorkspaceId: r.targetWorkspaceId, otherName: r.name, otherMfnId: null, lastMessage: null, lastMessageAt: null, unreadCount: 0, archived: false, isTest: !!demo, category: r.category, canSend: true, driverId: r.driverId, pending: true });
    }
    return merged;
  }, [demo, convosQuery.data, driversQuery.data, recipientsQuery.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => new Map(MESSAGE_CATEGORIES.map(c => [c.value, allConversations.filter(r => r.category === c.value).length])), [allConversations]);
  const baseConversations = useMemo(() => {
    const visible = showArchived || mode === 'admin' ? allConversations : allConversations.filter(r => !r.archived);
    return visible.filter(r => (category === 'all' || r.category === category) && [r.otherName, r.otherMfnId, r.lastSenderName, r.lastMessage].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  }, [allConversations, showArchived, mode, search, category]);
  const conversations = unreadOnly ? baseConversations.filter(c => c.unreadCount > 0) : baseConversations;
  const providerConnections = mode === 'portal' && !driverMode && (preview.active ? preview.kind === 'provider' : access?.portalKind === 'provider');
  const rel = useConnectionState(preview.active ? 'preview-ws' : access?.primary?.id ?? effectiveWorkspaceId ?? '', providerConnections);
  const pageIndex = Math.min(listPage, Math.max(0, Math.ceil(conversations.length / 5) - 1));
  const shownConversations = providerConnections ? conversations.slice(pageIndex * 5, pageIndex * 5 + 5) : conversations;
  const listReady = !!demo || !(convosQuery.isLoading || recipientsQuery.isLoading || driversQuery.isLoading);
  // A conversation the user explicitly opened (new recipient, lookup, deep link) stays open until the list catches up; it is never swapped for another thread.
  const pinned = useRef<string | null>(initialConversationId ?? null);
  const openId = (id: string) => { pinned.current = id; setSelected(id); };
  useEffect(() => {
    if (!providerConnections || !listReady || opening) return;
    const at = selected ? conversations.findIndex(c => c.id === selected) : -1;
    if (at >= 0) { if (pinned.current === selected) pinned.current = null; if (Math.floor(at / 5) !== pageIndex) setListPage(Math.floor(at / 5)); return; }
    if (selected && pinned.current === selected) return;
    if (selected && unreadOnly && baseConversations.some(c => c.id === selected)) return; // just read: keep it open
    const first = shownConversations.find(c => !c.pending);
    if ((first?.id ?? null) !== selected && (first || !allConversations.some(c => c.id === selected))) setSelected(first?.id ?? null);
  }, [conversations, listPage, selected, providerConnections, listReady, opening]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectedRow = allConversations.find(c => c.id === selected);

  async function openRecipient(row: Pick<ConversationRow, 'otherWorkspaceId' | 'driverId'>) {
    if (demo) return previewBlocked();
    setOpening(true); setSendError('');
    try {
      if (row.driverId) {
        const r = await openDriver({ data: { workspaceId: row.otherWorkspaceId, driverId: row.driverId } }); openId(`driver:${r.conversationId}`);
      } else {
        const r = await startBusiness({ data: { senderWorkspaceId: effectiveWorkspaceId as string, targetWorkspaceId: row.otherWorkspaceId } }); openId(r.conversationId);
      }
      await Promise.all([qc.invalidateQueries({ queryKey: ['workspace-conversations'] }), qc.invalidateQueries({ queryKey: ['driver-messaging'] })]);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Conversation unavailable.'); } finally { setOpening(false); }
  }
  useEffect(() => {
    if (openedInitial.current || demo || opening || mode !== 'portal' || (!driverMode && !effectiveWorkspaceId) || (!initialTargetWorkspaceId && !initialDriverId)) return;
    if (initialTargetWorkspaceId && initialDriverId) { openedInitial.current = true; void openRecipient({ otherWorkspaceId: initialTargetWorkspaceId, driverId: initialDriverId }); }
    else if (initialTargetWorkspaceId) { openedInitial.current = true; void openRecipient({ otherWorkspaceId: initialTargetWorkspaceId }); }
  }, [initialTargetWorkspaceId, initialDriverId, effectiveWorkspaceId, demo, mode, driverMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const threadQuery = useQuery({
    queryKey: ['workspace-conversation', mode, effectiveWorkspaceId, selected],
    queryFn: (): any => {
      const did = driverId(selected);
      if (did) return getDriver({ data: { workspaceId: driverMode ? null : effectiveWorkspaceId as string, conversationId: did } });
      if (mode === 'admin') return getAdminConvo({ data: { conversationId: selected as string } });
      return getConvo({ data: { workspaceId: effectiveWorkspaceId as string, conversationId: selected as string } });
    },
    enabled: !demo && !!selected && !selected?.startsWith('new:') && (mode === 'admin' || driverMode || !!effectiveWorkspaceId),
  });

  async function onRead(ids?: string[]) {
    if (demo) return previewBlocked();
    setReading(true);
    try {
      if (ids) {
        const did = driverId(ids[0] ?? null);
        if (did) await readDriver({ data: { conversationId: did } }); else await markReadFn({ data: { ids } });
      } else {
        // Mark All covers every source this person can read; one failed source never blocks the other.
        const unread = allConversations.filter(c => c.unreadCount > 0 && !c.pending);
        const jobs: Promise<unknown>[] = unread.flatMap(c => { const did = driverId(c.id); return did ? [readDriver({ data: { conversationId: did } })] : []; });
        if (!driverMode && unread.some(c => !driverId(c.id))) jobs.push(markReadFn({ data: {} }));
        const results = await Promise.allSettled(jobs);
        if (results.some(r => r.status === 'rejected')) throw new Error('partial');
      }
      await Promise.all([qc.invalidateQueries({ queryKey: ['workspace-conversations'] }), qc.invalidateQueries({ queryKey: ['driver-messaging'] }), qc.invalidateQueries({ queryKey: ['messaging-unread'] }), qc.invalidateQueries({ queryKey: ['workspace-conversation'] })]);
      toast.success('Marked as read.');
    } catch { await Promise.all([qc.invalidateQueries({ queryKey: ['workspace-conversations'] }), qc.invalidateQueries({ queryKey: ['driver-messaging'] }), qc.invalidateQueries({ queryKey: ['messaging-unread'] })]); toast.error('Some conversations could not be marked read. Please try again.'); } finally { setReading(false); }
  }
  async function onSend() {
    const body = draft.trim(); if (!body || !selected || sending || selectedRow?.canSend === false) return;
    if (demo) return previewBlocked();
    setSending(true); setSendError('');
    try {
      const did = driverId(selected);
      if (did) {
        retryClient.current ??= crypto.randomUUID();
        await sendDriver({ data: { workspaceId: driverMode ? null : effectiveWorkspaceId as string, conversationId: did, body, clientId: retryClient.current } });
      } else if (mode === 'admin') {
        if (!effectiveWorkspaceId) throw new Error('Choose a workspace to send as.');
        await sendAdmin({ data: { conversationId: selected, senderWorkspaceId: effectiveWorkspaceId, body } });
      } else await send({ data: { workspaceId: effectiveWorkspaceId as string, conversationId: selected, body } });
      setDraft(''); retryClient.current = null;
      await Promise.all([qc.invalidateQueries({ queryKey: ['workspace-conversation'] }), qc.invalidateQueries({ queryKey: ['workspace-conversations'] }), qc.invalidateQueries({ queryKey: ['driver-messaging'] })]);
    } catch (e) { setSendError(e instanceof Error ? e.message : 'Could not send that message.'); } finally { setSending(false); }
  }
  async function onToggleArchive(archived: boolean) {
    if (!selected || driverId(selected)) return; if (demo) return previewBlocked();
    try {
      if (mode === 'admin') await archiveAdmin({ data: { conversationId: selected, archived } });
      else await archiveFn({ data: { workspaceId: effectiveWorkspaceId as string, conversationId: selected, archived } });
      await Promise.all([qc.invalidateQueries({ queryKey: ['workspace-conversation'] }), qc.invalidateQueries({ queryKey: ['workspace-conversations'] })]); toast.success(archived ? 'Conversation archived.' : 'Conversation restored.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not update that conversation.'); }
  }

  const demoThread = demo?.find(d => d.convo.id === selected), thread: any = demoThread ? { ok: true, conversation: demoThread.convo, messages: demoThread.messages } : threadQuery.data?.ok ? threadQuery.data : null;
  const canCompose = !readOnly && !selectedRow?.pending && selectedRow?.canSend !== false && thread?.conversation.canSend !== false && (driverMode || !!effectiveWorkspaceId) && (mode === 'portal' ? !thread?.conversation.archived : true);

  const lookup = mode === 'portal' && !readOnly && <NewMessageLookup workspaceId={effectiveWorkspaceId} demo={!!demo} localOnly={driverMode} recipients={allConversations.filter(c => c.canSend !== false && (driverMode || !!c.driverId)).map(c => ({ key: c.id, name: c.otherName, detail: messageCategoryLabel(c.category) }))} onPick={key => { const row = allConversations.find(c => c.id === key); if (row) { if (row.pending) void openRecipient(row); else setSelected(row.id); } }} onOpen={id => { openId(id); qc.invalidateQueries({ queryKey: ['workspace-conversations'] }); }} />;
  const listStates = <>
          {!demo && (convosQuery.isLoading || recipientsQuery.isLoading || driversQuery.isLoading) && <p className='ds-support p-3'>Loading…</p>}
          {(wsQuery.isError || convosQuery.isError || recipientsQuery.isError) && <p role='alert' className='ds-support p-3 text-ds-error'>{driverMode ? 'Connected providers could not load. Please try again.' : 'Business conversations could not load. Please try again.'}</p>}
          {driversQuery.isError && <p role='alert' className='ds-support p-3 text-ds-error'>Driver conversations are unavailable right now, so their unread counts are not included. {driverMode ? '' : 'Other conversations are shown below.'}</p>}
          {(demo || (!convosQuery.isLoading && !recipientsQuery.isLoading && !driversQuery.isLoading)) && conversations.length === 0 && !(convosQuery.isError || recipientsQuery.isError || driversQuery.isError) && <p className='ds-support p-3'>{search || category !== 'all' ? 'No recipients match this view.' : 'No active connections yet.'}</p>}
  </>;
  const threadPane = <>
        {!selected && <div className='grid h-full min-h-[16rem] place-content-center p-6 text-center'><p className='ds-subheading text-ds-primary'>Select a conversation</p><p className='ds-support mt-1'>Connected accounts and eligible drivers appear here, even before the first message.</p></div>}
        {selected && !demo && threadQuery.isLoading && <p className='ds-support p-4'>Loading…</p>}{selected && threadQuery.isError && <p role='alert' className='ds-support p-4 text-ds-error'>This conversation could not load. Please try again.</p>}
        {selected && thread && <div className='flex h-full flex-col'>
          <div className='psv-thread-head grid min-w-0 items-center gap-2 border-b border-ds-border bg-ds-sky px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]'><div className='min-w-0 basis-full md:flex-1 md:basis-auto'>{!providerConnections && <DsButton variant='ghost' onClick={() => setSelected(null)} className='mb-2 md:hidden'>← Back to conversations</DsButton>}<h3 className='ds-body break-words font-bold text-ds-primary'>{thread.conversation.otherName}</h3><p className='ds-caption'>{messageCategoryLabel(thread.conversation.category ?? selectedRow?.category)}</p>{thread.conversation.otherMfnId && <p className='ds-support font-mono'>{thread.conversation.otherMfnId}</p>}</div>
            {selectedRow?.unreadCount ? <DsButton size='sm' variant='secondary' disabled={reading} onClick={() => selected && onRead([selected])}>Mark as read</DsButton> : null}
            {!readOnly && !driverId(selected) && <DsButton variant='ghost' onClick={() => onToggleArchive(!thread.conversation.archived)} className='shrink-0'>{thread.conversation.archived ? <><ArchiveRestore className='size-3.5' /> Restore</> : <><Archive className='size-3.5' /> Archive</>}</DsButton>}
            {!providerConnections && <DsButton variant='ghost' onClick={() => setSelected(null)} className='hidden shrink-0 md:inline-flex'><X className='size-3.5' aria-hidden /> Close</DsButton>}
          </div>
          {providerConnections && selectedRow && !selectedRow.driverId && <ThreadRelationship rel={rel} otherId={selectedRow.otherWorkspaceId} />}<div className='max-h-[32rem] min-h-[16rem] flex-1 space-y-3 overflow-y-auto px-4 py-3'>{thread.messages.length === 0 && <p className='ds-support'>No messages yet.</p>}{thread.messages.map((m: MessageRow) => { const mine = driverMode ? m.senderWorkspaceId === 'driver-self' : mode === 'portal' && m.senderWorkspaceId === effectiveWorkspaceId; return <div key={m.id} className={`psv-bubble max-w-[32rem] rounded-ds-sm px-3 py-2 ${mine ? 'psv-mine ml-auto bg-ds-sky' : 'bg-ds-bg'}`}><p className='ds-support font-semibold'>{m.senderFirstName ?? 'Team member'}</p><p className='ds-body whitespace-pre-wrap break-words'>{m.body}</p><p className='ds-support mt-1 text-ds-on-bg/50'>{new Date(m.createdAt).toLocaleString()}</p></div>; })}</div>
          {canCompose && <div className='border-t border-ds-border p-3'><p className='ds-caption mb-2 border-l-2 border-ds-primary bg-ds-sky px-2 py-1 text-ds-primary'>{NOTICE}</p><label htmlFor='wm-reply' className='sr-only'>Reply message</label><div className='grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2'><textarea id='wm-reply' value={draft} onChange={e => { setDraft(e.target.value.slice(0, 2000)); setSendError(''); retryClient.current = null; }} maxLength={2000} rows={2} placeholder='Write a reply…' aria-describedby={sendError ? 'wm-err' : undefined} className='portal-input min-w-0 min-h-[3rem] resize-y' /><DsButton onClick={onSend} disabled={!draft.trim() || sending} className='shrink-0'><Send className='size-4' aria-hidden />{sending ? 'Sending…' : 'Send'}</DsButton></div>{sendError && <p id='wm-err' role='alert' className='ds-support mt-1 text-ds-error'>{sendError}</p>}<p className='ds-support mt-1 text-right text-ds-on-bg/50'>{draft.length}/2000</p></div>}
          {selectedRow?.canSend === false && <p className='ds-support border-t border-ds-border bg-ds-surface-muted px-4 py-2'>This connection has ended. History remains available to its participants; sending is off for both sides.</p>}
          {mode === 'admin' && !effectiveWorkspaceId && !readOnly && <p className='ds-support p-3'>Reply unavailable — no authorized sender workspace selected.</p>}{readOnly && <p className='ds-support border-t border-ds-border bg-ds-surface-muted px-4 py-2 text-ds-text-2'>Read-only access — replies are turned off for your role.</p>}{demo && <p className='ds-support border-t border-ds-border bg-ds-surface-muted px-4 py-2'>Demo conversation — preview only. Nothing is saved or sent.</p>}{thread.conversation.archived && mode === 'portal' && !readOnly && <p className='ds-support border-t border-ds-border px-4 py-2 text-ds-on-bg/60'>This conversation is archived. Restore it to send a new message.</p>}
        </div>}
        {selected && !demo && threadQuery.data && !threadQuery.data.ok && <p className='ds-support p-4'>{threadQuery.data.error}</p>}
  </>;
  const pick = (c: (typeof conversations)[number]) => c.pending ? void openRecipient(c) : setSelected(c.id);
  const day = (v: string | null | undefined) => v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }) : '';
  const exportList = () => preview.active ? void toast('Preview only — no file was created or downloaded.') : downloadCsv('messaging', [['Name', 'Category', 'ID', 'Last message date', 'Unread', 'Last message'], ...conversations.map(c => [c.otherName, messageCategoryLabel(c.category), c.otherMfnId ?? '', c.lastMessageAt ? new Date(c.lastMessageAt).toLocaleDateString('en-US', { timeZone: 'America/New_York' }) : '', c.unreadCount, c.lastMessage ?? ''])]);
  if (providerConnections) return <div className='psv-board psv-messaging' data-split-board={connectionsOpen ? 'requests' : unreadOnly ? 'unread' : 'all'}>
    <div className='psv-bar'><div className='psv-grow'><h2 className='psv-title'>Messaging</h2><p>Messages and connection requests in one inbox.</p></div>{lookup}</div>
    <div className='psv-tabs' role='tablist' aria-label='Messaging sections'>{([['all', 'All', baseConversations.length], ['unread', 'Unread', baseConversations.filter(c => c.unreadCount > 0).length], ['requests', 'Requests', rel.requestCount]] as const).map(([id, label, count]) => <button key={id} type='button' role='tab' data-inbox-tab={id} aria-selected={id === 'requests' ? connectionsOpen : !connectionsOpen && unreadOnly === (id === 'unread')} onClick={() => { setConnectionsOpen(id === 'requests'); setUnreadOnly(id === 'unread'); setListPage(0); if (id !== 'requests') setSelected(null); }}>{label}{count != null && <span className='psv-count'>{count}</span>}</button>)}</div>
    {demo && <p role='status' className='ds-label mt-3 rounded-ds-sm ds-status-blue px-3 py-2 uppercase'>Preview mode — demo data. Preview only — no information was saved or sent.</p>}
    {connectionsOpen ? <ConnectionsPanel workspaceId={preview.active ? 'preview-ws' : access?.primary?.id ?? effectiveWorkspaceId ?? ''} provider requestsOnly /> : <div className='psv-panel'>
      <div className='psv-tools' role='toolbar' aria-label='Conversation tools'>
        <input type='search' aria-label='Search messages' placeholder='Search messages' value={search} onChange={e => { setSearch(e.target.value); setListPage(0); }} />
        <select aria-label='Filter conversations' value={category} onChange={e => { setCategory(e.target.value); setSelected(null); setListPage(0); }}><option value='all'>All contacts</option>{MESSAGE_CATEGORIES.filter(c => (counts.get(c.value) ?? 0) > 0).map(c => <option key={c.value} value={c.value}>{c.label} ({counts.get(c.value)})</option>)}</select>
        <label className='psv-check'><input type='checkbox' checked={showArchived} onChange={e => setShowArchived(e.target.checked)} /> Archived</label>
        <span className='psv-grow' />
        <button type='button' className='psv-btn psv-small' disabled={reading || !!readOnly || !allConversations.some(c => c.unreadCount > 0)} onClick={() => onRead()}>Mark all as read</button>
        <button type='button' className='psv-btn psv-small' data-export-list disabled={!conversations.length} onClick={exportList}>Download CSV</button>
      </div>
      <div className='psv' data-split-view>
        <div className='psv-side'><div className='psv-list' role='group' aria-label='Conversation list'>
          {listStates}
          {shownConversations.map(c => <button type='button' key={c.id} className='psv-pick' data-split-pick={c.id} aria-current={selected === c.id ? 'true' : undefined} disabled={opening} onClick={() => pick(c)}>
            <span className='psv-pick-row'><span className='psv-pick-title'>{c.otherName}</span>{c.unreadCount > 0 ? <NotificationIndicator count={c.unreadCount} label='unread messages' /> : <span className='psv-pick-date'>{day(c.lastMessageAt)}</span>}</span>
            <small>{messageCategoryLabel(c.category)}{c.otherMfnId ? ` · ${c.otherMfnId}` : ''}{c.pending ? ' · No messages yet' : c.canSend === false ? ' · Connection ended · read only' : ''}{c.archived ? ' · Archived' : ''}</small>
            {c.lastMessage && <small>{c.lastMessage}</small>}
          </button>)}
        </div><footer className='psv-foot' role='status'>{conversations.length ? `${pageIndex * 5 + 1}–${Math.min((pageIndex + 1) * 5, conversations.length)} of ${conversations.length}` : '0 conversations'}<span className='psv-grow' />{pageIndex > 0 && <button type='button' className='psv-btn psv-small' onClick={() => { setListPage(pageIndex - 1); setSelected(null); }}>‹ Previous</button>}{(pageIndex + 1) * 5 < conversations.length && <button type='button' className='psv-btn psv-small' onClick={() => { setListPage(pageIndex + 1); setSelected(null); }}>Next ›</button>}</footer></div>
        <div className='psv-detail psv-thread' role='region' aria-label='Conversation' data-split-detail={selected ?? ''}>{threadPane}</div>
      </div>
    </div>}
  </div>;
  return <div className='space-y-3'>
    <div hidden={connectionsOpen}>
    {demo && <p role='status' className='ds-label rounded-ds-sm ds-status-blue px-3 py-2 uppercase'>Preview mode — demo data. Preview only — no information was saved or sent.</p>}
    <div className='portal-message-layout grid min-w-0 items-stretch gap-4'>
      <div className={`portal-message-sidebar min-w-0 space-y-2 ${selected && !providerConnections ? '!hidden md:!block' : ''}`}>
        <div className='portal-message-sidebar-head'><h3 className='ds-label uppercase tracking-[0.06em] text-ds-primary'>{providerConnections ? (unreadOnly ? 'Unread' : 'Inbox') : 'Conversations'}</h3>{mode === 'portal' && !driverMode && <label className='ds-support flex items-center gap-1.5'><input type='checkbox' checked={showArchived} onChange={e => setShowArchived(e.target.checked)} /><span>Archived</span></label>}</div>
        <div className='portal-message-toolbar' role='toolbar' aria-label='Conversation tools'>
          {lookup}
          <DsButton size='sm' variant='secondary' disabled={reading || !!readOnly || !allConversations.some(c => c.unreadCount > 0)} onClick={() => onRead()} className='!px-2'>Mark All as Read</DsButton>
          {mode === 'portal' && <DsSelect aria-label='Message category' value={category} onChange={e => { setCategory(e.target.value); setSelected(null); setListPage(0); }}><option value='all'>All categories ({allConversations.length})</option>{MESSAGE_CATEGORIES.filter(c => (counts.get(c.value) ?? 0) > 0).map(c => <option key={c.value} value={c.value}>{c.label} ({counts.get(c.value)})</option>)}</DsSelect>}
        <div className='portal-search'><Search className='size-4' aria-hidden /><input aria-label='Search workspace conversations' placeholder='Search accounts, senders, messages…' value={search} onChange={e => (setSearch(e.target.value), setListPage(0))} className='portal-input w-full' /></div>
        </div>
        <div className='max-h-[36rem] divide-y divide-ds-border overflow-y-auto rounded-ds-sm border border-ds-border'>
          {listStates}
          {shownConversations.map(c => <DsButton variant='ghost' key={c.id} disabled={opening} onClick={() => c.pending ? void openRecipient(c) : setSelected(c.id)} data-active={selected === c.id} className={`psv-msg-pick block h-auto w-full border-b border-ds-border px-3 py-2.5 text-left last:border-b-0 ${selected === c.id ? 'bg-ds-sky' : 'hover:bg-ds-bg'}`}>
            <div className='flex items-center justify-between gap-2'><span className={`ds-body truncate ${c.unreadCount > 0 ? 'font-bold text-ds-primary' : 'font-semibold'}`}>{c.otherName}</span>{c.lastMessageAt && <span className='ds-caption ml-auto shrink-0 text-ds-text-2'>{new Date(c.lastMessageAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</span>}{c.unreadCount > 0 && <NotificationIndicator count={c.unreadCount} label='unread messages' />}</div>
            <p className='ds-caption'>{messageCategoryLabel(c.category)}{c.pending ? ' · No messages yet' : c.canSend === false ? ' · Connection ended · read only' : ''}</p>
            {c.otherMfnId && <p className='ds-support font-mono'>{c.otherMfnId}</p>}{c.lastMessage && <p data-overflow-text className='ds-support mt-0.5 truncate text-ds-on-bg/70'>{c.lastMessage}</p>}{c.archived && <p className='ds-support text-ds-on-bg/50'>Archived</p>}
          </DsButton>)}
        </div>
        {providerConnections && <footer className='psv-foot'>{conversations.length ? `${pageIndex * 5 + 1}–${Math.min((pageIndex + 1) * 5, conversations.length)} of ${conversations.length}` : '0 conversations'}<span className='psv-grow' />{pageIndex > 0 && <DsButton size='sm' onClick={() => {setListPage(pageIndex - 1);setSelected(null);}}>‹ Previous</DsButton>}{(pageIndex + 1) * 5 < conversations.length && <DsButton size='sm' onClick={() => {setListPage(pageIndex + 1);setSelected(null);}}>Next ›</DsButton>}</footer>}
      </div>
      <div className={`portal-message-thread min-w-0 ${selected || providerConnections ? '' : 'hidden md:block'}`}>
        {threadPane}
      </div>
    </div>
    </div>
  </div>;
}
