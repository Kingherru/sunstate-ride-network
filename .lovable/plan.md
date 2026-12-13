# Direct multi-leg provider referrals — Pass 1

## Data and backend
- Trace the existing Trips → stable `trip_schedule_legs` selection → directed `trip_distributions` / `partner_referral_legs` → offer → acceptance → schedule/settlement path.
- Add a narrow, backward-compatible supported migration for directed multi-leg preparation and safe selected-leg projections. Preserve the single dropped shared-driver path, connected-recipient and eligibility checks, existing lifecycle RPCs, historical payments and settlements.
- Read current leg-specific booking values and retain separate pickup/drop-off address components. Restrict prospective reads to approved general fields; expose full offered details only to authorized participants. Keep legacy unsplit address text in street with unknown components empty.
- Verify the required hosted functions exist after migration; do not reset data or rewrite historical rows.

## Network UI
- Keep Overview’s two summaries. Give Received and Sent separate compact RecordTables, each with its own Completed Referrals section, mobile stacking and preserved deep links.
- Show only selected legs with original numbering, booking type, transportation type, route components, times, mileage, partner, original offer and status; Open leads to a shared referral detail with Back.
- Replace Offer ID with Provider ID and consolidate detail into one Negotiated Payment section plus chronological negotiation history, decline reasons, access-checked messaging and existing Accept/Counter/Decline/Edit/Remove/counter-confirmation actions.

## Verification
- Use isolated synthetic sender A / receiver B / unrelated C cases for return-only and nonconsecutive Multi Trip selections, privacy before/after acceptance, unchanged booking times, attribution, retry-deduplicated settlement and legacy totals.
- Exercise populated Admin/Provider previews on desktop and phone, focused tests and compilation. Report exact migration/files, test commands, hosted presence, and anything not exercised.
