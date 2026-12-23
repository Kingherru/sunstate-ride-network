import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { RecordColumn } from './RecordTable';
import './SplitView.css';

export type SplitItem = { title: ReactNode; pill?: ReactNode; sub?: ReactNode; sub2?: ReactNode };
type Props<T> = {
  /** Names the list and the detail region for assistive technology. */
  label: string; rows: T[]; rowKey: (row: T) => string;
  item: (row: T) => SplitItem; detail: (row: T) => ReactNode;
  empty?: ReactNode; initialKey?: string | null; onSelect?: (row: T) => void;
};

/**
 * Shared split view: a compact selectable list beside the selected record's details (stacked on phones).
 * Presentation only: the first available record is selected, and the selection follows whatever rows the caller passes.
 */
export function SplitView<T>({ label, rows, rowKey, item, detail, empty = 'No records match these filters.', initialKey = null, onSelect }: Props<T>) {
  const [picked, setPicked] = useState<string | null>(initialKey);
  const list = useRef<HTMLDivElement>(null);
  const current = rows.find(r => rowKey(r) === picked) ?? rows[0];
  if (!current) return <div className="psv psv-empty" data-split-view><p className="ds-support">{empty}</p></div>;
  const currentKey = rowKey(current);
  const pick = (row: T) => { setPicked(rowKey(row)); onSelect?.(row); };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
    if (!step && event.key !== 'Home' && event.key !== 'End') return;
    if (!(event.target instanceof HTMLElement) || !event.target.classList.contains('psv-pick')) return;
    event.preventDefault();
    const from = rows.findIndex(r => rowKey(r) === currentKey);
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : Math.min(rows.length - 1, Math.max(0, from + step));
    const next = rows[to];
    if (!next) return;
    pick(next);
    list.current?.querySelectorAll<HTMLButtonElement>('.psv-pick')[to]?.focus();
  };
  return <div className="psv" data-split-view>
    <div ref={list} className="psv-list" role="group" aria-label={`${label} list`} onKeyDown={onKeyDown}>
      {rows.map(row => { const key = rowKey(row), it = item(row); return <button type="button" key={key} className="psv-pick" data-split-pick={key} aria-current={key === currentKey ? 'true' : undefined} onClick={() => pick(row)}>
        <span className="psv-pick-row"><span className="psv-pick-title">{it.title}</span>{it.pill}</span>
        {it.sub != null && it.sub !== '' && <small>{it.sub}</small>}
        {it.sub2 != null && it.sub2 !== '' && <small>{it.sub2}</small>}
      </button>; })}
    </div>
    <div key={currentKey} className="psv-detail" role="region" aria-label={`${label} details`} data-split-detail={currentKey}>{detail(current)}</div>
  </div>;
}

/** A dotted box around one related group of details. */
export function SplitGroup({ title, children, tone }: { title?: ReactNode; children: ReactNode; tone?: 'route' }) {
  return <section className={`psv-group${tone ? ` psv-${tone}` : ''}`}>{title && <h3 className="psv-eyebrow">{title}</h3>}{children}</section>;
}
export type SplitFact = [label: string, value: ReactNode];
/** Label/value grid; `offers` gives every figure its own dotted box. */
export function SplitFacts({ items, offers = false }: { items: SplitFact[]; offers?: boolean }) {
  return <dl className={`psv-facts${offers ? ' psv-offers' : ''}`}>{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
/** Pickup above drop-off (or any ordered stops) inside one dotted box. */
export function SplitRoute({ title, stops, note }: { title?: ReactNode; stops: { label: ReactNode; value: ReactNode }[]; note?: ReactNode }) {
  return <SplitGroup title={title} tone="route"><div className="psv-stops">{stops.map((s, i) => <div key={i} className="psv-stop"><small>{s.label}</small><p>{s.value}</p></div>)}</div>{note && <p className="psv-note">{note}</p>}</SplitGroup>;
}
export function SplitHead({ eyebrow, pill, title, sub }: { eyebrow?: ReactNode; pill?: ReactNode; title: ReactNode; sub?: ReactNode }) {
  return <header className="psv-head"><div className="psv-pick-row"><span className="psv-eyebrow">{eyebrow}</span>{pill}</div><h2>{title}</h2>{sub && <p>{sub}</p>}</header>;
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || '–';
export function SplitProfile({ name, title, sub, pill }: { name: string; title?: ReactNode; sub?: ReactNode; pill?: ReactNode }) {
  return <header className="psv-profile"><span className="psv-avatar" aria-hidden>{initials(name)}</span><div className="min-w-0 grow"><h2>{title ?? name}</h2>{sub && <p>{sub}</p>}</div>{pill}</header>;
}
export function SplitActions({ children }: { children: ReactNode }) { return <div className="psv-actions">{children}</div>; }
/** Existing worksheet columns as detail facts, so a cell's content and controls stay exactly as they were. */
export function columnFacts<T>(columns: RecordColumn<T>[], row: T, ids?: string[]): SplitFact[] {
  return (ids ? ids.flatMap(id => columns.filter(c => c.id === id)) : columns).map(c => [c.label, c.render(row)] as SplitFact);
}
