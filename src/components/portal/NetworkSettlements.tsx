import { RecordTable } from './RecordTable';
import { StatusPill } from '@/components/ds/status';
import { useDetailWindow } from './use-detail-window';
import { useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DsButton, DsField, DsInput, DsSelect, DsTextarea } from '@/components/ds/controls';
import { listSettlements, fileSettlementDispute, getConnectReadiness, type SettlementRow } from '@/lib/network-settlements.functions';
import { Link } from '@tanstack/react-router';
import { effectiveSettlementState, SETTLEMENT_LABELS, ALERT_STATES, PROCESSING_FEE_COPY, connectState, CONNECT_LABELS, type SettlementState } from '@/lib/network-settlement-rules';
import { SettlementPayment } from './SettlementPayment';
import { AdminSettlementTools } from '@/components/admin/AdminSettlementTools';
import { TIER_LABELS } from '@/lib/network-settlement-rules';
import { usePortalQuery, usePortalMutation, usePortalPreview } from './preview-data';

import { MiniMonth } from './MiniMonth';
import { CalendarDays } from 'lucide-react';
import { organizationLabel } from '@/lib/account-types';
import { settlementReconciliation, settlementLedgerSide, settlementHoldLabel, settlementDate, NOT_RECORDED } from '@/lib/network-settlement-rules';

const money = (c: number | null) => c == null ? 'Shown before payment' : `$${(c / 100).toFixed(2)}`;
const when = (s: string | null) => s ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s)) + ' ET' : '—';


const cents = (c: number | null | undefined) => c == null ? NOT_RECORDED : `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toFixed(2)}`;
const accountType = (r: SettlementRow) => !r.counterparty_account_type ? NOT_RECORDED : r.counterparty_account_type === 'provider' ? 'Provider' : organizationLabel(r.counterparty_organization_type);
const shortDate = (iso: string) => iso ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(2, 4)}` : '';
/** Compact MM/DD/YY field; the calendar beside it stays the picker. Incomplete text never changes the range. */
function ShortDateField({ label, value, onChange, onFocus }: { label: string; value: string; onChange: (iso: string) => void; onFocus: () => void }) {
  const [text, setText] = useState(shortDate(value));
  useEffect(() => setText(shortDate(value)), [value]);
  const commit = (t: string) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(t.trim()); if (!t.trim()) return onChange(''); if (!m) return setText(shortDate(value)); const iso = `20${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`; if (Number.isNaN(Date.parse(`${iso}T12:00:00Z`)) || new Date(`${iso}T12:00:00Z`).toISOString().slice(0, 10) !== iso) return setText(shortDate(value)); onChange(iso); };
  return <DsField label={label}>{(fp) => <span className="finance-date-field"><CalendarDays aria-hidden="true" /><DsInput {...fp} inputMode="numeric" placeholder="MM/DD/YY" maxLength={8} value={text} onFocus={onFocus} onChange={e => setText(e.target.value)} onBlur={e => commit(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') commit(e.currentTarget.value); }} /></span>}</DsField>;
}

const GROUPS: { label: string; states: SettlementState[]; tone: string }[] = [
  { label: 'Pending Review', states: ['pending_completion', 'under_review'], tone: 'finance-soft-sky' },
  { label: 'Awaiting Payment', states: ['payment_due', 'overdue'], tone: 'finance-soft-sand' },
  { label: 'Held', states: ['held'], tone: 'finance-soft-peach' },
  { label: 'Available', states: ['available_for_transfer'], tone: 'finance-soft-green' },
  { label: 'Transfer', states: ['transferred', 'payout_pending'], tone: 'finance-soft-sky' },
  { label: 'Pay', states: ['paid_out'], tone: 'finance-soft-green' },
  { label: 'Disputes', states: ['disputed'], tone: 'finance-soft-peach' },
  { label: 'Failed', states: ['failed'], tone: 'finance-soft-peach' },
];

export function NetworkSettlements({ admin = false }: { admin?: boolean }) {
  const preview = usePortalPreview();
  const list = useServerFn(listSettlements), dispute = useServerFn(fileSettlementDispute), readiness = useServerFn(getConnectReadiness);
  const qc = useQueryClient();
  const q = usePortalQuery({ queryKey: ['network-settlements'], queryFn: () => list() });
  const cq = usePortalQuery({ queryKey: ['connect-readiness'], queryFn: () => readiness(), enabled: !admin });
  const rows = (q.data as SettlementRow[] | undefined) ?? [];
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); }, []);
  const [dateTarget, setDateTarget] = useState<'from' | 'to' | null>(null);
  const today = now ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now) : new Date().toISOString().slice(0, 10);
  const pickDate = (date: string) => { if (dateTarget === 'from') setFrom(date); else if (dateTarget === 'to') setTo(date); else { setFrom(date); setTo(date); } };
  const [open, setOpen] = useState<SettlementRow | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const detailWindow = useDetailWindow(open !== null);
  const [cat, setCat] = useState('completion_missing'); const [why, setWhy] = useState('');
  const filtered = useMemo(() => rows.filter(r => (!from || r.created_at >= from) && (!to || r.created_at.slice(0, 10) <= to)), [rows, from, to]);
  const withState = filtered.map(r => ({ r, s: effectiveSettlementState(r) }));
  const inGroup = (x: { r: SettlementRow; s: SettlementState }, g: typeof GROUPS[number]) => g.states.includes(x.s) || (g.label === 'Failed' && x.r.payout_status === 'failed');
  const activeGroup = GROUPS.find(g => g.label === group);
  const shown = activeGroup ? withState.filter(x => inGroup(x, activeGroup)) : withState;
  const m = usePortalMutation({
    mutationFn: (id: string) => dispute({ data: { settlementId: id, category: cat as never, explanation: why, confirmed: true } }),
    onSuccess: () => { toast.success('Dispute opened. Payment and release are paused.'); setOpen(null); setWhy(''); qc.invalidateQueries({ queryKey: ['network-settlements'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const cs = connectState(preview.active ? null : (cq.data as never) ?? null);

  return <div className="portal-legacy-layout">
    {preview.active && <p role="status" className="ds-label rounded-ds-sm ds-status-blue px-3 py-2 uppercase">Preview mode — demo data. Preview only — no information was saved, sent or charged.</p>}
    {!admin && <p className="ds-caption">Stripe Connect status: <strong>{CONNECT_LABELS[cs]}</strong> · Set up or manage Stripe Express payouts in <Link className="text-ds-primary underline" to="/portal/account" search={{section:'membership'}}>Provider Settings</Link>.</p>}

    <div className="finance-overview">
      <section className="finance-date-panel" aria-label="Settlement date range">
        <div className="grid grid-cols-2 gap-2">
          <ShortDateField label="From" value={from} onChange={setFrom} onFocus={() => setDateTarget('from')} />
          <ShortDateField label="To" value={to} onChange={setTo} onFocus={() => setDateTarget('to')} />
        </div>
        <MiniMonth value={(dateTarget === 'to' ? to : from) || to || today} from={from} to={to} onPick={pickDate} />
        {(from || to) && <DsButton variant="ghost" size="sm" onClick={() => { setFrom(''); setTo(''); setDateTarget(null); }}>Clear dates</DsButton>}
      </section>
      <div role="group" aria-label="Filter settlements by status" className="portal-finance-summary finance-status-grid">
        {GROUPS.map(g => { const items = withState.filter(x => inGroup(x, g)); const sum = items.reduce((a, x) => a + x.r.receiver_payout_cents, 0); const on = group === g.label;
          return <DsButton variant="ghost" type="button" key={g.label} aria-pressed={on} onClick={() => setGroup(on ? null : g.label)} className={`${g.tone} finance-status-tile`}><span className="block ds-caption uppercase">{g.label}</span><span className="block ds-label tabular-nums portal-money">{money(sum)}</span><span className="block ds-caption">{items.length} settlement{items.length === 1 ? '' : 's'}</span></DsButton>; })}
      </div>
    </div>
    {activeGroup && <p role="status" className="ds-caption">Showing {activeGroup.label} · {shown.length} of {withState.length} <DsButton variant="ghost" size="sm" onClick={() => setGroup(null)}>Clear filter</DsButton></p>}

    {q.isLoading && !preview.active ? <p className="ds-body">Loading settlements…</p> : q.isError && !preview.active ? <p className="ds-body">Settlements are unavailable right now.</p> : withState.length === 0 ? <p className="ds-body">No Network settlements yet. A settlement appears when a referral is accepted.</p> :
      <section className="portal-business-section"><h2 className="portal-business-heading ds-subheading uppercase">Network settlement history</h2><div className="portal-business-body finance-worksheet"><RecordTable tableId="network-settlement-worksheet" rows={shown} rowKey={x=>x.r.id} onRowClick={x=>setOpen(x.r)} rowLabel={x=>`Open settlement ${x.r.mfn_id}`} initialHidden={['status']} columns={[
        {id:'reference',label:'Number',minWidth:136,width:136,sortValue:x=>x.r.mfn_id,render:x=><DsButton variant="ghost" size="sm" className="finance-ref" onClick={()=>setOpen(x.r)}>{x.r.mfn_id}</DsButton>},
        {id:'account_type',label:'Account type',minWidth:104,width:104,render:x=>accountType(x.r)},
        {id:'name',label:'Name',minWidth:120,width:120,render:x=>x.r.counterparty_name??NOT_RECORDED},
        {id:'account_id',label:'Account ID',minWidth:112,width:112,render:x=>x.r.counterparty_mfn_id??(x.r.side==='receiver'?x.r.sender_workspace_mfn_id:x.r.side==='sender'?x.r.receiver_workspace_mfn_id:null)??NOT_RECORDED},
        {id:'direction',label:'Direction',minWidth:96,width:96,render:x=>settlementLedgerSide(x.r.side)},
        {id:'accepted',label:'Accepted',minWidth:100,width:100,sortValue:x=>settlementReconciliation(x.r).acceptedCents,render:x=><span className="portal-money">{cents(settlementReconciliation(x.r).acceptedCents)}</span>},
        {id:'settlement',label:'Settlement',minWidth:96,width:96,sortValue:x=>x.r.receiver_payout_cents,render:x=><span className="portal-money">{cents(x.r.receiver_payout_cents)}</span>},
        {id:'deadline',label:'Pay by',minWidth:92,width:92,sortValue:x=>x.r.payment_deadline_at,render:x=><span title={when(x.r.payment_deadline_at)}>{settlementDate(x.r.payment_deadline_at)}</span>},
        {id:'release',label:'Release eligible',minWidth:112,width:112,sortValue:x=>x.r.release_eligible_at,render:x=><span title={when(x.r.release_eligible_at)}>{settlementDate(x.r.release_eligible_at)}</span>},
        {id:'hold',label:'Hold',minWidth:100,width:100,sortValue:x=>x.r.hold_days,render:x=>settlementHoldLabel(x.r.hold_days)},
        {id:'status',label:'Status',minWidth:120,width:120,hideable:true,render:x=><div className="space-y-1"><StatusPill status={SETTLEMENT_LABELS[x.s]} tone={ALERT_STATES.includes(x.s)||x.s==='under_review'?'red':['paid_out','transferred'].includes(x.s)?'green':x.s==='payment_due'?'yellow':'neutral'}/>{x.r.payout_status==='failed'&&<StatusPill status="Payout failed — needs attention" tone="red"/>}</div>},
      ]}/></div></section>}


    {open && <div role="dialog" aria-modal="true" aria-label={`Settlement ${open.mfn_id}`} className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ds-on-bg/40 p-4">
      <div {...detailWindow.windowProps} className="portal-custom-dialog w-full max-w-4xl rounded-ds border border-ds-border bg-ds-surface p-5 space-y-4">
        <div className="portal-dialog-header flex items-center justify-between gap-3"><h3 className="ds-h4">Settlement {open.mfn_id}</h3><div className="flex shrink-0 items-center gap-1">{detailWindow.control}<DsButton variant="ghost" onClick={() => setOpen(null)}>Close</DsButton></div></div>
        {(() => { const rec = settlementReconciliation(open); return <section aria-label="Award reconciliation" className="rounded-ds border border-ds-border bg-ds-surface p-3 ds-caption tabular-nums"><p className="ds-label uppercase">Award reconciliation</p>
          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2 md:grid-cols-3">
            <div><dt className="text-ds-on-subtle">{rec.direction === 'Sent' ? 'Sent to' : rec.direction === 'Received' ? 'Received from' : 'Counterparty'}</dt><dd>{open.counterparty_name ?? NOT_RECORDED} · {open.counterparty_mfn_id ?? NOT_RECORDED}</dd></div>
            <div><dt className="text-ds-on-subtle">Awarded original legs</dt><dd data-testid="settlement-legs">{rec.legsLabel}</dd></div>
            <div><dt className="text-ds-on-subtle">Agreed offer</dt><dd data-testid="settlement-agreed">{rec.agreedLabel}{open.listing_code ? ` · ${open.listing_code}` : ''}</dd></div>
            <div><dt className="text-ds-on-subtle">Accepted amount</dt><dd><span className="portal-money">{cents(rec.acceptedCents)}</span></dd></div>
            <div><dt className="text-ds-on-subtle">Settlement amount</dt><dd><span className="portal-money">{cents(rec.settlementCents)}</span></dd></div>
            <div><dt className="text-ds-on-subtle">Difference</dt><dd data-testid="settlement-difference"><strong className="portal-money">{cents(rec.differenceCents)}</strong></dd></div>
            <div><dt className="text-ds-on-subtle">Settlement records for this award</dt><dd data-testid="settlement-count">{rec.recordCount ?? NOT_RECORDED}</dd></div>
          </dl><p className="text-ds-on-subtle">Fees, charges and transfers below are separate figures and are not part of this comparison.</p></section>; })()}
        <div className="grid gap-3 md:grid-cols-3">
          <section className="rounded-ds border border-ds-border bg-ds-sky p-3 space-y-1 ds-caption tabular-nums"><p className="ds-label uppercase">Accepted terms</p>
            <p>Receiver payout: <strong><span className="portal-money">{money(open.receiver_payout_cents)}</span></strong></p><p>Network fee (2%): <span className="portal-money">{money(open.network_fee_cents)}</span></p><p>Processing fee: <span className="portal-money">{money(open.processing_fee_cents)}</span></p><p>Sender total due: <strong><span className="portal-money">{money(open.sender_total_due_cents)}</span></strong>{open.processing_fee_cents == null && ' + processing'}</p><p className="text-ds-on-subtle">{PROCESSING_FEE_COPY}</p></section>
          <section className="rounded-ds border border-ds-peach-border bg-ds-peach p-3 space-y-1 ds-caption"><p className="ds-label uppercase">Timeline</p>
            <p>Status: <strong>{SETTLEMENT_LABELS[effectiveSettlementState(open)]}</strong> · {settlementLedgerSide(open.side)}</p>
            <p>Completed: {when(open.completed_at)}</p><p>Review ends: {when(open.review_window_ends_at)}</p><p>Payment deadline: <strong>{when(open.payment_deadline_at)}</strong></p><p>Paid: {when(open.payment_succeeded_at)}</p><p>Tier snapshot: {open.verification_tier_snapshot ? TIER_LABELS[open.verification_tier_snapshot] ?? open.verification_tier_snapshot : '—'}</p><p>Hold: {open.hold_days ? `${open.hold_days} days (${open.hold_days === 4 ? 'Super Verified' : 'standard'}, from stored snapshot)` : settlementHoldLabel(open.hold_days)}</p><p>Release eligible: {when(open.release_eligible_at)}</p><p>Transfer: {open.transfer_status ?? '—'} · Payout: {open.payout_status === 'failed' ? <StatusPill status="Payout failed — needs attention" tone="red" /> : open.payout_status ?? '—'}</p></section>
          <section className="rounded-ds border border-ds-border bg-ds-surface p-3 space-y-1 ds-caption"><p className="ds-label uppercase">History</p>
            {open.events.length ? open.events.map((e, i) => <p key={i}>{when(e.created_at)} — {e.event_type.replace(/_/g, ' ')}{e.actor_mfn_id ? ` · ${e.actor_mfn_id}` : ''}</p>) : <p>No events yet.</p>}</section>
        </div>
        {open.side === 'sender' && !admin && ['under_review', 'payment_due', 'overdue'].includes(effectiveSettlementState(open)) && <SettlementPayment row={open} payable={!['succeeded', 'processing'].includes(open.attempt_status ?? '')} />}
        {admin && <AdminSettlementTools settlementId={open.id} releaseEligible={effectiveSettlementState(open) === 'available_for_transfer'} />}
        {open.side === 'sender' && !admin && effectiveSettlementState(open) === 'under_review' && <section className="rounded-ds border border-ds-border p-3 space-y-2"><p className="ds-label uppercase">Open dispute (24-hour window)</p>
          <DsField label="Category">{(fp) => <DsSelect {...fp} value={cat} onChange={e => setCat(e.target.value)}><option value="completion_missing">Completion information missing</option><option value="service_not_completed">Service not completed</option><option value="amount_incorrect">Amount incorrect</option><option value="security_issue">Safety or security issue</option></DsSelect>}</DsField>
          <DsField label="Explanation (no medical details)">{(fp) => <DsTextarea {...fp} value={why} maxLength={1000} onChange={e => setWhy(e.target.value)} />}</DsField>
          <DsButton disabled={m.isPending} onClick={() => m.mutate(open.id)}>{m.isPending ? 'Opening…' : 'Open dispute'}</DsButton></section>}
        <p className="ds-caption text-ds-on-subtle">Test mode only. Paid / Held starts only after Stripe confirms payment. Receivers cannot cash out early or shorten a hold.</p>
      </div></div>}
  </div>;
}
