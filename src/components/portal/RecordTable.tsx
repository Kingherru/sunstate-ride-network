import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DsCheckbox, DsButton } from '@/components/ds/controls';
import { supabase } from '@/integrations/supabase/client';
import { OverflowText } from './OverflowText';
import { usePortalPreview } from './preview-data';
import { columnWidth, fillTableWidths, readTableWidths, type TableColumnSizing } from './table-width-rules';

export type RecordColumn<T> = TableColumnSizing & {
  label: string; render: (row: T) => ReactNode; hideable?: boolean; wrap?: boolean;
  /** Opt-in header sorting; empty values always sort last. */
  sortValue?: (row: T) => string | number | null | undefined;
};
type Props<T> = {
  tableId: string; rows: T[]; columns: RecordColumn<T>[]; rowKey: (row: T) => string;
  onRowClick?: (row: T) => void; rowLabel?: (row: T) => string; empty?: ReactNode;
  mobile?: ReactNode; widths?: Record<string, number>; hidden?: string[];
  onPreferencesChange?: (hidden: string[], widths: Record<string, number>) => void;
  /** Opt-in column rearrangement from the Columns panel; the order is kept per table for the session. */
  reorderable?: boolean; initialHidden?: string[];
  /** Controlled sorting: the caller orders `rows` itself (e.g. across pages) and the table only shows the header state. */
  sort?: { id: string; desc: boolean } | null; onSortChange?: (sort: { id: string; desc: boolean } | null) => void;
};
/** Record-only desktop worksheet with a deliberate stacked layout below desktop. */
export function RecordTable<T>({ tableId, rows, columns, rowKey, onRowClick, rowLabel, empty = 'No records match these filters.', mobile, widths: externalWidths, hidden: externalHidden, onPreferencesChange, reorderable = false, initialHidden, sort: externalSort, onSortChange }: Props<T>) {
  const preview = usePortalPreview();
  const [localWidths, setWidths] = useState<Record<string, number>>({});
  const [localHidden, setHidden] = useState<string[]>(initialHidden ?? []);
  const initialHiddenRef = useRef(initialHidden); initialHiddenRef.current = initialHidden;
  const [localSort, setLocalSort] = useState<{ id: string; desc: boolean } | null>(null);
  const controlled = onSortChange !== undefined, sort = controlled ? externalSort ?? null : localSort;
  const setSort = (next: { id: string; desc: boolean } | null) => { if (controlled) onSortChange(next); else setLocalSort(next); };
  const [order, setOrder] = useState<string[]>([]);
  const [storageKey, setStorageKey] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setAvailableWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const widths = externalWidths ?? localWidths;
  const hidden = externalHidden ?? localHidden;
  const current = useRef(widths); current.current = widths;
  const columnRef = useRef(columns); columnRef.current = columns;
  useEffect(() => {
    if (preview.active || onPreferencesChange) return;
    let disposed = false;
    const apply = (id?: string) => {
      if (disposed) return;
      const key = id ? `mfn-table-widths:v1:${id}:${tableId}` : null;
      setStorageKey(key); setHidden(initialHiddenRef.current ?? []);
      try { setWidths(key ? readTableWidths(localStorage.getItem(key), columnRef.current) : {}); }
      catch { setWidths({}); }
    };
    void supabase.auth.getSession().then(({ data }) => apply(data.session?.user.id)).catch(() => apply());
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session?.user.id));
    return () => { disposed = true; data.subscription.unsubscribe(); };
  }, [tableId, preview.active, onPreferencesChange]);
  function persist(h: string[], w: Record<string, number>) {
    if (onPreferencesChange) { onPreferencesChange(h, w); return; }
    if (!preview.active && storageKey) {
      try { localStorage.setItem(storageKey, JSON.stringify(readTableWidths(JSON.stringify(w), columns))); } catch { /* Storage may be unavailable; resizing still works. */ }
    }
  }
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length + columns.findIndex(c => c.id === id) : i; };
  const ordered = reorderable && order.length ? [...columns].sort((a, b) => rank(a.id) - rank(b.id)) : columns;
  const moveColumn = (id: string, step: -1 | 1) => {
    const ids = ordered.map(c => c.id), from = ids.indexOf(id), to = from + step;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to]!, ids[from]!]; setOrder(ids);
  };
  const sortColumn = sort ? columns.find(c => c.id === sort.id && c.sortValue) : undefined;
  const sortedRows = !controlled && sortColumn?.sortValue ? [...rows].sort((a, b) => {
    const x = sortColumn.sortValue!(a), y = sortColumn.sortValue!(b), ex = x == null || x === '', ey = y == null || y === '';
    if (ex || ey) return ex === ey ? 0 : ex ? 1 : -1;
    const result = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return sort!.desc ? -result : result;
  }) : rows;
  const visible = ordered.filter(c => !c.hideable || !hidden.includes(c.id));
  const sizes = fillTableWidths(visible, widths, availableWidth);
  const renderedSizes = useRef<Record<string, number>>({});
  renderedSizes.current = Object.fromEntries(visible.map((c, index) => [c.id, sizes[index]]));
  const content = (column: RecordColumn<T>, row: T) => {
    const value = column.render(row);
    return column.wrap ? value : <OverflowText>{value}</OverflowText>;
  };
  function resize(column: RecordColumn<T>, value: number, save: boolean) {
    const next = { ...current.current, [column.id]: columnWidth(column, value) };
    current.current = next; setWidths(next);
    if (save) persist(hidden, next);
  }
  return <div className="portal-record-system min-w-0" data-record-table={tableId}>
    {(reorderable || columns.some(c => c.hideable)) && <details className="portal-record-desktop mb-3"><summary className="ds-label cursor-pointer text-ds-primary">Columns</summary><div className="flex flex-wrap gap-4 py-3">{(reorderable ? ordered : columns.filter(c => c.hideable)).map(c => <span key={c.id} className="inline-flex items-center gap-1" data-column-option={c.id}>{c.hideable ? <DsCheckbox label={c.label} checked={!hidden.includes(c.id)} onChange={event => {
      const next = event.target.checked ? hidden.filter(id => id !== c.id) : [...hidden, c.id];
      setHidden(next); persist(next, widths);
    }} /> : <span className="ds-body">{c.label}</span>}{reorderable && <><button type="button" className="portal-column-move" aria-label={`Move ${c.label} column left`} onClick={() => moveColumn(c.id, -1)}>←</button><button type="button" className="portal-column-move" aria-label={`Move ${c.label} column right`} onClick={() => moveColumn(c.id, 1)}>→</button></>}</span>)}</div></details>}
    <div ref={scrollRef} className="portal-record-desktop portal-record-scroll" tabIndex={0} role="region" aria-label={`${tableId.replaceAll('-', ' ')} records`}>
      <table className="portal-record-table text-left" style={{ minWidth: sizes.reduce((sum, size) => sum + size, 0) }}>
        <colgroup>{visible.map((c, index) => <col key={c.id} style={{ width: sizes[index] }} />)}</colgroup>
        <thead><tr>{visible.map(c => <th key={c.id} scope="col" aria-sort={c.sortValue ? sort?.id === c.id ? sort.desc ? 'descending' : 'ascending' : 'none' : undefined} className="ds-label text-ds-primary bg-ds-sky">{c.sortValue ? <button type="button" className="portal-column-sort" aria-label={`Sort by ${c.label}`} onClick={() => setSort(sort?.id === c.id ? sort.desc ? null : { id: c.id, desc: true } : { id: c.id, desc: false })}><OverflowText>{c.label}</OverflowText><span aria-hidden>{sort?.id === c.id ? sort.desc ? ' ▼' : ' ▲' : ''}</span></button> : <OverflowText>{c.label}</OverflowText>}
          <span role="separator" tabIndex={0} aria-label={`Resize ${c.label} column`} aria-orientation="vertical" aria-valuemin={c.minWidth ?? 120} aria-valuemax={Math.max(c.minWidth ?? 120, c.maxWidth ?? 520)} aria-valuenow={renderedSizes.current[c.id]} className="portal-column-resizer" onClick={event => event.stopPropagation()} onKeyDown={event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault(); resize(c, (renderedSizes.current[c.id] ?? columnWidth(c)) + (event.key === 'ArrowRight' ? 10 : -10), true);
          }} onPointerDown={event => {
            event.preventDefault(); const target = event.currentTarget; target.setPointerCapture(event.pointerId);
            const start = event.clientX; const initial = renderedSizes.current[c.id] ?? columnWidth(c);
            const move = (e: PointerEvent) => resize(c, initial + e.clientX - start, false);
            const end = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', end); target.removeEventListener('pointercancel', end); persist(hidden, current.current); };
            target.addEventListener('pointermove', move); target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end);
          }} />
        </th>)}</tr></thead>
        <tbody>{sortedRows.map(row => <tr key={rowKey(row)} tabIndex={onRowClick ? 0 : undefined} role={onRowClick ? 'button' : undefined} aria-label={rowLabel?.(row)} onClick={onRowClick ? event => { if (event.target instanceof Element && event.target.closest('button,a,input,select')) return; onRowClick(row); } : undefined} onKeyDown={onRowClick ? event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onRowClick(row); } } : undefined} className={onRowClick ? 'cursor-pointer hover:bg-ds-hover' : ''}>
          {visible.map(c => <td key={c.id} className="ds-body" data-cell-wrap={c.wrap ? 'true' : undefined}>{content(c, row)}</td>)}
        </tr>)}{rows.length === 0 && <tr><td colSpan={visible.length} data-text-wrap>{empty}</td></tr>}</tbody>
      </table>
    </div>
    <div className="portal-record-mobile">{mobile ?? <ul className="divide-y divide-ds-border">{sortedRows.map(row => <li key={rowKey(row)} className="py-4 min-w-0">
      {onRowClick && <DsButton variant="ghost" onClick={() => onRowClick(row)}>{rowLabel?.(row) ?? 'Open details'}</DsButton>}
      <dl className="grid gap-3">{visible.map(c => <div key={c.id} className="min-w-0"><dt className="ds-label font-bold text-ds-primary">{c.label}</dt><dd className="ds-body mt-1 min-w-0" data-text-wrap>{c.render(row)}</dd></div>)}</dl>
    </li>)}{rows.length === 0 && <li className="py-4 ds-body">{empty}</li>}</ul>}</div>
  </div>;
}