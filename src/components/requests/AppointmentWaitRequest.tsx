import { useState } from 'react';
import { DsCheckbox } from '@/components/ds/controls';
import { WAIT_COMMON_MAX, WAIT_COMMON_MIN, formWait, formatWait, parseWaitDuration, withFormWait, type WaitTarget } from '@/lib/requested-wait';

type Stop = { address: string; city: string; waitMinutes?: number | null | undefined };
type WaitForm<S extends Stop> = { tripType: string; dropoffAddress: string; requestedWaitMinutes?: number | null | undefined; additionalStops: S[] };

/** Optional request for the driver to wait during an appointment. A request only: it never adds a charge. */
export function AppointmentWaitRequest<S extends Stop>({ form, onChange, inputCls, error }: {
  form: WaitForm<S>; onChange: (patch: { requestedWaitMinutes: number | null; additionalStops: S[] }) => void; inputCls: string; error?: string | undefined;
}) {
  const current = formWait(form), multi = form.tripType === 'multi_trip';
  const target: WaitTarget = current && (current.target === 'dropoff' || multi) ? current.target : 'dropoff';
  const common = (n: number) => n >= WAIT_COMMON_MIN && n <= WAIT_COMMON_MAX;
  const [other, setOther] = useState(() => !!current && current.minutes > 0 && !common(current.minutes));
  const [text, setText] = useState(() => current && current.minutes > 0 && !common(current.minutes) ? `${Math.floor(current.minutes / 60)}h${String(current.minutes % 60).padStart(2, '0')}` : '');
  const [hours, setHours] = useState(() => String(current && common(current.minutes) ? Math.floor(current.minutes / 60) : 0));
  const [mins, setMins] = useState(() => String(current && common(current.minutes) ? current.minutes % 60 : 30));
  const set = (minutes: number | null, to: WaitTarget = target) => onChange(withFormWait(form.additionalStops, minutes, to));
  const fromParts = (h: string, m: string) => { const a = Number(h), b = Number(m), t = a * 60 + b; return /^\d{1,2}$/.test(h) && /^\d{1,2}$/.test(m) && b < 60 && common(t) ? t : 0; };
  const value = (o = other, t = text, h = hours, m = mins) => o ? parseWaitDuration(t) ?? 0 : fromParts(h, m);
  const invalid = !!current && current.minutes <= 0;
  const small = `${inputCls} !w-20 text-center`;
  return <fieldset data-form-section="Appointment Wait" className="space-y-3 rounded-ds-sm bg-ds-sky p-4">
    <legend className="sr-only">Driver wait during the appointment</legend>
    <DsCheckbox label="Request driver wait during this appointment" checked={!!current} onChange={e => set(e.target.checked ? value() : null)} />
    {current && <div className="space-y-3">
      {multi && <label className="block space-y-1"><span className="ds-label">Appointment stop</span>
        <select aria-label="Appointment stop" className={inputCls} value={String(target)} onChange={e => set(current.minutes, e.target.value === 'dropoff' ? 'dropoff' : Number(e.target.value))}>
          <option value="dropoff">Drop-off{form.dropoffAddress ? ` · ${form.dropoffAddress}` : ''}</option>
          {form.additionalStops.map((s, i) => <option key={i} value={i}>Leg {i + 2}{s.address ? ` · ${s.address}` : ''}</option>)}
        </select></label>}
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1"><span className="ds-label block">Hours</span><input aria-label="Wait hours" inputMode="numeric" className={small} disabled={other} value={hours} onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 1); setHours(v); set(value(false, text, v, mins)); }} /></label>
        <label className="space-y-1"><span className="ds-label block">Minutes</span><input aria-label="Wait minutes" inputMode="numeric" className={small} disabled={other} value={mins} onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); setMins(v); set(value(false, text, hours, v)); }} /></label>
        <DsCheckbox label="Other duration" checked={other} onChange={e => { setOther(e.target.checked); set(value(e.target.checked)); }} />
        {other && <label className="space-y-1"><span className="ds-label block">Other duration</span><input aria-label="Other wait duration" className={`${inputCls} !w-32`} placeholder="e.g. 9h15" value={text} onChange={e => { setText(e.target.value); set(value(true, e.target.value)); }} /></label>}
      </div>
      {invalid || error ? <p role="alert" className="text-xs text-ds-error">{invalid ? (other ? 'Enter a duration such as 9h15 (up to 24 hours).' : 'Enter 30 minutes to 8 hours, or choose Other duration for a longer wait.') : error}</p>
        : <p role="status" className="ds-caption">Requested wait: {formatWait(current.minutes)}. This is a request only — the provider reviews it and any wait charge separately.</p>}
    </div>}
  </fieldset>;
}
