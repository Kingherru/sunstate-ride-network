import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { DsButton, DsField, DsInput } from '@/components/ds/controls';
import { getOwnProviderProfile, saveAdditionalFees } from '@/lib/provider-profile.functions';
import { centsFromInput, dollars } from '@/lib/rate-book-v2';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';

/** Optional named fees the business may charge. A reference list for staff and quotes; it is never added to a trip automatically. */
export function AdditionalFees({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const preview = usePortalPreview(), qc = useQueryClient(), get = useServerFn(getOwnProviderProfile), save = useServerFn(saveAdditionalFees);
  const q = usePortalQuery({ queryKey: ['provider-profile-own', workspaceId], queryFn: () => get({ data: { workspaceId } }), enabled: !preview.active && canEdit });
  const [rows, setRows] = useState<{ label: string; amount: string }[]>([{ label: '', amount: '' }]), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const saved = preview.active ? undefined : q.data?.additionalFees;
  useEffect(() => { if (saved) setRows(saved.length ? saved.map(f => ({ label: f.label, amount: dollars(f.cents) })) : [{ label: '', amount: '' }]); }, [saved]);
  const locked = !canEdit || preview.active || busy;
  async function submit() {
    if (preview.active) return previewBlocked();
    const filled = rows.filter(r => r.label.trim() || r.amount.trim()); const fees = [];
    for (const r of filled) { const cents = centsFromInput(r.amount); if (!r.label.trim() || cents == null) { setMessage('Give each fee a label and a dollar amount with up to two decimals.'); return; } fees.push({ label: r.label.trim(), cents }); }
    setBusy(true); try { await save({ data: { workspaceId, fees } }); await qc.invalidateQueries({ queryKey: ['provider-profile-own', workspaceId] }); setMessage('Additional fees saved.'); } catch { setMessage('Additional fees could not be saved.'); } finally { setBusy(false); }
  }
  return <section className="portal-business-section"><div className="portal-business-heading sv2-head"><h2 className="ds-subheading uppercase">Additional Fees That May Be Charged</h2><span className="sv2-pill">Optional</span></div><div className="portal-business-body space-y-3"><fieldset disabled={locked} className="min-w-0 space-y-3">
    {rows.map((r, i) => <div key={i} className="sv2-grid2"><DsField label="Other Fee Label">{p => <DsInput {...p} placeholder="Weekend pickup" maxLength={80} value={r.label} onChange={e => { setMessage(''); setRows(rows.map((x, n) => n === i ? { ...x, label: e.target.value } : x)); }} />}</DsField><DsField label="Amount ($)">{p => <DsInput {...p} inputMode="decimal" placeholder="0.00" className="portal-money-input" value={r.amount} onChange={e => { setMessage(''); setRows(rows.map((x, n) => n === i ? { ...x, amount: e.target.value.replace(/[^0-9.]/g, '') } : x)); }} />}</DsField></div>)}
    <div className="flex flex-wrap items-center gap-2"><DsButton type="button" size="sm" variant="secondary" disabled={rows.length >= 10} onClick={() => setRows([...rows, { label: '', amount: '' }])}>+ Add Fee</DsButton><DsButton type="button" size="sm" onClick={() => void submit()}>{busy ? 'Saving…' : 'Save Fees'}</DsButton></div></fieldset>
    <p role="status" className="ds-caption">{preview.active ? 'Preview only — nothing is saved.' : !canEdit ? 'Only the business owner or an account administrator can change these.' : message || 'Kept as a reference list. These are not added to a trip or invoice automatically.'}</p>
  </div></section>;
}
