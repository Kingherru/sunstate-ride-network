/** Client-safe recipient matching for New Message. Candidates must already be
 *  limited server-side to ACTIVE accepted connections of the sender. */
export type RecipientCandidate = { workspaceId: string; businessName: string; personNames: string[]; emails: string[]; phones: string[]; mfnId: string | null };
export type ConnectionEdge = { workspace_a: string; workspace_b: string; active: boolean };

export const normalizePhone = (v: string) => { const d = v.replace(/\D/g, ''); return d.length === 11 && d.startsWith('1') ? d.slice(1) : d; };

/** Other workspace ids reachable through active connections only. */
export function connectedWorkspaceIds(edges: ConnectionEdge[], self: string): string[] {
  return [...new Set(edges.filter(e => e.active && (e.workspace_a === self || e.workspace_b === self)).map(e => e.workspace_a === self ? e.workspace_b : e.workspace_a).filter(id => id !== self))];
}

/** Name fields match by substring; email and phone match exactly (no partial enumeration). */
export function matchRecipients(candidates: RecipientCandidate[], raw: string): RecipientCandidate[] {
  const q = raw.trim().toLowerCase();
  if (q.length < 2) return [];
  const phone = normalizePhone(q);
  return candidates.filter(c =>
    c.businessName.toLowerCase().includes(q) ||
    c.personNames.some(n => n.toLowerCase().includes(q)) ||
    c.emails.some(e => e.toLowerCase() === q) ||
    (phone.length >= 10 && c.phones.some(p => normalizePhone(p) === phone)));
}
