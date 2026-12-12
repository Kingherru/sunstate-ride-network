# Unpublished continuation — December 12, 2026

## #6 / #7 — directed single-leg referrals
- Staged `docs/unapplied-migrations/20261212_directed_leg_referrals_v1.sql`, version 1, **not applied**, outside the migration journal. No production flags, records or configuration changed.
- Shared-driver review carries the stable receiving workspace UUID, narrows choices to the dropped leg and fails closed if no receiver is available. Manual preparation and existing wave confirmation remain separate. Receiver retains assignment control.
- SQL persists immutable directed/broad mode and receiver, validates ownership, active bilateral connection, availability sharing and current candidate eligibility; scopes both candidate engines, offer INSERT/UPDATE, lists, direct-ID details/history/accept/respond/conversations/readmarks and notifications. Restrictive policies intersect existing access. Broad preparation/waves remain broad.
- Retained completion lock order corrected to booking-before-leg in the unapplied change. Sender resource changes do not withdraw unrelated leg referrals.
- Actual production definitions executed in ephemeral PGlite: prepare_directed_leg_referral → prepare_leg_referral → prepare_owned_trip_referral → network_create_distribution; network_send_wave; pilot_accept_offer → network_accept_offer → apply_referral_legs; assign_schedule_leg; set_booking_leg_payout; complete_schedule_leg; network_record_completion; network_settlement_sync.
- Three wholly synthetic providers/users, no hosted Auth accounts. Return-only preparation/retry persisted recipient B and return UUID. Only B received an offer; C could not discover/read/direct-ID accept/respond/message/readmark. Wrong recipient INSERT rejected. Notices to C suppressed.
- Before acceptance: no passenger/address in safe detail, no partner leg rows. After acceptance: B reads only return endpoints/patient projection; RLS hides parent trip and outbound. C sees no legs; sender sees both. B cannot assign outbound or use C's driver. Sender cannot reassign accepted return.
- Missing target, stale amount/version, safety hold, ended connection and inactive recipient denied. Same-amount acceptance retry returns already. Driver assignment retains return date and 15:17–16:02 despite submitted 12:00–13:00. Completion/recompletion/network-completion retry retains one $50 receiver settlement + $1 fee, $28 separate driver pay; outbound stays scheduled on sender driver.
- Broad preparation actual wave created B and C offers. No acceptance output was inserted.
- Evidence limitations: fixture helpers stand in for entitlement, pilot attestation, funding preparation, messaging capability/preference and external evidence. Core candidate computation, send, acceptance, leg mutation, settlement sync and notification implementation are actual definitions. Fixture tables contain only needed columns; not the full historical migration set. Invoice/funding trigger and every production trigger are not loaded. No provider test-account exception was added to production. No Stripe, transport or external notifications invoked. Single-session PGlite is not a concurrent PostgreSQL proof.

## #11 — same-tab Directory Back
- Current ReferralTable now uses retained safe sender MFN identity, preserves status-only filter and referral sub-tab URL; unused disabled completed read no longer stalls ordinary lists.
- 1280×1800 and 390×844 signed-in Master preview: Sent → negotiating (one row) → sender Directory link → browser Back returns Sent, negotiating, same row; one browser tab, no page errors.
- Private live account data was not mutated. Missing/unlisted profile fallback remains.

## #4 / #5 — Schedule
- Dated persisted leg IDs + legacy JSON stop dates included in day/week/month authorized trip reads; parent date can be outside range. Bounded reads remain subject to RLS. More than 500 returned bookings or 2000 dated-leg rows remains a bounded-result limitation.
- Individual week/month cards open leg-only detail; partner-only card never opens parent booking. Synthetic next-date split legs, outside-parent dated Multi stop and accepted partner-only detail reused by actual components.
- Day column/pool filter uses explicit per-day vehicle (including None) ahead of usual vehicle. Complete resources/legs still determine eligibility/conflicts. Status/Hide Empty do not erase available unassigned pool.
- 1280/390 preview: current-day vehicle override retains Lee column under vehicle filter; native drop while status-filtered successfully moves Mo to Lee without changing 09:00–10:00. Vehicle-clashing drop is refused, retains 07:34 and existing overlap labels. Return dropped to Jordan opens review with only Return and partner named, no send. Week partner-only detail contains only authorized leg endpoints, no Open booking; dated stop appears once. No document overflow/page errors.
- Native synthetic DragEvents exercised actual handlers, not physical finger dragging. Month-specific mobile interaction and populated hosted resource reload not separately exercised.

## #17 — payer save
- No payer form rebuild. Seven existing payer save tests pass. Existing submitPayer executed against ephemeral payer storage: staff contact update reads back name/phone/notes, makes zero rate reads/writes and no replacement INSERT.
- The storage adapter is synthetic, not full staff authorization RPC/RLS or an actual staff browser submission.

## Checks and preservation
- Command: `bunx vitest run --config vitest.isolated.config.ts tests/directed-referrals.test.ts tests/schedule-range-query.test.ts tests/schedule-range-legs.test.ts tests/payer-save-flow.test.ts tests/payer-staff-isolated.test.ts tests/schedule-assignment-only.test.ts tests/partner-availability-share.test.ts tests/network-referrals.test.ts --maxWorkers=1`
- 44 tests passed. Automatic application compilation OK; no manual build/typecheck. Existing public index and changed protected preview retain app-specific metadata.
- No publication, hosted migration, live records/config, external sends or funds.
- Other outstanding items stay separate in roadmap: Media Library #16, previous launch/financial/service activation and unrelated cleanup. No claim of complete checklist closure.

## Credits
Current request recorded 14.40 credits at the final usage check, before later/final charges. Not a finalized total.
