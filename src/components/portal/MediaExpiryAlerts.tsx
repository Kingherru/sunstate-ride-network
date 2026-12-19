import { useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouteContext, useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { DsButton } from '@/components/ds/controls';
import { usePortalPreview, usePortalQuery } from './preview-data';
import type { MediaAlert } from '@/lib/media-library-rules';
import { listProviderMediaAlerts, dismissProviderMediaAlert, openProviderMedia } from '@/lib/media-library.functions';

/** Preview-only example, the same expired credential file the Media Library preview lists. */
export const DEMO_MEDIA_ALERT: MediaAlert = { source: 'credential', id: 'demo-expired', name: 'Previous insurance.pdf', category: 'Insurance', expiresOn: '2026-12-10' };
// Preview dismissals live for the visit only and are shared by every preview surface; nothing is saved.
const demoDismissed = new Set<string>(), listeners = new Set<() => void>();
let demoVersion = 0;
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/**
 * One source for expired-document alerts on Media Library, Notifications and the header bell.
 * The database keeps one record per person and dated file version, so every surface shows the same item once,
 * a dismissal hides it everywhere for seven days and a renewed or replaced file clears it. Nothing is sent anywhere.
 */
export function useMediaExpiryAlerts(extraDemo: MediaAlert[] = []) {
  const preview = usePortalPreview(), qc = useQueryClient();
  const { access } = useRouteContext({ strict: false }) as { access?: { portalKind?: string; restricted?: boolean; primary?: { id: string } | null } };
  const inPortal = useRouterState({ select: s => s.location.pathname.startsWith('/portal') });
  const workspaceId = !preview.active && inPortal && access?.portalKind === 'provider' && !access.restricted ? access.primary?.id : undefined;
  const list = useServerFn(listProviderMediaAlerts), dismissFn = useServerFn(dismissProviderMediaAlert), openFn = useServerFn(openProviderMedia);
  const [busy, setBusy] = useState<string | null>(null);
  useSyncExternalStore(subscribe, () => demoVersion, () => 0);
  const key = ['provider-media-alerts', workspaceId];
  const q = usePortalQuery({ queryKey: key, enabled: !!workspaceId, staleTime: 60_000, queryFn: () => list({ data: { workspaceId: workspaceId! } }) });
  const today = new Date().toISOString().slice(0, 10);
  const demo = preview.active && preview.kind === 'provider' ? [...(preview.examples === false ? [] : [DEMO_MEDIA_ALERT]), ...extraDemo].filter(a => a.expiresOn < today && !demoDismissed.has(a.id)) : [];
  const alerts: MediaAlert[] = preview.active ? demo : workspaceId ? ((q.data as MediaAlert[] | undefined) ?? []) : [];
  async function dismiss(a: MediaAlert) {
    if (preview.active) { demoDismissed.add(a.id); demoVersion++; listeners.forEach(l => l()); toast.info('Preview only — nothing saved.'); return; }
    if (!workspaceId) return;
    setBusy(a.id);
    try { await dismissFn({ data: { workspaceId, id: a.id, source: a.source } }); toast.success('Alert dismissed for 7 days'); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Alert could not be dismissed.'); }
    finally { await qc.invalidateQueries({ queryKey: key }); setBusy(null); }
  }
  async function open(a: MediaAlert) {
    if (preview.active) { toast.info('Preview reference — no private file opened.'); return; }
    const w = window.open('', '_blank'); if (w) w.opener = null;
    try {
      const result = await openFn({ data: { id: a.id, source: a.source } });
      let url: string;
      if ('url' in result) url = result.url;
      else { const bytes = Uint8Array.from(atob(result.base64), c => c.charCodeAt(0)); url = URL.createObjectURL(new Blob([bytes], { type: result.contentType })); setTimeout(() => URL.revokeObjectURL(url), 60000); }
      if (w) w.location.href = url; else window.location.href = url;
    } catch (e) { w?.close(); toast.error(e instanceof Error ? e.message : 'File unavailable.'); }
  }
  return { alerts, busy, dismiss, open, refresh: () => qc.invalidateQueries({ queryKey: key }) };
}

/** The alert list itself; renders nothing when there is no current expired document for this person. */
export function MediaExpiryAlerts({ extraDemo }: { extraDemo?: MediaAlert[] }) {
  const { alerts, busy, dismiss, open } = useMediaExpiryAlerts(extraDemo);
  if (!alerts.length) return null;
  return <section aria-label="Expired documents" className="ds-status-yellow rounded-ds-sm px-3 py-2">
    <h2 className="ds-label flex items-center gap-2"><AlertTriangle className="size-4 shrink-0" aria-hidden />{alerts.length === 1 ? '1 expired document' : `${alerts.length} expired documents`}</h2>
    <ul className="mt-1 grid gap-2">{alerts.map(a => <li key={`${a.source}:${a.id}`} className="grid min-w-0 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
      <span className="ds-body min-w-0 break-words"><strong>{a.name}</strong> · {a.category} · expired {a.expiresOn}</span>
      <span className="flex flex-wrap gap-2"><DsButton size="sm" variant="on-blue" aria-label={`Open document ${a.name}`} onClick={() => void open(a)}>Open document</DsButton><DsButton size="sm" variant="secondary" disabled={busy === a.id} aria-label={`Dismiss ${a.name} for 7 days`} onClick={() => void dismiss(a)}>Dismiss for 7 days</DsButton></span>
    </li>)}</ul>
    <p className="ds-caption mt-1">Shown only to you. A dismissed alert returns after 7 days while the document stays expired; a renewed or replaced document clears it.</p>
  </section>;
}
