import { useState } from 'react';
import { SegTabs } from '@/components/portal/SegTabs';
import { DsButton } from '@/components/ds/controls';
import { earningsBuckets, money, workingDays, type DriverLeg, type DriverProfile, type Period } from '@/lib/driver-portal';

export type DriverPortalData = { invites: { id: string; provider_name: string | null; driver_name: string; invited_at: string }[]; profiles: DriverProfile[]; legs: DriverLeg[] };
const legLabel = (k: string) => (k === 'outbound' ? 'Outbound' : k === 'return' ? 'Return' : `Leg ${Number(k.slice(5)) + 2}`);

/** Shared by the live Driver Portal and the read-only admin preview. `readOnly` disables every action. */
export function DriverPortalView({ data, readOnly, busy, onAccept, onLeave }: { data: DriverPortalData; readOnly?: boolean; busy?: boolean; onAccept?: (id: string) => void; onLeave?: (linkId: string) => void }) {
  const [tab, setTab] = useState<'schedule' | 'earnings'>('schedule');
  const [period, setPeriod] = useState<Period>('weekly');
  const upcoming = [...data.legs].filter(l => l.status === 'scheduled').sort((a, b) => (a.leg_date + (a.start_time ?? '')).localeCompare(b.leg_date + (b.start_time ?? '')));
  const buckets = earningsBuckets(data.legs, period);
  return <div className="space-y-5">
    {data.invites.length > 0 && <section aria-label="Provider invitations" className="space-y-2">
      {data.invites.map(i => <div key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-ds bg-ds-surface-muted p-3">
        <p className="ds-body min-w-0"><strong>{i.provider_name ?? 'A provider'}</strong> wants to connect you as their driver ({i.driver_name}).</p>
        <DsButton size="sm" disabled={readOnly || busy} onClick={() => onAccept?.(i.id)}>Connect</DsButton>
      </div>)}
    </section>}
    <SegTabs label="Driver Portal" value={tab} onChange={setTab} queryKey="tab" options={[{ value: 'schedule', label: 'Schedule' }, { value: 'earnings', label: 'Earnings' }]} />
    {tab === 'schedule' ? <div className="space-y-5">
      <section aria-label="My legs" className="space-y-2">
        <h2 className="ds-subheading uppercase">My legs</h2>
        {!upcoming.length && <p className="ds-support">No upcoming legs.</p>}
        <ul className="space-y-2">{upcoming.map(l => <li key={l.id} className="rounded-ds border border-ds-border p-3">
          <p className="ds-label">{l.leg_date} · {l.start_time?.slice(0, 5) ?? 'Time review'}–{l.end_time?.slice(0, 5) ?? ''} · {legLabel(l.leg_key)} · {l.provider_name ?? 'Provider'}</p>
          <p className="ds-body break-words">{l.patient} · {l.from_address}, {l.from_city} → {l.to_address}, {l.to_city}</p>
        </li>)}</ul>
      </section>
      <section aria-label="Working days" className="space-y-3">
        <h2 className="ds-subheading uppercase">Working days</h2>
        {!data.profiles.length && <p className="ds-support">You're not connected to a provider yet.</p>}
        {data.profiles.map(p => <div key={p.driver_id} className="space-y-2">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><p className="ds-label truncate">{p.provider_name ?? 'Provider'}</p>
            <DsButton size="sm" variant="ghost" disabled={readOnly || busy} onClick={() => onLeave?.(p.link_id)}>Disconnect</DsButton></div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">{workingDays(p.availability).map(d => <div key={d.day}><dt className="ds-caption">{d.day}</dt><dd className="ds-body">{d.hours}</dd></div>)}</dl>
          {p.vacation_start && <p className="ds-caption">Time off: {p.vacation_start} – {p.vacation_end ?? 'open'}</p>}
        </div>)}
      </section>
    </div> : <section aria-label="Earnings" className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Earnings period">{(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map(p => <DsButton key={p} size="sm" variant={p === period ? 'primary' : 'secondary'} aria-pressed={p === period} onClick={() => setPeriod(p)}>{p[0]!.toUpperCase() + p.slice(1)}</DsButton>)}</div>
      <p className="ds-caption">Each leg's payout counts once, on the day the leg is completed.</p>
      {!buckets.length && <p className="ds-support">No completed legs with a payout yet.</p>}
      <table className="w-full ds-body"><thead><tr><th className="text-left ds-label">{period === 'weekly' ? 'Week of' : 'Period'}</th><th className="text-right ds-label">Legs</th><th className="text-right ds-label">Payout</th></tr></thead>
        <tbody>{buckets.map(b => <tr key={b.key} className="border-t border-ds-border"><td>{b.key}</td><td className="text-right">{b.legs}</td><td className="text-right">{money(b.cents)}</td></tr>)}</tbody></table>
    </section>}
  </div>;
}
