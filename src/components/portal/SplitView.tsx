import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { safeCsvCell } from '@/lib/provider-export-rules';
import type { ExportColumn } from '@/lib/table-export';
import type { RecordColumn } from './RecordTable';
import './SplitView.css';

export type SplitItem = { title: ReactNode; pill?: ReactNode; sub?: ReactNode; sub2?: ReactNode };
type Props<T> = {
  /** Names the list and the detail region for assistive technology. */
  label: string; rows: T[]; rowKey: (row: T) => string;
  item: (row: T) => SplitItem; detail: (row: T) => ReactNode;
  empty?: ReactNode; initialKey?: string | null; onSelect?: (row: T) => void; listFooter?: ReactNode;
};

/**
 * Shared split view: a compact selectable list beside the selected record's details (stacked on phones).
 * Presentation only: the first available record is selected, and the selection follows whatever rows the caller passes.
 */
export function SplitView<T>({ label, rows, rowKey, item, detail, empty = 'No records match these filters.', initialKey = null, onSelect, listFooter }: Props<T>) {
  const [picked, setPicked] = useState<string | null>(initialKey);
  const list = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const disclose = (el: HTMLElement) => { if (el.scrollWidth <= el.clientWidth) return; const r = el.getBoundingClientRect(); setTip({ text: el.textContent ?? "", x: Math.max(8, Math.min(r.left, window.innerWidth - 390)), y: Math.max(8, r.top - 65) }); };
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
    <div className="psv-side"><div ref={list} onPointerOver={e => { const el = (e.target as HTMLElement).closest("small"); if (el) disclose(el); }} onPointerOut={() => setTip(null)} onScroll={() => setTip(null)} onFocus={e => { const el = (e.target as HTMLElement).querySelector("small"); if (el) disclose(el); }} onBlur={() => setTip(null)} className="psv-list" role="group" aria-label={`${label} list`} onKeyDown={onKeyDown}>
      {rows.map(row => { const key = rowKey(row), it = item(row); return <button type="button" key={key} className="psv-pick" data-split-pick={key} aria-current={key === currentKey ? 'true' : undefined} onClick={() => pick(row)}>
        <span className="psv-pick-row"><span className="psv-pick-title">{it.title}</span>{it.pill}</span>
        {it.sub != null && it.sub !== '' && <small>{it.sub}</small>}
        {it.sub2 != null && it.sub2 !== '' && <small>{it.sub2}</small>}
      </button>; })}
    </div>{listFooter}</div>
    <div key={currentKey} className="psv-detail" role="region" aria-label={`${label} details`} data-split-detail={currentKey}>{detail(current)}</div>
    {tip && <div role="tooltip" className="psv-tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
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
export function SplitProfile({ name, title, sub, pill, actions }: { name: string; title?: ReactNode; sub?: ReactNode; pill?: ReactNode; actions?: ReactNode }) {
  return <header className="psv-profile"><span className="psv-avatar" aria-hidden>{initials(name)}</span><div className="min-w-0 grow"><h2>{title ?? name}</h2>{sub && <p>{sub}</p>}</div>{pill}{actions && <div className="psv-profile-actions">{actions}</div>}</header>;
}
export function SplitActions({ children }: { children: ReactNode }) { return <div className="psv-actions">{children}</div>; }
/** Existing worksheet columns as detail facts, so a cell's content and controls stay exactly as they were. */
export function columnFacts<T>(columns: RecordColumn<T>[], row: T, ids?: string[]): SplitFact[] {
  return (ids ? ids.flatMap(id => columns.filter(c => c.id === id)) : columns).map(c => [c.label, c.render(row)] as SplitFact);
}

/** Inline tabs inside the detail pane; the first tab shows whenever another record is picked. */
export function SplitTabs({ label, tabs }: { label: string; tabs: { id: string; label: string; content: (go: (id: string) => void) => ReactNode }[] }) {
  const [id, setId] = useState(tabs[0]?.id), current = tabs.find(t => t.id === id) ?? tabs[0];
  return <div className="psv-tabbed"><div className="psv-inside" role="tablist" aria-label={label}>{tabs.map(t => <button key={t.id} type="button" role="tab" aria-selected={t.id === current?.id} data-detail-tab={t.id} onClick={() => setId(t.id)}>{t.label}</button>)}</div><div role="tabpanel" className="psv-tabpanel" aria-label={current?.label}>{current?.content(setId)}</div></div>;
}

export type CsvRows = unknown[][];
/** Excel-compatible CSV: byte-order mark, CRLF rows, every cell quoted, formula-leading cells neutralised. */
export const csvText = (rows: CsvRows) => '\uFEFF' + rows.map(r => r.map(safeCsvCell).join(',')).join('\r\n');
export function downloadCsv(name: string, rows: CsvRows) {
  const url = URL.createObjectURL(new Blob([csvText(rows)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = `${name.replace(/[^\w-]+/g, '-').toLowerCase()}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export const BOARD_PAGE_SIZE = 5;
/** Search and filter first, then five rows per page; the page number is clamped to what is left. */
export function boardPage<T>(rows: T[], q: { search: string; filter: string; page: number }, text: (row: T) => string, filterOf?: (row: T) => string | string[]) {
  const needle = q.search.trim().toLowerCase();
  const all = rows.filter(r => (!q.filter || !filterOf || [filterOf(r)].flat().includes(q.filter)) && (!needle || text(r).toLowerCase().includes(needle)));
  const page = Math.min(Math.max(0, q.page), Math.max(0, Math.ceil(all.length / BOARD_PAGE_SIZE) - 1)), start = page * BOARD_PAGE_SIZE;
  return { all, page, start, shown: all.slice(start, start + BOARD_PAGE_SIZE) };
}
export type BoardTab = { id: string; label: string; count?: number };
type BoardProps<T> = {
  title: string; sub?: ReactNode; actions?: ReactNode; banner?: ReactNode;
  tabs: BoardTab[]; tab: string; onTab: (id: string) => void;
  label: string; rows: T[]; rowKey: (row: T) => string; item: (row: T) => SplitItem; detail: (row: T, tools: { exportRecord: () => void; busy: boolean }) => ReactNode;
  searchText: (row: T) => string; searchPlaceholder?: string; filterLabel?: string; filterOf?: (row: T) => string | string[];
  note?: ReactNode; empty?: ReactNode; onSelect?: (row: T) => void; initialKey?: string | null;
  /** Replaces the list and details, e.g. while loading. */
  body?: ReactNode;
  /** `columns` feed the list download (every filtered row, all pages); `record` adds the selected record's own sections. */
  csv?: { file: string; columns: ExportColumn<T>[]; record?: (row: T) => CsvRows | Promise<CsvRows>; /** false: the page places its own record download. */ recordButton?: boolean };
};
/** One page layout for Network, Connections, Fleet & Drivers and People: heading, count tabs, toolbar, paged split view. */
export function SplitBoard<T>(p: BoardProps<T>) {
  const [search, setSearch] = useState(''), [filter, setFilter] = useState(''), [page, setPage] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => { setSearch(''); setFilter(''); setPage(0); }, [p.tab]);
  const options = [...new Set(p.filterOf ? p.rows.flatMap(r => [p.filterOf!(r)].flat()) : [])].filter(Boolean).sort();
  const view = boardPage(p.rows, { search, filter: options.includes(filter) ? filter : '', page }, p.searchText, p.filterOf), csv = p.csv;
  const cell = (v: unknown) => v == null ? '' : v;
  const exportList = () => { if (csv) downloadCsv(`${csv.file}-${p.tab}`, [csv.columns.map(c => c.label), ...view.all.map(r => csv.columns.map(c => cell(c.value(r))))]); };
  const exportRecord = async (row: T) => { if (!csv || busy) return; setBusy(true); try { downloadCsv(`${csv.file}-record`, [['Field', 'Value'], ...csv.columns.map(c => [c.label, cell(c.value(row))]), ...(await csv.record?.(row) ?? [])]); } finally { setBusy(false); } };
  const clear = () => { setSearch(''); setFilter(''); setPage(0); };
  const picked = useRef<T | null>(null);
  return <div className="psv-board" data-split-board={p.tab}>
    <div className="psv-bar"><div className="psv-grow"><h2 className="psv-title">{p.title}</h2>{p.sub && <p>{p.sub}</p>}</div>{p.actions}</div>
    {p.banner}
    <div className="psv-tabs" role="tablist" aria-label={`${p.title} sections`}>{p.tabs.map(t => <button key={t.id} type="button" role="tab" aria-selected={t.id === p.tab} data-board-tab={t.id} onClick={() => p.onTab(t.id)}>{t.label}{t.count != null && <span className="psv-count">{t.count}</span>}</button>)}</div>
    <div className="psv-panel">{p.body ?? <>
      <div className="psv-tools">
        <input type="search" aria-label="Search" placeholder={p.searchPlaceholder ?? 'Search'} value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} />
        {p.filterOf && <select aria-label="Filter" value={options.includes(filter) ? filter : ''} onChange={e => { setFilter(e.target.value); setPage(0); }}><option value="">{p.filterLabel ?? 'All'}</option>{options.map(o => <option key={o} value={o}>{o}</option>)}</select>}
        <span className="psv-grow" />
        {csv && <details className="psv-menu"><summary className="psv-btn psv-small">Download CSV</summary><div role="menu"><button type="button" role="menuitem" data-export-list disabled={!view.all.length} onClick={e => { exportList(); e.currentTarget.closest('details')?.removeAttribute('open'); }}>All filtered rows</button><button type="button" role="menuitem" data-export-record disabled={busy || !view.shown.length} onClick={e => { if (picked.current) void exportRecord(picked.current); e.currentTarget.closest('details')?.removeAttribute('open'); }}>Selected record · full details</button></div></details>}
        {p.note && <small>{p.note}</small>}
      </div>
      <SplitView<T> key={p.tab} label={p.label} rows={view.shown} rowKey={p.rowKey} item={p.item} initialKey={p.initialKey} onSelect={p.onSelect}
        empty={<>{p.rows.length ? 'No matches here.' : p.empty ?? 'Nothing here yet.'}{p.rows.length > 0 && <> <button type="button" className="psv-link" onClick={clear}>Clear filters</button></>}</>}
        listFooter={<footer className="psv-foot" role="status">{view.start + 1}–{view.start + view.shown.length} of {view.all.length}<span className="psv-grow" />{view.page > 0 && <button type="button" className="psv-btn psv-small" onClick={() => setPage(view.page - 1)}>‹ Previous</button>}{view.start + BOARD_PAGE_SIZE < view.all.length && <button type="button" className="psv-btn psv-small" onClick={() => setPage(view.page + 1)}>Next ›</button>}</footer>}
        detail={row => { picked.current = row; return p.detail(row, { exportRecord: () => void exportRecord(row), busy }); }} />
    </>}</div>
  </div>;
}
