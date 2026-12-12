import { Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from 'react';
import { Award, BookOpen, PlayCircle, ShoppingBag } from "lucide-react";
import { listPublicCourses, listMyEnrollments } from "@/lib/courses.functions";
import { DsEmpty } from "@/components/ds/feedback";
import { actionCls } from "@/components/portal/PortalShell";
import { usePortalPreview, usePortalQuery, previewBlocked } from "@/components/portal/preview-data";
import { DsButton } from '@/components/ds/controls';
import { useTrainingCart } from '@/components/training/TrainingCart';
import { ResourceViewer } from '@/components/training/ResourceViewer';
import { RecordTable, type RecordColumn } from './RecordTable';
import { groupTraining, trainingSectionId } from '@/lib/training-sections';

const price = (c: number) => `$${(c / 100).toFixed(0)}`;

/** Real courses + the signed-in learner's own enrollments. No invented progress. */
export function TrainingTests() {
  const preview = usePortalPreview();
  const cart = useTrainingCart();
  const search = useSearch({ strict: false }) as { training?: string };
  const [viewer, setViewer] = useState(false);
  const courses = usePortalQuery({ queryKey: ["public-courses"], queryFn: () => listPublicCourses() });
  const mine = usePortalQuery({ queryKey: ["my-enrollments"], queryFn: () => listMyEnrollments() });

  useEffect(() => {
    const id = trainingSectionId(search.training);
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
  }, [search.training, courses.data, mine.data]);

  if (courses.isLoading || mine.isLoading) return <p className="ds-support" role="status">Loading training…</p>;
  if (courses.error || mine.error) return <DsEmpty title="Training is unavailable">Please try again in a moment.</DsEmpty>;
  if (!courses.data?.length && !mine.data?.length) return <DsEmpty title="No courses available right now">Your existing purchases and certificates remain in your learner area.</DsEmpty>;

  type Course = NonNullable<typeof courses.data>[number];
  type Enrollment = NonNullable<typeof mine.data>[number];
  const grouped = groupTraining(courses.data ?? [], mine.data ?? []);

  function courseTable(rows: Course[], id: string, empty: string) {
    const columns: RecordColumn<Course>[] = [
      { id: 'course', label: 'Course', width: 280, minWidth: 210, wrap: true, render: c => <div className="flex items-start gap-2"><BookOpen className="mt-0.5 size-4 shrink-0 text-ds-primary" aria-hidden /><div><p className="ds-label">{c.title}</p>{c.summary && <p className="ds-caption">{c.summary}</p>}</div></div> },
      { id: 'details', label: 'Details', width: 210, minWidth: 170, wrap: true, render: c => c.product_kind === 'digital_guide' ? <span>PDF digital guide · No exam or certificate</span> : <span>{c.duration_min} min · Passing score {c.passing_score}%<span className="ds-caption block">Certificate: {c.cert_validity_months} months</span></span> },
      { id: 'progress', label: 'Progress / price', width: 170, minWidth: 140, render: c => {
        const e = grouped.byCourse.get(c.id), done = e?.status === 'completed';
        const pct = typeof e?.progress === 'number' ? Math.max(0, Math.min(100, Math.round(e.progress))) : null;
        return <div>{e ? <span className="ds-label">{done ? 'Completed' : c.product_kind === 'digital_guide' ? 'Purchased' : 'In Progress'}</span> : <span className="portal-money">{price(c.price_cents)} one-time</span>}{!done && pct !== null && <><div className="mt-2 h-2 w-full rounded-ds-sm bg-ds-subtle" aria-label={`Progress ${pct}%`}><div className="h-2 rounded-ds-sm bg-ds-action" style={{ width: `${pct}%` }} /></div><span className="ds-caption">{pct}% complete</span></>}</div>;
      } },
      { id: 'action', label: 'Action', width: 240, minWidth: 200, wrap: true, render: c => {
        const e = grouped.byCourse.get(c.id), done = e?.status === 'completed';
        return <div className="flex flex-wrap items-center gap-2">
          {e && c.product_kind === 'digital_guide' ? <DsButton size="sm" onClick={() => setViewer(true)}>Open purchased PDF</DsButton> : e ? <Link to="/learn/$slug" params={{ slug: c.slug }} onClick={event => { if (preview.active) { event.preventDefault(); previewBlocked(); } }} className={actionCls}>{done ? <><Award className="mr-2 size-4" aria-hidden />View certificate</> : <><PlayCircle className="mr-2 size-4" aria-hidden />Continue course</>}</Link> : preview.active ? <DsButton size="sm" type="button" onClick={previewBlocked}><ShoppingBag className="size-4" />Buy course</DsButton> : <DsButton size="sm" onClick={() => cart.add(c, (mine.data ?? []).map(item => item.course_id))} disabled={cart.items.some(i => i.id === c.id)}><ShoppingBag className="size-4" />{cart.items.some(i => i.id === c.id) ? 'In cart' : 'Add to cart'}</DsButton>}
          <Link to="/shop/$slug" params={{ slug: c.slug }} onClick={event => { if (preview.active) { event.preventDefault(); previewBlocked(); } }} className="ds-label text-ds-link underline">{c.product_kind === 'digital_guide' ? 'Guide details' : 'Course & test details'}</Link>
        </div>;
      } },
    ];
    return <RecordTable tableId={id} rows={rows} columns={columns} rowKey={c => c.id} empty={empty} />;
  }

  function section(id: string, title: string, rows: Course[], empty: string) {
    return <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 space-y-3"><div className="flex items-baseline justify-between gap-3 border-b border-ds-border pb-2"><h2 id={`${id}-title`} className="ds-subheading uppercase text-ds-primary">{title}</h2><span className="ds-caption">{rows.length}</span></div>{courseTable(rows, id, empty)}</section>;
  }

  const purchaseColumns: RecordColumn<Enrollment>[] = [
    { id: 'purchase', label: 'Course or resource', width: 330, minWidth: 220, wrap: true, render: e => e.courses.title },
    { id: 'status', label: 'Status', width: 150, render: e => e.status },
    { id: 'date', label: 'Purchased', width: 190, render: e => e.purchased_at ? new Date(e.purchased_at).toLocaleDateString() : 'Purchase date not available' },
  ];

  return <div className="space-y-8">
    {viewer && <ResourceViewer preview={preview.active} onClose={() => setViewer(false)} />}
    {section('training-available', 'Available', grouped.available, 'You own every available course.')}
    {section('training-in-progress', 'In Progress', grouped.inProgress, 'No courses in progress.')}
    {section('training-completed', 'Completed', grouped.completed, 'No completed courses yet.')}
    <section id="training-purchases-resources" aria-labelledby="training-purchases-resources-title" className="scroll-mt-24 space-y-5">
      <div className="flex items-baseline justify-between gap-3 border-b border-ds-border pb-2"><h2 id="training-purchases-resources-title" className="ds-subheading uppercase text-ds-primary">Purchases & Resources</h2><span className="ds-caption">{grouped.purchases.length}</span></div>
      <div className="space-y-3"><h3 className="ds-label text-ds-primary">PDFs & Guides</h3>{courseTable(grouped.resources, 'training-resources', 'No digital guides are currently available.')}{preview.active && <DsButton size="sm" variant="ghost" onClick={() => setViewer(true)}>Preview resource</DsButton>}</div>
      <div className="space-y-3"><h3 className="ds-label text-ds-primary">Purchase history</h3><RecordTable tableId="training-purchase-history" rows={grouped.purchases} columns={purchaseColumns} rowKey={e => e.id} empty="No purchases yet." />
        {!!grouped.otherPurchases.length && <div><p className="ds-label mb-2">Other purchased courses</p>{grouped.otherPurchases.map(e => <Link key={e.id} to="/learn/$slug" params={{ slug: e.courses.slug }} className="block ds-label text-ds-link underline">{e.courses.title} — {e.status}</Link>)}</div>}
        <div className="portal-toolbar"><Link to="/portal/account" search={{ section: 'membership' }} className="ds-label text-ds-link underline">Cancel provider subscription / manage billing</Link><Link to="/portal/account" search={{ section: 'membership' }} className="ds-label text-ds-link underline">Stripe Express payouts</Link></div>
      </div>
    </section>
  </div>;
}
