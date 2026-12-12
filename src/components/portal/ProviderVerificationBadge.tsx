import { useId, useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { listProviderBadges, type ProviderBadgeLevel } from '@/lib/provider-verification.functions';
import { usePortalPreview, usePortalQuery } from './preview-data';
const meanings = { semi: 'Current membership following a successful qualifying Provider Base Membership payment (the Network add-on alone does not qualify); not full business verification.', blue: 'Completed platform business, service, Stripe and applicable document requirements; not government endorsement or guaranteed authenticity.', gold: 'Verified with the existing qualifying Network trip and on-time payment evidence; no new trip or payout rule is implied by this badge.', none: 'Automatic verification requirements are not currently met.' };

/** Earned automatic tier with hover, focus and tap disclosure. No price is shown. */
export function ProviderVerificationBadge({ workspaceId, legacyVerified = false, level, earnedOnly = false }: { workspaceId: string; legacyVerified?: boolean; level?: ProviderBadgeLevel; earnedOnly?: boolean }) {
  const preview = usePortalPreview(); const list = useServerFn(listProviderBadges); const [open, setOpen] = useState(false); const id = useId();
  const q = usePortalQuery({ queryKey: ['provider-badges', workspaceId], queryFn: () => list({ data: { workspaceIds: [workspaceId] } }), enabled: level === undefined });
  const badge = q.data?.find(b => b.workspace_id === workspaceId);
  const value = level !== undefined ? level : badge?.level;
  const legacy = preview.active ? legacyVerified : badge?.legacy_verified ?? legacyVerified;
  if (value === undefined && !preview.active && (q.isLoading || q.error)) return null;
  if (!value && legacy && !earnedOnly) return <span className="inline-flex items-center gap-1 ds-caption text-ds-primary" title="Existing directory status; automatic business and document verification has not been established."><BadgeCheck className="size-4" aria-hidden />Directory verified</span>;
  if (!value || value === 'none') return earnedOnly ? null : <span className="ds-caption text-ds-muted">Not automatically verified</span>;
  const label = value === 'semi' ? 'Semi-Verified' : value === 'blue' ? 'Verified' : 'Super Verified';
  return <span className="group relative inline-flex shrink-0" onMouseLeave={() => setOpen(false)}>
    <span role="button" tabIndex={0} aria-label={`${label}. Show tier meaning.`} aria-expanded={open} aria-describedby={id} title={meanings[value]}
      className={`inline-flex cursor-help items-center gap-1 rounded-ds-sm px-2 py-1 ds-caption focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus ${value === 'gold' ? 'ds-badge-gold' : value === 'blue' ? 'bg-ds-primary text-ds-on-primary' : 'bg-ds-sky text-ds-primary'}`}
      onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(v => !v); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setOpen(v => !v); } if (e.key === 'Escape') setOpen(false); }}>
      <BadgeCheck className="size-4" aria-hidden />{label}
    </span>
    <span id={id} role="tooltip" className={`absolute left-0 top-full z-40 mt-1 w-64 rounded-ds-sm bg-ds-primary p-3 ds-support text-ds-on-primary shadow-lg ${open ? 'block' : 'hidden'} group-hover:block group-focus-within:block`}>{meanings[value]}</span>
  </span>;
}
