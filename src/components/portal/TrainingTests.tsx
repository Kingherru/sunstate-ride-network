import { Link, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from 'react';
import { Award, BookOpen, FileText, PlayCircle, ShoppingBag } from "lucide-react";
import { listPublicCourses, listMyEnrollments } from "@/lib/courses.functions";
import { DsEmpty } from "@/components/ds/feedback";
import { usePortalPreview, usePortalQuery, previewBlocked } from "@/components/portal/preview-data";
import { useTrainingCart } from '@/components/training/TrainingCart';
import { ResourceViewer } from '@/components/training/ResourceViewer';
import { RecordTable, type RecordColumn } from './RecordTable';
import { groupTraining, trainingSectionId } from '@/lib/training-sections';
import { downloadCsv } from './SplitView';
import './TrainingShelf.css';

const price = (c: number) => `$${(c / 100).toFixed(0)}`;
const STATES = ['Available', 'In progress', 'Completed', 'Purchased'] as const;
type State = typeof STATES[number];
const SECTION_STATE: Record<string, State> = { 'training-available': 'Available', 'training-in-progress': 'In progress', 'training-completed': 'Completed', 'training-purchases-resources': 'Purchased' };

/** Real courses + the signed-in learner's own enrollments, as two scrollable shelves. No invented progress. */
export function TrainingTests() {
  const preview = usePortalPreview();
  const cart = useTrainingCart();
  const search = useSearch({ strict: false }) as { training?: string };
  const [viewer, setViewer] = useState(false), [term, setTerm] = useState('');
  // Earlier section links (?training=…) open the matching status.
  const [status, setStatus] = useState<State | ''>(() => SECTION_STATE[trainingSectionId(search.training) ?? ''] ?? '');
  // Personal checklist kept on this device only; never read as course progress.
  const [reviewed, setReviewed] = useState<string[]>([]);
  useEffect(() => { try { setReviewed(JSON.parse(localStorage.getItem('mfn-training-reviewed') ?? '[]')); } catch { /* unreadable list starts empty */ } }, []);
  const toggleReviewed = (id: string, on: boolean) => setReviewed(prev => { const next = on ? [...new Set([...prev, id])] : prev.filter(x => x !== id); try { localStorage.setItem('mfn-training-reviewed', JSON.stringify(next)); } catch { /* storage unavailable */ } return next; });
  const shelves = useRef<Record<string, HTMLDivElement | null>>({});
  const courses = usePortalQuery({ queryKey: ["public-courses"], queryFn: () => listPublicCourses() });
  const mine = usePortalQuery({ queryKey: ["my-enrollments"], queryFn: () => listMyEnrollments() });

  if (courses.isLoading || mine.isLoading) return <p className="ds-support" role="status">Loading training…</p>;
  if (courses.error || mine.error) return <DsEmpty title="Training is unavailable">Please try again in a moment.</DsEmpty>;
  if (!courses.data?.length && !mine.data?.length) return <DsEmpty title="No courses available right now">Your existing purchases and certificates remain in your learner area.</DsEmpty>;

  type Course = NonNullable<typeof courses.data>[number];
  type Enrollment = NonNullable<typeof mine.data>[number];
  const grouped = groupTraining(courses.data ?? [], mine.data ?? []);
  const guide = (c: Course) => c.product_kind === 'digital_guide';
  const stateOf = (c: Course): State => { const e = grouped.byCourse.get(c.id); return !e ? 'Available' : guide(c) ? 'Purchased' : e.status === 'completed' ? 'Completed' : 'In progress'; };
  const pctOf = (c: Course) => { const p = grouped.byCourse.get(c.id)?.progress; return typeof p === 'number' ? Math.max(0, Math.min(100, Math.round(p))) : null; };
  const all = courses.data ?? [];
  const visible = all.filter(c => (!status || stateOf(c) === status) && `${c.title} ${c.summary ?? ''}`.toLowerCase().includes(term.trim().toLowerCase()));
  const count = (s: State | '') => all.filter(c => !s || stateOf(c) === s).length;
  const exportCsv = () => downloadCsv('training', [['Name', 'Type', 'Status', 'Minutes', 'Price'], ...visible.map(c => [c.title, guide(c) ? 'Digital guide' : 'Course', stateOf(c), guide(c) ? '' : c.duration_min, price(c.price_cents)])]);
  const stop = (event: { preventDefault: () => void }) => { if (preview.active) { event.preventDefault(); previewBlocked(); } };

  const action = (c: Course) => {
    const s = stateOf(c), inCart = cart.items.some(i => i.id === c.id);
    if (s === 'Purchased') return <button type="button" className="tv-btn" onClick={() => setViewer(true)}><FileText className="size-4" aria-hidden />Open guide</button>;
    if (s === 'Completed' || s === 'In progress') return <Link to="/learn/$slug" params={{ slug: c.slug }} onClick={stop} className="tv-btn">{s === 'Completed' ? <><Award className="size-4" aria-hidden />View certificate</> : <><PlayCircle className="size-4" aria-hidden />Continue course</>}</Link>;
    return preview.active ? <button type="button" className="tv-btn" onClick={previewBlocked}><ShoppingBag className="size-4" aria-hidden />{guide(c) ? 'Buy guide' : 'Buy course'}</button>
      : <button type="button" className="tv-btn" disabled={inCart} onClick={() => cart.add(c, (mine.data ?? []).map(item => item.course_id))}><ShoppingBag className="size-4" aria-hidden />{inCart ? 'In cart' : 'Add to cart'}</button>;
  };
  const line = (c: Course) => { const s = stateOf(c), pct = pctOf(c);
    if (guide(c)) return c.summary || 'PDF digital guide · No exam or certificate';
    return `${c.duration_min} min · ${s === 'Available' ? `${price(c.price_cents)} one-time` : s === 'Completed' ? `Certificate valid ${c.cert_validity_months} months` : pct !== null ? `${pct}% complete` : 'Resume when ready'}`; };
  const shelf = (id: string, title: string, rows: Course[]) => !rows.length ? null : <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
    <div className="tv-shelf-title"><h2 id={`${id}-title`}>{title} <small>{rows.length}</small></h2><button type="button" aria-label={`Scroll ${title} back`} onClick={() => shelves.current[id]?.scrollBy({ left: -278, behavior: 'smooth' })}>‹</button><button type="button" aria-label={`Scroll ${title} forward`} onClick={() => shelves.current[id]?.scrollBy({ left: 278, behavior: 'smooth' })}>›</button></div>
    <div className="tv-shelf" ref={el => { shelves.current[id] = el; }} tabIndex={0} role="group" aria-label={title}>{rows.map(c => <article key={c.id} className={`tv-volume ${guide(c) ? 'tv-guide' : ''}`} data-course-state={stateOf(c)}>
      <div className="tv-cover"><b>{stateOf(c)}</b>{guide(c) ? <FileText aria-hidden /> : <BookOpen aria-hidden />}</div>
      <h3>{c.title}</h3><p>{line(c)}{!guide(c) && c.summary ? <span className="tv-summary">{c.summary}</span> : null}</p>
      <footer>{action(c)}<Link to="/shop/$slug" params={{ slug: c.slug }} onClick={stop} className="tv-link">{guide(c) ? 'Guide details' : 'Course details'}</Link><label className="tv-check"><input type="checkbox" checked={reviewed.includes(c.id)} onChange={e => toggleReviewed(c.id, e.target.checked)} />Reviewed</label></footer>
    </article>)}</div>
  </section>;

  const purchaseColumns: RecordColumn<Enrollment>[] = [
    { id: 'purchase', label: 'Course or resource', width: 330, minWidth: 220, wrap: true, render: e => e.courses.title },
    { id: 'status', label: 'Status', width: 150, render: e => e.status },
    { id: 'date', label: 'Purchased', width: 190, render: e => e.purchased_at ? new Date(e.purchased_at).toLocaleDateString() : 'Purchase date not available' },
  ];

  return <div className="tv-board" data-training-board>
    {viewer && <ResourceViewer preview={preview.active} onClose={() => setViewer(false)} />}
    <div className="tv-head"><h2>Training &amp; Resources</h2><p>Your courses, certificates and purchased guides.</p></div>
    <div className="tv-tabs" role="tablist" aria-label="Training status">{(['', ...STATES] as const).map(s => <button key={s || 'all'} type="button" role="tab" aria-selected={status === s} onClick={() => setStatus(s)}>{s || 'All'}<span>{count(s)}</span></button>)}</div>
    <div className="tv-panel">
      <div className="tv-tools"><input type="search" aria-label="Search courses or resources" placeholder="Search courses or resources" value={term} onChange={e => setTerm(e.target.value)} /><span className="grow" /><small className="tv-note">Reviewed checkmarks are your own list on this device only, not course progress.</small>{preview.active && <button type="button" className="tv-ghost" onClick={() => setViewer(true)}>Preview resource</button>}<button type="button" className="tv-ghost" disabled={!visible.length} onClick={exportCsv}>Download CSV</button></div>
      <div className="tv-library">
        {shelf('training-courses', 'Courses & certificates', visible.filter(c => !guide(c)))}
        {shelf('training-purchases-resources', 'Resource shelf', visible.filter(guide))}
        {!visible.length && <p className="tv-none">No matching titles. <button type="button" className="tv-link" onClick={() => { setTerm(''); setStatus(''); }}>Show all</button></p>}
      </div>
      <details className="tv-history"><summary>Purchase history <small>{grouped.purchases.length}</small></summary>
        <RecordTable tableId="training-purchase-history" rows={grouped.purchases} columns={purchaseColumns} rowKey={e => e.id} empty="No purchases yet." />
        {!!grouped.otherPurchases.length && <div className="mt-3"><p className="ds-label mb-2">Other purchased courses</p>{grouped.otherPurchases.map(e => <Link key={e.id} to="/learn/$slug" params={{ slug: e.courses.slug }} className="block ds-label text-ds-link underline">{e.courses.title} — {e.status}</Link>)}</div>}
        <div className="portal-toolbar mt-3"><Link to="/portal/account" search={{ section: 'membership' }} className="ds-label text-ds-link underline">Cancel provider subscription / manage billing</Link><Link to="/portal/account" search={{ section: 'membership' }} className="ds-label text-ds-link underline">Stripe Express payouts</Link></div>
      </details>
    </div>
  </div>;
}
