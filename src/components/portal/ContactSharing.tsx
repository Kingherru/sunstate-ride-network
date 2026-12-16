import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { usePortalPreview } from './preview-data';
import { getConnectionSharing, setConnectionContactSharing, setConnectionSharingDefaults } from '@/lib/connection-sharing.functions';
import type { ConnectionSharing } from '@/lib/connection-sharing.server';

const EMPTY: ConnectionSharing = { defaultEmail: false, defaultPhone: false, connections: [] };

export function ShareSwitch({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (next: boolean) => void }) {
  return <label className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
    <span className="min-w-0"><span className="ds-label block text-ds-primary">{label}</span>{hint && <span className="ds-caption block">{hint}</span>}</span>
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-ds-sm !border-0 !bg-transparent !p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-focus disabled:opacity-60">
      <span aria-hidden className={`relative block h-6 w-11 rounded-full transition-colors ${checked ? 'bg-ds-primary' : 'bg-ds-sky-border'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'left-[1.375rem]' : 'left-0.5'}`} /></span>
    </button>
  </label>;
}

/** One shared reader/writer: each side's own choices plus only what the other side currently shares. Preview keeps changes on screen only. */
export function useConnectionSharing(workspaceId: string | undefined, enabled = true) {
  const preview = usePortalPreview(), qc = useQueryClient();
  const get = useServerFn(getConnectionSharing), saveDefaults = useServerFn(setConnectionSharingDefaults), saveOne = useServerFn(setConnectionContactSharing);
  const [demo, setDemo] = useState<ConnectionSharing>(EMPTY), [busy, setBusy] = useState(false);
  const key = ['connection-sharing', workspaceId];
  const q = useQuery({ queryKey: key, queryFn: () => get({ data: { workspaceId: workspaceId! } }), enabled: enabled && !!workspaceId && !preview.active });
  const data = preview.active ? demo : q.data ?? EMPTY;
  const forConnection = (connectionId: string) => data.connections.find(c => c.connectionId === connectionId) ?? { connectionId, otherWorkspaceId: '', shareEmail: false, sharePhone: false, theirEmail: null, theirPhone: null };
  async function run(apply: (d: ConnectionSharing) => ConnectionSharing, save: () => Promise<unknown>) {
    if (preview.active) { setDemo(apply); toast('Preview only — no information was saved'); return; }
    if (!workspaceId || busy) return;
    setBusy(true);
    try { await save(); await qc.invalidateQueries({ queryKey: key }); toast.success('Contact sharing saved.'); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Contact sharing could not be saved.'); }
    finally { setBusy(false); }
  }
  return {
    data, busy, loading: !preview.active && q.isLoading, error: !preview.active && q.isError, forConnection,
    setDefaults: (email: boolean, phone: boolean) => run(d => ({ ...d, defaultEmail: email, defaultPhone: phone }), () => saveDefaults({ data: { workspaceId: workspaceId!, email, phone } })),
    setConnection: (connectionId: string, email: boolean, phone: boolean) => run(d => ({ ...d, connections: [...d.connections.filter(c => c.connectionId !== connectionId), { ...forConnection(connectionId), shareEmail: email, sharePhone: phone }] }), () => saveOne({ data: { workspaceId: workspaceId!, connectionId, email, phone } })),
  };
}

/** Network Overview: two independent, default-off switches for connections accepted from now on. */
export function ContactSharingDefaults({ workspaceId }: { workspaceId: string | undefined }) {
  const s = useConnectionSharing(workspaceId);
  return <section className="portal-business-section min-w-0" aria-label="Contact sharing for new connections">
    <h2 className="portal-business-heading ds-label uppercase text-ds-primary">Contact sharing for new connections</h2>
    <div className="portal-business-body grid min-w-0 gap-3">
      <p className="ds-support">Both start off. Each applies only to connections accepted after you turn it on; connections you already have keep their own choices, which you can change one by one in Connections. This is private to accepted connections and is not a public directory setting.</p>
      {s.error ? <p role="alert" className="ds-support text-ds-error">Contact sharing settings are unavailable. Nothing has changed.</p> : <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <ShareSwitch label="Share my email with new connections" hint={s.data.defaultEmail ? 'On for newly accepted connections' : 'Off'} checked={s.data.defaultEmail} disabled={s.busy || s.loading} onChange={v => void s.setDefaults(v, s.data.defaultPhone)} />
        <ShareSwitch label="Share my phone number with new connections" hint={s.data.defaultPhone ? 'On for newly accepted connections' : 'Off'} checked={s.data.defaultPhone} disabled={s.busy || s.loading} onChange={v => void s.setDefaults(s.data.defaultEmail, v)} />
      </div>}
    </div>
  </section>;
}
