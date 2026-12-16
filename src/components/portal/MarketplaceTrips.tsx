import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsField, DsInput } from '@/components/ds/controls';
import { RecordTable, type RecordColumn } from './RecordTable';
import { usePortalPreview } from './preview-data';
import { getMarketplaceFeed, setMarketplaceRadius, withdrawFromMarketplace } from '@/lib/marketplace.functions';
import type { MarketplaceFeed, MarketplaceListing } from '@/lib/marketplace.server';
import { bandLabel, windowLabel } from '@/lib/marketplace-ranges';
import { previewMarketplaceFeed, setPreviewMarketplaceRadius, withdrawPreviewPosting } from './marketplace-preview';

export const MARKETPLACE_FEED_KEY = 'marketplace-feed';
const money = (c: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(c / 100);
const day = (d: string) => { const [y, m, dd] = d.slice(0, 10).split('-'); return y && m && dd ? `${m}/${dd}/${y.slice(2)}` : d; };
const words = (s: string | null | undefined) => (s ?? '').split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || 'Not recorded';
const legWord = (n: number) => `${n} ${n === 1 ? 'leg' : 'legs'}`;
const legsText = (l: MarketplaceListing) => `${l.legNumbers.length === 1 ? 'Leg' : 'Legs'} ${l.legNumbers.join(', ')} of ${l.bookingLegCount}`;
const first = (l: MarketplaceListing) => l.legs[0], last = (l: MarketplaceListing) => l.legs[l.legs.length - 1];
const legRange = (l: MarketplaceListing['legs'][number]) => `Pickup ${windowLabel(l.pickupWindow)} · Drop-off ${windowLabel(l.dropoffWindow)}`;
/** Every offered leg gets its own one-hour ranges; exact times are never part of a listing. */
const LegWindows = ({ listing }: { listing: MarketplaceListing }) => listing.legs.length ? <span className="grid gap-0.5" data-marketplace-windows>{listing.legs.map(l => <span key={l.number} className="block" data-text-wrap><span className="font-semibold">Leg {l.number}</span> · {day(l.date)} · {legRange(l)}</span>)}</span> : <span>Not recorded</span>;
const distanceText = (l: MarketplaceListing) => bandLabel(l.distanceBand, 'Not available');

/** One shared reader for the open page: refreshes on its own, on focus, and right after a posting or radius change. */
export function useMarketplace(workspaceId: string | undefined) {
  const preview = usePortalPreview(), qc = useQueryClient();
  const get = useServerFn(getMarketplaceFeed), saveRadius = useServerFn(setMarketplaceRadius), withdraw = useServerFn(withdrawFromMarketplace);
  const [busy, setBusy] = useState(false);
  const q = useQuery<MarketplaceFeed>({ queryKey: [MARKETPLACE_FEED_KEY, workspaceId, preview.active], queryFn: () => preview.active ? previewMarketplaceFeed() : get({ data: { workspaceId: workspaceId! } }), enabled: !!workspaceId, refetchInterval: preview.active ? 3000 : 20000, refetchOnWindowFocus: true, staleTime: 0 });
  async function run(label: string, live: () => Promise<unknown>, demo: () => void) {
    if (busy) return false;
    setBusy(true);
    try { if (preview.active) { demo(); toast('Preview only — no information was saved'); } else { await live(); toast.success(label); } await qc.invalidateQueries({ queryKey: [MARKETPLACE_FEED_KEY] }); return true; }
    catch (e) { toast.error(e instanceof Error ? e.message : 'That change could not be saved.'); return false; }
    finally { setBusy(false); }
  }
  return {
    feed: q.data, loading: q.isLoading, error: q.isError && !q.data, busy,
    setRadius: (miles: number) => run('Marketplace search radius saved.', () => saveRadius({ data: { workspaceId: workspaceId!, miles } }), () => setPreviewMarketplaceRadius(miles)),
    withdraw: (id: string) => run('Marketplace posting withdrawn.', () => withdraw({ data: { listingId: id } }), () => withdrawPreviewPosting(id)),
  };
}

function ListingDetail({ listing, onClose }: { listing: MarketplaceListing; onClose: () => void }) {
  return <div className="rounded-ds bg-ds-surface-muted p-4" data-marketplace-detail role="region" aria-label={`Marketplace listing ${listing.listingCode}`}>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2"><h3 className="ds-label text-ds-primary"><span className="font-mono">{listing.listingCode}</span> · {words(listing.tripType)} · {words(listing.transportType)}</h3><DsButton size="sm" variant="ghost" onClick={onClose}>Close</DsButton></div>
    <p className="ds-support">Posted by {listing.postedBy || 'Provider unavailable'}{listing.postedByMfnId ? ` (${listing.postedByMfnId})` : ''}. Offer open until {day(listing.expiresAt)}.{listing.mine ? '' : ` From your operating base to the first offered pickup: ${distanceText(listing)}.`}</p>
    <ul className="mt-2 divide-y divide-ds-border">{listing.legs.map(l => <li key={l.number} className="grid min-w-0 gap-0.5 py-2"><span className="ds-label">Pick Up {l.number} / Drop Off {l.number}</span><span className="ds-body" data-text-wrap>{l.pickupArea || 'Area not recorded'} → {l.dropoffArea || 'Area not recorded'}</span><span className="ds-caption">{day(l.date)} · Pickup {windowLabel(l.pickupWindow)}{l.appointmentWindow ? ` · Appointment ${windowLabel(l.appointmentWindow)}` : ''} · Estimated drop-off {windowLabel(l.dropoffWindow)} · {bandLabel(l.milesBand, 'Leg mileage not recorded')}</span></li>)}</ul>
    <p className="ds-body mt-2"><strong>Original Offer: <span className="portal-money">{money(listing.amountCents)}</span> total</strong> for {legsText(listing)} ({legWord(listing.legCount)}). One negotiable price for the whole selection, not per leg.</p>
    <p className="ds-caption mt-1">Only general areas, one-hour time windows and five-mile distance ranges are shown before assignment. Exact times, mileage, addresses and patient details are shared only after a referral is accepted. Responding to a Marketplace posting is not available yet.</p>
  </div>;
}

/** Network Overview: open postings within the viewer's own radius of their own operating base. */
export function MarketplaceTrips({ workspaceId }: { workspaceId: string | undefined }) {
  const m = useMarketplace(workspaceId), feed = m.feed;
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = feed?.listings ?? [], opened = [...rows, ...(feed?.mine ?? [])].find(l => l.id === openId) ?? null;
  const open = (l: MarketplaceListing) => setOpenId(l.id);
  const columns: RecordColumn<MarketplaceListing>[] = [
    { id: 'listing', label: 'Listing ID', width: 110, minWidth: 95, sortValue: l => l.listingCode, render: l => <span className="font-mono">{l.listingCode}</span> },
    { id: 'provider', label: 'Posting provider', width: 150, minWidth: 120, wrap: true, sortValue: l => l.postedBy, render: l => <div><span className="block font-semibold">{l.postedBy || 'Provider unavailable'}</span><span className="ds-caption block font-mono">{l.postedByMfnId || 'Provider ID unavailable'}</span></div> },
    { id: 'pickup', label: 'Pickup area', width: 120, minWidth: 100, wrap: true, sortValue: l => first(l)?.pickupArea, render: l => first(l)?.pickupArea || 'Not recorded' },
    { id: 'dropoff', label: 'Drop-off area', width: 120, minWidth: 100, wrap: true, sortValue: l => last(l)?.dropoffArea, render: l => last(l)?.dropoffArea || 'Not recorded' },
    { id: 'window', label: 'Time windows', width: 250, minWidth: 190, wrap: true, sortValue: l => `${first(l)?.date ?? ''} ${first(l)?.pickupWindow?.start ?? ''}`, render: l => <LegWindows listing={l} /> },
    { id: 'type', label: 'Trip type', width: 105, minWidth: 90, wrap: true, sortValue: l => l.tripType, render: l => <div><span className="block">{words(l.tripType)}</span><span className="ds-caption block">{words(l.transportType)}</span></div> },
    { id: 'legs', label: 'Offered legs', width: 110, minWidth: 95, wrap: true, sortValue: l => l.legCount, render: l => <div><span className="block">{legsText(l)}</span><span className="ds-caption block">{legWord(l.legCount)} offered</span></div> },
    { id: 'distance', label: 'To first pickup', width: 95, minWidth: 85, sortValue: l => l.distanceBand?.min, render: distanceText },
    { id: 'offer', label: 'Total offer', width: 100, minWidth: 90, wrap: true, sortValue: l => l.amountCents, render: l => <div><span className="portal-money block font-semibold">{money(l.amountCents)}</span><span className="ds-caption block">for {legWord(l.legCount)}</span></div> },
    { id: 'open', label: 'Open', width: 70, minWidth: 65, render: l => <DsButton size="sm" variant="ghost" onClick={() => open(l)}>Open</DsButton> },
  ];
  const mobile = <ul className="divide-y divide-ds-border">{rows.map(l => <li key={l.id} className="grid min-w-0 gap-1 py-3"><span className="ds-label text-ds-primary"><span className="font-mono">{l.listingCode}</span> · {l.postedBy || 'Provider unavailable'}</span><span className="ds-body" data-text-wrap>{first(l)?.pickupArea} → {last(l)?.dropoffArea}</span><span className="ds-caption"><LegWindows listing={l} /></span><span className="ds-caption" data-text-wrap>{words(l.tripType)} · {words(l.transportType)} · {legsText(l)} · {l.distanceBand ? `${distanceText(l)} to first pickup` : 'Distance not available'}</span><span className="ds-body"><strong className="portal-money">{money(l.amountCents)}</strong> total for {legWord(l.legCount)}</span><DsButton size="sm" variant="secondary" aria-label={`Open Marketplace listing ${l.listingCode}`} onClick={() => open(l)}>Open</DsButton></li>)}</ul>;
  return <section className="portal-business-section min-w-0" aria-label="Marketplace Trips" data-marketplace>
    <div className="portal-business-heading grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="ds-label uppercase text-ds-primary">Marketplace Trips</h2><Link to="/portal/account" search={{ section: 'team' } as any} className="text-sm font-semibold text-ds-link underline">Change radius</Link></div>
    <div className="portal-business-body grid min-w-0 gap-3">
      {m.loading ? <p role="status" className="ds-support">Loading Marketplace trips…</p> : m.error || !feed ? <p role="alert" className="ds-support text-ds-error">Marketplace trips couldn't load. This list keeps trying on its own.</p> : <>
        {!feed.entitled ? <p role="status" className="ds-support">Marketplace trips from other providers are shown with an active Network membership.</p>
          : feed.base !== 'ok' ? <p role="status" className="ds-body border-l-2 border-ds-primary bg-ds-sky px-3 py-2">{feed.base === 'missing' ? 'Your operating base has not been added yet' : 'Your operating base has not been verified yet'}, so distance to a pickup cannot be measured and no Marketplace trips are listed. Enter your private service-base location in <Link to="/portal/account" search={{ section: 'pricing' } as any} className="font-semibold text-ds-link underline">Settings → Services, Areas &amp; Pricing</Link>; it is used here once MY FLORIDA NEMT has verified it.</p>
          : <>
            <p className="ds-support" data-marketplace-scope>Open postings whose first offered pickup is within <strong>{feed.radiusMiles} miles</strong> of your operating base. Updates automatically.</p>
            {rows.length ? <RecordTable<MarketplaceListing> tableId="marketplace-trips" rows={rows} rowKey={l => l.id} onRowClick={open} rowLabel={l => `Open Marketplace listing ${l.listingCode}`} mobile={mobile} columns={columns} /> : <p className="ds-support">No open Marketplace trips within {feed.radiusMiles} miles of your operating base right now. New postings appear here on their own.</p>}
          </>}
        {opened && <ListingDetail listing={opened} onClose={() => setOpenId(null)} />}
        {feed.mine.length > 0 && <div className="min-w-0" data-marketplace-mine><h3 className="ds-label text-ds-primary">Your open postings</h3><ul className="divide-y divide-ds-border">{feed.mine.map(l => <li key={l.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2"><div className="min-w-0"><span className="ds-body block" data-text-wrap><span className="font-mono">{l.listingCode}</span> · {legsText(l)} · <span className="portal-money">{money(l.amountCents)}</span> total</span><span className={`ds-caption block ${l.located === false ? 'text-ds-error' : ''}`} data-text-wrap>{l.located === false ? 'Not visible yet: the first offered pickup address could not be placed on the map. Correct that address on the booking, then post the same legs again.' : l.current === false ? 'Not visible right now: these legs are no longer available to offer.' : `Visible to eligible providers near ${first(l)?.pickupArea || 'the first pickup'} until ${day(l.expiresAt)}.`}</span></div><div className="flex gap-1"><DsButton size="sm" variant="ghost" onClick={() => open(l)}>Open</DsButton><DsButton size="sm" variant="secondary" disabled={m.busy} aria-label={`Withdraw Marketplace posting ${l.listingCode}`} onClick={() => void m.withdraw(l.id)}>Withdraw</DsButton></div></li>)}</ul></div>}
      </>}
    </div>
  </section>;
}

/** Settings: this provider's own Marketplace radius. Separate from direct-referral matching and directory settings. */
export function MarketplaceRadiusSetting({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const m = useMarketplace(workspaceId), saved = m.feed?.radiusMiles;
  const [value, setValue] = useState('');
  useEffect(() => { if (saved != null) setValue(String(saved)); }, [saved]);
  const n = Number(value), valid = Number.isInteger(n) && n >= 1 && n <= 200;
  return <section className="portal-business-section min-w-0" aria-label="Marketplace search radius">
    <h2 className="portal-business-heading ds-subheading uppercase">Marketplace search radius</h2>
    <form className="portal-business-body grid min-w-0 gap-3" onSubmit={e => { e.preventDefault(); if (valid) void m.setRadius(n); }}>
      <p className="ds-support">How far from your own operating base Marketplace Trips are listed, measured to the first offered pickup. Starts at 100 miles; the most is 200. This does not change direct referrals, distance offers or your directory listing.</p>
      {m.error ? <p role="alert" className="ds-support text-ds-error">The Marketplace search radius is unavailable. Nothing has changed.</p> : <div className="grid min-w-0 items-end gap-3 sm:grid-cols-[minmax(0,14rem)_auto] sm:justify-start">
        <DsField label="Search radius (miles)" hint="1 to 200" error={value && !valid ? 'Enter a whole number from 1 to 200.' : undefined}>{p => <DsInput {...p} type="number" inputMode="numeric" min={1} max={200} step={1} required disabled={!canEdit || m.loading} value={value} onChange={e => setValue(e.target.value)} />}</DsField>
        <DsButton type="submit" disabled={!canEdit || !valid || m.busy || n === saved}>Save radius</DsButton>
      </div>}
      {saved != null && <p className="ds-caption" data-marketplace-radius-saved>Saved radius: {saved} miles.</p>}
    </form>
  </section>;
}
