import { ApiCredentials } from './ApiCredentials';
import { EmbedCodePanel } from '@/components/dashboard/EmbedCodePanel';
import { usePortalPreview } from './preview-data';

/** Plain booking link for the same code, for sites that cannot embed a frame. */
export const websiteLink = (origin: string, token: string) => `${origin}/embed/request-a-ride/${token}`;
/** The existing read-only provider endpoints. Names only: a key is sent in the Authorization header, never in the address. */
export const PROVIDER_API_ENDPOINTS = [
  { name: 'Read schedule', scope: 'schedule:read', method: 'GET', path: '/api/public/provider/v1/schedule', query: 'start=YYYY-MM-DD&end=YYYY-MM-DD&page=1&page_size=100', returns: 'JSON list of your own trips: reference, date and time, trip type, service, status, assignment, driver, vehicle, pickup and destination.' },
  { name: 'Read exports', scope: 'exports:read', method: 'GET', path: '/api/public/provider/v1/exports/trips', query: 'start=YYYY-MM-DD&end=YYYY-MM-DD', returns: 'The same fields as a CSV file.' },
] as const;
/** Format of the website snippet the existing tool generates for a code. */
export const websiteSnippet = (origin: string, token: string) => `<iframe src="${origin}/embed/request-a-ride/${token}" width="100%" height="900" style="border:0;max-width:720px" title="Request a Ride"></iframe>`;

/** API tab: the existing keys, website snippet and endpoint reference. Nothing new is created here. */
export function SettingsApi({ owner }: { owner: boolean }) {
  const preview = usePortalPreview();
  return <div className="space-y-5">
    <section className="portal-business-section"><div className="portal-business-heading sv2-head"><h2 className="ds-subheading uppercase">API Keys</h2><span className="sv2-pill">Read-only</span></div><div className="portal-business-body"><ApiCredentials docs={false} /></div></section>
    <section className="portal-business-section"><div className="portal-business-heading sv2-head"><h2 className="ds-subheading uppercase">Website Snippet</h2><span className="ds-caption">Request form for your own website</span></div><div className="portal-business-body space-y-3">
      <p className="ds-support">Snippet format: <code className="break-all">{websiteSnippet('https://myfloridanemt.com', 'YOUR-CODE')}</code></p>
      <p className="ds-support">Direct link (use it if your website cannot show an embedded form): <code className="break-all">{websiteLink('https://myfloridanemt.com', 'YOUR-CODE')}</code></p>
      <p role="note" className="ds-caption">Requests from your code are tagged to your business. A revoked or mistyped code shows no form and accepts nothing.</p>
      {preview.active ? <p className="ds-support">Preview only. No code is generated.</p> : owner ? <EmbedCodePanel /> : <p className="ds-support">Website codes belong to the business owner.</p>}
    </div></section>
    <section className="portal-business-section"><div className="portal-business-heading sv2-head"><h2 className="ds-subheading uppercase">Endpoints</h2><span className="ds-caption">Version 2026-11-v1</span></div><div className="portal-business-body space-y-3">
      <p className="ds-support">Send your key only in the header <code>Authorization: Bearer &lt;key&gt;</code>. Keys in web addresses are refused.</p>
      <ul className="divide-y divide-ds-border">{PROVIDER_API_ENDPOINTS.map(e => <li key={e.path} className="grid gap-1 py-2"><p className="ds-label text-ds-primary">{e.name} <span className="ds-caption">({e.scope})</span></p><code className="ds-support break-all">{e.method} {e.path}?{e.query}</code><p className="ds-caption">{e.returns}</p></li>)}</ul>
      <p className="ds-caption">Ranges up to 31 days, up to 200 rows per page, 60 requests per minute per key. No diagnosis, notes, billing, payment, documents or other businesses' records are returned. A key does not mean any dispatch software is connected.</p>
    </div></section>
  </div>;
}
