import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DsButton } from '@/components/ds/controls';
import { addMonths } from '@/lib/schedule-eligibility';

/** Shared presentation calendar; callers retain ownership of date filtering and scheduling. */
export function MiniMonth({ value, onPick, from = '', to = '' }: { value: string; onPick: (iso: string) => void; from?: string; to?: string }) {
  const [view, setView] = useState(value.slice(0, 7));
  useEffect(() => setView(value.slice(0, 7)), [value]);
  const first = new Date(`${view}-01T12:00:00`), lead = first.getDay(), days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${view}-${String(i + 1).padStart(2, '0')}`)];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return <div className="sched-mini" aria-label="Choose a date">
    <div className="sched-mini-head">
      <DsButton variant="ghost" size="sm" onClick={() => setView(addMonths(`${view}-01`, -1).slice(0, 7))} aria-label="Previous month"><ChevronLeft className="size-4" /></DsButton>
      <span className="ds-caption font-bold" aria-live="polite">{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
      <DsButton variant="ghost" size="sm" onClick={() => setView(addMonths(`${view}-01`, 1).slice(0, 7))} aria-label="Next month"><ChevronRight className="size-4" /></DsButton>
    </div>
    <div className="sched-mini-grid">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => <span key={`w${i}`} className="sched-mini-dow" aria-hidden="true">{w}</span>)}
      {cells.map((c, i) => c ? <DsButton variant="ghost" size="sm" key={c} aria-pressed={c === value} aria-current={c === today ? 'date' : undefined} aria-label={new Date(c + 'T12:00:00').toLocaleDateString('en-US', { dateStyle: 'full' })} data-in-range={!!from && !!to && c >= from && c <= to} className={c === today ? 'is-today' : ''} onClick={() => onPick(c)}>{Number(c.slice(8))}</DsButton> : <span key={`b${i}`} />)}
    </div>
  </div>;
}
