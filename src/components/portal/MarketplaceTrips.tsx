import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsField, DsInput } from '@/components/ds/controls';
import { SplitView, SplitHead, SplitRoute, SplitFacts, SplitGroup, SplitActions, type SplitFact } from './SplitView';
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

/** Network Overview: open postings within the viewer's own radius of their own operating base. */
export function MarketplaceTrips({ workspaceId, onOpen }: { workspaceId: string | undefined; onOpen: (listingId: string) => void }) {
  const m = useMarketplace(workspaceId), feed = m.feed;
  const rows = feed?.listings ?? [];
  const open = (l: MarketplaceListing) => onOpen(l.id);
  const item = (l: MarketplaceListing) => ({ title: l.postedBy || 'Provider unavailable', pill: <span className="portal-money">{money(l.amountCents)}</span>, sub: `${first(l) ? day(first(l)!.date) : 'Date not recorded'} · ${legsText(l)} · ${words(l.tripType)}`, sub2: `${first(l)?.pickupArea || 'Not recorded'} → ${last(l)?.dropoffArea || 'Not recorded'} · ${l.distanceBand ? `${distanceText(l)} to pickup` : 'Distance not available'}` });
  const detail = (l: MarketplaceListing, mine = false) => <>
    <SplitHead eyebrow={<><span className="font-mono">{l.listingCode}</span> / {legsText(l)}</>} title={mine ? 'Your Marketplace posting' : l.postedBy || 'Provider unavailable'} sub={<>{first(l) ? day(first(l)!.date) : 'Date not recorded'} · {words(l.tripType)} · {words(l.transportType)}{!mine && <> · <span className="font-mono">{l.postedByMfnId || 'Provider ID unavailable'}</span></>}</>} />
    {l.legs.length ? l.legs.map(g => <SplitRoute key={g.number} title={`Leg ${g.number} of ${l.bookingLegCount} · ${day(g.date)}`} stops={[{ label: <>Pickup · {windowLabel(g.pickupWindow)}</>, value: g.pickupArea || 'Not recorded' }, { label: <>Drop-off · {windowLabel(g.dropoffWindow)}</>, value: g.dropoffArea || 'Not recorded' }]} note={`Leg mileage ${bandLabel(g.milesBand, 'not available')}`} />) : <SplitGroup><p className="ds-support">Offered legs not recorded.</p></SplitGroup>}
    <SplitFacts offers items={[['Total offer', <><span className="portal-money">{money(l.amountCents)}</span><span className="ds-caption block font-normal">for {legWord(l.legCount)}</span></>], ...(mine ? [] : [['To first pickup', distanceText(l)] as SplitFact]), ['Offered legs', legsText(l)]]} />
    {mine && <SplitGroup title="Visibility"><p className={`ds-body ${l.located === false ? 'text-ds-error' : ''}`} data-text-wrap>{l.located === false ? 'Not visible yet: the first offered pickup address could not be placed on the map. Correct that address on the booking, then post the same legs again.' : l.current === false ? 'Not visible right now: these legs are no longer available to offer.' : `Visible to eligible providers near ${first(l)?.pickupArea || 'the first pickup'} until ${day(l.expiresAt)}.`}</p></SplitGroup>}
    <SplitActions><DsButton size="sm" aria-label={`Open Marketplace listing ${l.listingCode}`} onClick={() => open(l)}>Open listing</DsButton>{mine && <DsButton size="sm" variant="secondary" disabled={m.busy} aria-label={`Withdraw Marketplace posting ${l.listingCode}`} onClick={() => void m.withdraw(l.id)}>Withdraw</DsButton>}</SplitActions>
  </>;
  return <section className="portal-business-section min-w-0" aria-label="Marketplace Trips" data-marketplace>
    <div className="portal-business-heading grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="ds-label uppercase text-ds-primary">Marketplace Trips</h2><Link to="/portal/account" search={{ section: 'team' } as any} className="text-sm font-semibold text-ds-link underline">Change radius</Link></div>
    <div className="portal-business-body grid min-w-0 gap-3">
      {m.loading ? <p role="status" className="ds-support">Loading Marketplace trips…</p> : m.error || !feed ? <p role="alert" className="ds-support text-ds-error">Marketplace trips couldn't load. This list keeps trying on its own.</p> : <>
        {!feed.entitled ? <p role="status" className="ds-support">Marketplace trips from other providers are shown with an active Network membership.</p>
          : feed.base !== 'ok' ? <p role="status" className="ds-body border-l-2 border-ds-primary bg-ds-sky px-3 py-2">{feed.base === 'missing' ? 'Your operating base has not been added yet' : 'Your operating base has not been verified yet'}, so distance to a pickup cannot be measured and no Marketplace trips are listed. Enter your private service-base location in <Link to="/portal/account" search={{ section: 'pricing' } as any} className="font-semibold text-ds-link underline">Settings → Services, Areas &amp; Pricing</Link>; it is used here once MY FLORIDA NEMT has verified it.</p>
          : <>
            <p className="ds-support" data-marketplace-scope>Open postings whose first offered pickup is within <strong>{feed.radiusMiles} miles</strong> of your operating base. Updates automatically.</p>
            {rows.length ? <SplitView<MarketplaceListing> label="Marketplace trips" rows={rows} rowKey={l => l.id} item={item} detail={l => detail(l)} /> : <p className="ds-support">No open Marketplace trips within {feed.radiusMiles} miles of your operating base right now. New postings appear here on their own.</p>}
          </>}
        {feed.mine.length > 0 && <div className="min-w-0" data-marketplace-mine><h3 className="ds-label text-ds-primary">Your open postings</h3><div className="mt-2"><SplitView<MarketplaceListing> label="Your open postings" rows={feed.mine} rowKey={l => l.id} item={l => ({ ...item(l), title: <span className="font-mono">{l.listingCode}</span>, sub2: `${first(l)?.pickupArea || 'Not recorded'} → ${last(l)?.dropoffArea || 'Not recorded'}` })} detail={l => detail(l, true)} /></div></div>}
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
