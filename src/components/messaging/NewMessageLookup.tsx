import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { PenSquare } from 'lucide-react';
import { DsButton } from '@/components/ds/controls';
import { previewBlocked } from '@/components/portal/preview-data';
import { findMessageRecipients, startConnectedConversation } from '@/lib/workspace-messages.functions';

type Match = { workspaceId: string; name: string; mfnId: string | null };

/** Compact To-field lookup limited server-side to active accepted connections. */
type Local = { key: string; name: string; detail?: string };
export function NewMessageLookup({ workspaceId, demo, onOpen, recipients = [], localOnly = false, onPick }: { workspaceId: string | null; demo: boolean; onOpen: (conversationId: string) => void; /** Already-authorized recipients from the inbox (eligible drivers, or a driver's own providers). */ recipients?: Local[]; localOnly?: boolean; onPick?: (key: string) => void }) {
  const find = useServerFn(findMessageRecipients);
  const start = useServerFn(startConnectedConversation);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function search(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (localOnly) return;
    if (demo) return previewBlocked();
    if (!workspaceId || q.trim().length < 2) return;
    setBusy(true);
    try { setMatches(await find({ data: { workspaceId, query: q } })); } catch { setError('Search failed. Please try again.'); } finally { setBusy(false); }
  }
  async function choose(m: Match) {
    if (!workspaceId || busy) return;
    setBusy(true); setError('');
    try { const r = await start({ data: { senderWorkspaceId: workspaceId, targetWorkspaceId: m.workspaceId } }); onOpen(r.conversationId); setOpen(false); setQ(''); setMatches(null); }
    catch (err: any) { setError(err?.message ?? 'Could not open that conversation.'); } finally { setBusy(false); }
  }
  const term = q.trim().toLowerCase();
  const local = recipients.filter(r => localOnly ? !term || r.name.toLowerCase().includes(term) : term.length >= 2 && r.name.toLowerCase().includes(term));
  const close = () => { setOpen(false); setQ(''); setMatches(null); setError(''); };
  if (!open) return <DsButton size="sm" onClick={() => setOpen(true)}><PenSquare className="size-4" aria-hidden />New Message</DsButton>;
  return <div className="space-y-2 rounded-ds-sm border border-ds-border p-2">
    <form onSubmit={search} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
      <label className="min-w-0"><span className="ds-label">To</span>
        <input value={q} onChange={e => { setQ(e.target.value); setMatches(null); }} maxLength={120} placeholder={localOnly ? 'Connected provider name' : 'Name, business, email or phone'} className="portal-input w-full" /></label>
      {!localOnly && <DsButton size="sm" type="submit" disabled={busy || q.trim().length < 2}>Search</DsButton>}
    </form>
    {!!local.length && <ul aria-label="Connected recipients" className="divide-y divide-ds-border">{local.map(r => <li key={r.key}><DsButton variant="ghost" className="h-auto w-full justify-start px-2 py-1.5 text-left" disabled={busy} onClick={() => { onPick?.(r.key); close(); }}><span className="min-w-0"><span className="ds-body block truncate font-semibold">{r.name}</span>{r.detail && <span className="ds-support">{r.detail}</span>}</span></DsButton></li>)}</ul>}
    {localOnly && !local.length && <p role="status" className="ds-support">No active connected provider matches.</p>}
    {matches?.length === 0 && !local.length && <p role="status" className="ds-support">No active connection matches. Only accepted, active connections can be messaged.</p>}
    {!!matches?.length && <ul aria-label="Matching connections" className="divide-y divide-ds-border">
      {matches.map(m => <li key={m.workspaceId}><DsButton variant="ghost" className="h-auto w-full justify-start px-2 py-1.5 text-left" disabled={busy} onClick={() => choose(m)}>
        <span className="min-w-0"><span className="ds-body block truncate font-semibold">{m.name}</span>{m.mfnId && <span className="ds-support font-mono">{m.mfnId}</span>}</span></DsButton></li>)}
    </ul>}
    {error && <p role="alert" className="ds-support text-ds-error">{error}</p>}
    <DsButton size="sm" variant="ghost" onClick={close}>Cancel</DsButton>
  </div>;
}
