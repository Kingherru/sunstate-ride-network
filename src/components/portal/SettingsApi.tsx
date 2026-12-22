import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DsButton, DsSelect } from '@/components/ds/controls';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { createEmbedToken, listEmbedTokens, revokeEmbedToken } from '@/lib/embed-tokens.functions';
import { ApiCredentials } from './ApiCredentials';
import { usePortalPreview } from './preview-data';
import './SettingsReview.css';

/** Plain booking link for the same code, for sites that cannot embed a frame. */
export const websiteLink = (origin: string, token: string) => `${origin}/embed/request-a-ride/${token}`;
/** The existing read-only provider endpoints. Names and empty-result shapes only: no credential or live request. */
export const PROVIDER_API_ENDPOINTS = [
  {
    name: 'Provider schedule', scope: 'schedule:read', method: 'GET', path: '/api/public/provider/v1/schedule',
    query: 'start=YYYY-MM-DD&end=YYYY-MM-DD&page=1&page_size=100',
    returns: 'JSON list of your own trips: reference, date and time, trip type, service, status, assignment, driver, vehicle, pickup and destination.',
    example: JSON.stringify({ version: '2026-11-v1', start: 'YYYY-MM-DD', end: 'YYYY-MM-DD', page: 1, page_size: 100, total: 0, items: [] }, null, 2),
  },
  {
    name: 'Trip export', scope: 'exports:read', method: 'GET', path: '/api/public/provider/v1/exports/trips',
    query: 'start=YYYY-MM-DD&end=YYYY-MM-DD',
    returns: 'The same fields as a CSV file. Excel and PDF remain available from the portal export buttons.',
    example: 'trip_reference,date,pickup_time,scheduled_start_time,trip_type,service_level,transport_type,status,assignment_status,driver,vehicle,pickup,destination',
  },
] as const;
/** Format of the website snippet the existing tool generates for a code. */
export const websiteSnippet = (origin: string, token: string) => `<iframe src="${origin}/embed/request-a-ride/${token}" width="100%" height="900" style="border:0;max-width:720px" title="Request a Ride"></iframe>`;

function ReviewCard({ title, badge, className = '', children }: { title: string; badge?: string; className?: string; children: React.ReactNode }) {
  return <section className={`settings-review-card ${className}`}><div className="settings-review-card-head"><h2 className="ds-subheading uppercase">{title}</h2>{badge && <span className="settings-review-pill">{badge}</span>}</div><div className="settings-review-card-body">{children}</div></section>;
}

async function copyText(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied.`);
  } catch {
    toast.info(`Clipboard access is unavailable. Select the ${label.toLowerCase()} and copy it manually.`);
  }
}

/** API tab: actual keys and active website codes, with read-only endpoint references. */
export function SettingsApi({ owner }: { owner: boolean }) {
  const preview = usePortalPreview();
  const qc = useQueryClient();
  const canUseCodes = owner && !preview.active;
  const tokensQuery = useQuery({ queryKey: ['embed-tokens'], queryFn: () => listEmbedTokens(), enabled: canUseCodes });
  const [selected, setSelected] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [endpointIndex, setEndpointIndex] = useState(0);
  const create = useMutation({
    mutationFn: () => createEmbedToken(),
    onSuccess: token => {
      setSelected(token.token);
      toast.success('New website code generated.');
      void qc.invalidateQueries({ queryKey: ['embed-tokens'] });
    },
    onError: () => toast.error('A website code could not be generated.'),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => revokeEmbedToken({ data: { id } }),
    onSuccess: () => {
      setSelected('');
      setPreviewOpen(false);
      toast.success('Website code revoked.');
      void qc.invalidateQueries({ queryKey: ['embed-tokens'] });
    },
    onError: () => toast.error('The website code could not be revoked.'),
  });
  const tokens = tokensQuery.data ?? [];
  const activeTokens = tokens.filter(token => !token.revoked_at);
  const current = activeTokens.find(token => token.token === selected) ?? activeTokens[0];
  const token = current?.token ?? '';
  const direct = token ? websiteLink('https://myfloridanemt.com', token) : '';
  const snippet = token ? websiteSnippet('https://myfloridanemt.com', token) : '';
  const previewPath = token ? `/embed/request-a-ride/${token}` : '';
  const endpoint = PROVIDER_API_ENDPOINTS[endpointIndex] ?? PROVIDER_API_ENDPOINTS[0]!;

  return <div className="settings-review-stack">
    <div className="sv2-row"><span className="settings-review-pill">Website integration</span><span className="ds-caption">Existing provider tools · Read-only API access</span></div>

    <ReviewCard title="API Keys" badge="Server-side credentials" className="settings-review-api-keys">
      <ApiCredentials docs={false} />
      <p className="ds-support">Keep API credentials on your server. Never include them in a website snippet.</p>
    </ReviewCard>

    <ReviewCard title="Website Snippet" badge="Public booking code">
      <p className="ds-support">Embed your booking form on your website. Requests are tagged to the business that owns the selected active code.</p>
      {preview.active ? <p role="note" className="ds-support">Preview only. No website code is loaded or generated.</p> : !owner ? <p role="note" className="ds-support">Website codes belong to the business owner.</p> : <>
        <div className="settings-review-grid">
          <div className="flex min-w-0 flex-col gap-3">
            <label className="settings-review-field">Active public booking code
              <DsSelect aria-label="Active public booking code" value={token} disabled={!token || create.isPending || revoke.isPending} onChange={event => setSelected(event.target.value)}>
                {!token && <option value="">No active website code</option>}
                {activeTokens.map(item => <option key={item.id} value={item.token}>{item.token}</option>)}
              </DsSelect>
            </label>
            <div className="settings-review-actions">
              <DsButton type="button" disabled={create.isPending || revoke.isPending} onClick={() => create.mutate()}>{create.isPending ? 'Generating…' : token ? 'Generate New Code' : 'Generate Code'}</DsButton>
              {current && <DsButton type="button" variant="secondary" disabled={revoke.isPending || create.isPending} onClick={() => { if (window.confirm('Revoke this website code? Websites using it will stop working.')) revoke.mutate(current.id); }}>Revoke Code</DsButton>}
            </div>
            {tokensQuery.isLoading && <p role="status" className="ds-caption">Loading your website codes…</p>}
            {tokensQuery.isError && <p role="alert" className="ds-support">Website codes are unavailable right now.</p>}
            {current && <>
              <DsButton type="button" variant="secondary" onClick={() => setPreviewOpen(true)}>Preview Placement</DsButton>
              <div><p className="ds-label">Direct link fallback</p><p className="ds-caption">Use this if your website cannot show an embedded form.</p></div>
              <pre className="settings-review-code" data-testid="website-direct-link">{direct}</pre>
              <div className="settings-review-actions"><DsButton type="button" variant="secondary" onClick={() => void copyText(direct, 'Direct link')}>Copy Link</DsButton></div>
            </>}
          </div>
          {current && <div className="flex min-w-0 flex-col gap-3">
            <p className="ds-label">Website snippet</p>
            <pre className="settings-review-code" data-testid="website-snippet">{snippet}</pre>
            <div className="settings-review-actions"><DsButton type="button" variant="secondary" onClick={() => void copyText(snippet, 'Snippet')}>Copy Snippet</DsButton></div>
          </div>}
        </div>
        <p role="note" className="ds-caption">Only active codes can be copied or previewed. A revoked or mistyped code shows no form and accepts nothing.</p>
      </>}
    </ReviewCard>

    <ReviewCard title="Endpoints" badge="Version 2026-11-v1">
      <p className="ds-support">Send your key only in the header <code>Authorization: Bearer &lt;key&gt;</code>. Keys in web addresses are refused.</p>
      <div className="settings-review-grid settings-review-endpoints">
        <div className="grid min-w-0 gap-3" role="group" aria-label="Endpoint examples">
          {PROVIDER_API_ENDPOINTS.map((item, index) => <div key={item.path} className="grid gap-1">
            <DsButton type="button" variant="ghost" className="settings-review-choice" aria-pressed={index === endpointIndex} onClick={() => setEndpointIndex(index)}>{item.method} {item.path}</DsButton>
            <p className="ds-caption">{item.name} · {item.scope}</p>
          </div>)}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <p className="ds-label">{endpoint.name}</p>
          <code className="ds-support break-all">{endpoint.method} {endpoint.path}?{endpoint.query}</code>
          <p className="ds-caption">{endpoint.returns}</p>
          <p className="ds-caption">Empty-result example · No request sent</p>
          <pre className="settings-review-code settings-review-endpoint-example" data-testid="endpoint-example">{endpoint.example}</pre>
          <div className="settings-review-actions"><DsButton type="button" variant="secondary" onClick={() => void copyText(endpoint.example, 'Response example')}>Copy Example</DsButton></div>
        </div>
      </div>
      <p className="ds-caption">Ranges up to 31 days, up to 200 rows per page, 60 requests per minute per key. No diagnosis, notes, billing, payment, documents or other businesses' records are returned. A key does not mean any dispatch software is connected.</p>
    </ReviewCard>

    <Dialog open={previewOpen && !!current} onOpenChange={setPreviewOpen}><DialogContent className="theme-portal max-w-4xl">
      <DialogTitle>Request a Ride</DialogTitle>
      <DialogDescription>Your active booking form for the selected public code. Opening this preview does not submit a request.</DialogDescription>
      {previewPath && <iframe className="settings-review-preview" src={previewPath} title="Provider booking form preview" />}
    </DialogContent></Dialog>
  </div>;
}
