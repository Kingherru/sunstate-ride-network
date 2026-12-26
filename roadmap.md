# Launch Pass 10 and Pass 1–9 gaps (done Dec 19, unpublished preview; hosted database changes applied)
- [x] Driver Settings: read-only licence (last four, expiry, status, file on record) and assigned active Fleet vehicles per connected provider; "No vehicle assigned"; loading, empty and failure states kept apart. Journaled `0191`.
- [x] Provider Settings: four groups over the six sections; earlier section links land on their group; Marketplace radius under Team & operations.
- [x] Expired-document alert shared by Media Library, Notifications and the header bell (Open document / Dismiss for 7 days); general library files replaceable in place (`0191`); vehicle file slots applied unchanged (`0192`).
- [x] Driver and Provider schedules Sunday–Saturday with Today from the Florida operating zone; earnings weeks unchanged. Driver legs show stored state, ZIP, unit, building and entry code for live assignments only (`0193`).
- [x] Booking form: City, State and ZIP always shown for pickup and drop-off; each added leg has optional unit and building access code.
- [x] Main-trip pickup and drop-off unit and entry code stored, converted to the trip and shown to the assigned driver of each leg (`0194`); licence issuing state in Fleet and the driver's own licence file in Driver Settings.
- [ ] Issuing state of a driver's licence is not stored in Fleet, so it reads "Not recorded".
- [ ] The bell shows the expired-document indicator and label and opens Notifications, where the two actions are; it has no drop-down of its own.
- [ ] Not exercised: real signed-in provider, facility, patient or driver accounts (the sandbox is signed in as the owner, who has no active provider workspace and no driver link); hosted uploads, replacements, dismissals, referrals, settlements or payments; the PostgreSQL race script. 37 older test files (59 tests) were already failing before this request and were left as they are.

# Launch Pass 9 — Network detail, Connections, Media Library (done Dec 19, unpublished preview; hosted database change applied)
- [x] Referral detail (Received and Sent): compact field/value grid and a leg worksheet with original leg numbers, direction labels, unknown vs. shared-after-acceptance values; shared resizing, column choices and stacked phone rows.
- [x] Connections: Contractor relationships and Disconnect are full buttons; outgoing request action reads Withdraw; sharing defaults/overrides unchanged (already journaled 0182).
- [x] Media Library: All / Documents / Images, gallery and list, one-row Category / Expiration / Upload, statuses Not Needed / Good / Expired, per-person expired-document alert with Dismiss for 7 days.
- [x] Journaled `0190_media_library` applied: `provider_media`, `media_expiry_notices`, alert read/dismiss functions, three added storage rules. Hosted read-only check: both tables protected and empty, internal functions closed, buckets still private, 13 storage rules (10 earlier + 3).
- [x] 81 focused tests pass (10 isolated media, 3 referral detail, plus related referral, connection, sharing and upload suites); desktop and phone preview checks pass.
- [ ] Not exercised: a real signed-in upload, open or dismissal against hosted storage (would create production rows/files); sending/accepting a referral or connection between real accounts.
- [ ] Limits: alerts appear on the Media Library page only (no bell entry, no email/text); credential alerts cover the owner's own business-linked credential documents; driver identification and vehicle files carry no expiration date so never alert; vehicle file slots remain staged.

# Five-pass Network / Connections / Credentials / Marketplace / Earnings plan (approved Dec 16)
Passes 2A–5 are recorded for later approval only: no implementation, migration or hosted change has been made for them.

## Pass 1 — Direct referral correction (done, unpublished preview)
- [x] Lovable regression 1 — Share form in Reservations: operating the embedded form in a compact trip row opened trip details. Acceptance: amount, expiration, provider selector, leg checkboxes, payment acknowledgment, submit and Cancel work by mouse and keyboard without opening trip details; normal row click and Enter still open details; one-leg shared-driver drop unchanged. Fixed structurally (form rendered outside the row with an event boundary; Escape/Cancel close it). Verified on the actual compact list with a populated synthetic booking.
- [x] Referrals Received and Referrals Sent are top-level tabs beside Overview, each with its own records and its own Completed section; earlier links land on the matching tab.
- [x] Per offered leg: individually selectable, sortable and rearrangeable column keys for pickup and drop-off street, city, state, ZIP (text), apartment/suite, building/access code, pickup, appointment and estimated drop-off times, original leg number and mileage; exact parts read "Shared after acceptance" before acceptance and old data reads "Not recorded". Export preparation only, no new exporter.
- [x] Row/Open shows the shared referral details inline with Back restoring the originating tab (or Overview); Distribution and Matching sections removed, one Negotiated Payment section, chronological history, role/status actions and counterpart messaging kept.
- [x] Checks: 4 new column tests + 27 related referral tests passed; desktop and phone preview checks passed for return-only and nonconsecutive Multi Trip in both directions; typecheck passed.
- [ ] Not exercised: hosted referral send/accept (no real referrals exist), column order is kept for the current visit only (saved order across sign-ins needs additional budget), column keys follow offered-leg position with the original leg number in its own column.

## Pass 2A — Connections / Messaging (done Dec 16, unpublished preview; hosted database changes applied)
- [x] Lovable regression 2 fixed. Staged files compared with the journal and hosted schema; only the needed pieces were promoted through the migration journal: `0181_driver_provider_messaging` (three private driver conversation/message/read tables and seven access-checked functions), `0183_driver_connection_readers` (two read-only driver readers for the Driver Connections tab). Hosted presence, sign-in-only execute grants and no direct table access verified read-only; all new tables hold 0 rows.
- [x] Still staged on purpose (not applied): New-connection notices/trigger, the membership-evidence change, tier visibility for connections, and the three administrator connection functions.
- [x] A failed driver inbox no longer hides business recipients or throws away the business unread count; Messaging shows a specific notice instead. Mark All as Read now includes driver conversations and is offered in the Driver portal; the Driver sidebar shows its own unread count.
- [x] Contact sharing: `0182_connection_contact_sharing`. Two independent default-off switches in Network Overview for connections accepted afterwards; per-connection Share my email / Share my phone in Connections; each side's choice is stored separately and enforced in the server response the other side reads. Existing connections and explicit choices are untouched; ended connections disclose nothing; not a public directory switch.
- [x] Toolbar: New Message, Mark All as Read, category and search together above the list; centered empty state; Close on the right (Back on phones); archive and role availability unchanged.
- [x] Isolated synthetic checks (real server helpers against the applied migration files): 9 sharing/driver-messaging tests plus 23 related connection/messaging tests pass — connected recipients before any message, open twice → one chat, send/reply/reload, unread for recipient only, read sync, W-2/W-9 rules, ended-connection read-only history, stranger denial, defaults off/off, each switch alone, override kept, what the other side sees.
- [x] Preview desktop/phone: Provider Messaging toolbar/thread/Close, Network Overview switches, Connections overrides, Driver Messaging. Real signed-in entry points loaded without errors: /portal/messaging, /portal/network (both defaults read back off).
- [ ] Not exercised: sending between real hosted accounts (hosted has 0 active connections and 0 connected drivers; no real users were messaged); Patient and Facility/Hospital real sign-ins (same shared screen, checked through the provider and preview paths only); Admin Business Conversations compose (unchanged, read-only by design); Admin Connections still needs its staged functions; /portal/connections shows "active account required" for the owner's own sign-in, as before.

## Pass 2B — Credentials / Fleet documents (done in preview; unpublished)
- [x] Lovable regression 3 fixed. Cause: the credential and driver's-license screens called a private-file access check, a stored file name and an in-place replace that existed only in staged SQL.
- [x] Applied `0184_pass2b_credential_driver_documents` through the migration journal: the access check (signed-in only), credential file name, and in-place replacement of a driver's identification file with an identity guard. Not promoted: Media Library table, expiry notices, storage rules, vehicle slots. No rows changed.
- [x] Owners open their own credential documents under the existing row and storage rules, so documents saved before file names or business linkage still open and can be replaced.
- [x] Isolated synthetic checks (`tests/pass2b-documents-isolated.test.ts`, real server methods against the journaled 0176 + 0184 files, hosted-like storage rules): new insurance credential with attachment → open → replace on the same credential → open new version; older document without a name; license upload → open → replace (by an admin member) → reopen on the same record; failed and stale replacements keep the previous file; other businesses denied. 7 tests, plus 22 related upload tests.
- [x] Hosted metadata verified read-only: new columns, access check (anonymous cannot call), replace rule and guard present; storage rules unchanged (10); general library table still absent.
- [ ] Not exercised: a real signed-in upload against hosted storage (would create production test rows/files); Dropbox (not configured, no external calls); browser click-through with real files.
- [ ] Known limits: owners cannot delete files in the shared credentials storage folder, so a replaced or removed credential file stays stored privately (unreachable from the credential) — needs a separately approved owner-delete rule. The Media Library page and vehicle file slots still depend on staged changes.

## Pass 3 — Marketplace posting (built, unpublished; preview click-through still to run)
- [x] Journaled migration `0185_marketplace_listings` applied: postings (stable `MKT-` listing ID, original leg numbers in booking order, one total Original Offer in cents), per-provider search radius (default 100, max 200), feed measured from the viewer's own verified operating base to the first offered pickup.
- [x] Share with network offers Connection / Marketplace; direct referral and the one-leg shared-driver flow unchanged.
- [x] Network Overview: Marketplace Trips table below the referral summaries (auto-refresh every 20 s and on focus), contact-sharing controls kept. Settings → Team & Operations: Marketplace search radius.
- [x] 7 isolated tests through the real server methods and the journaled SQL (`tests/marketplace-isolated.test.ts`): return-only, reversed nonconsecutive Multi Trip, retry/duplicate, 99.9/100.2/199.5/200.4 mile boundaries, missing pickup location, missing/unverified base, privacy of the prospective-provider response.
- [ ] Not yet done: desktop/phone preview click-through of the Share form, table, Settings save and open-page refresh (the check was written but the sandbox browser was signed out when credits ran out); read-only confirmation of hosted function grants; index on the listing's provider column.
- Limits: no hosted booking has stored coordinates and no provider has a verified operating base yet, so hosted postings rely on address lookup and the hosted list stays empty until a base is verified. Posting does not create a referral; accepting/countering is Pass 4.
- [x] Range correction (journaled `0186_marketplace_listing_ranges`, applied): listing cards carry only one-hour windows anchored on the preceding half hour (08:18 → 8:00–9:00 AM, 08:47 → 8:30–9:30 AM, midnight rollover marked) and five-mile bands (12.4 → 10–15 mi) for every offered leg and for base-to-first-pickup; list order uses the band; exact radius eligibility, amount, expiry and booking rows unchanged. 8 isolated tests (two synthetic viewers, 100 vs 200, return leg and Multi Trip, booking stays exact, no exact time/miles in any response); desktop and phone preview list + detail checked; hosted function metadata confirmed read-only (0 listings).
- [ ] Still not exercised: Share form posting click-through, Settings radius save and open-page discovery of a new posting in a browser; any hosted posting.

## Pass 4 — Marketplace accept, counter and award (built, unpublished)
- [x] Journaled `0187_marketplace_award` applied; hosted read-only check: five actions callable by signed-in users only, helper functions and the three Marketplace tables closed to direct access, 0 listings / referrals / settlements.
- [x] Accept the posted total, one counter total for all offered legs, poster confirmation of one specific current counter, dated history, withdraw / expired / stale / other-winner results, Request Connection through the existing Connections request.
- [x] Award is one transaction through the existing referral records, `apply_referral_legs` and the settlement trigger; booking row locked before the listing. Existing referral safeguards still apply.
- [x] One listing page by ID (`?listing=`) reached in the same tab from Trips (in-place posting confirmation → View listing), Network Overview, Marketplace Received and Marketplace Sent, with role-based actions, immediate status and Back. Populated preview uses the same components.
- [x] Tests run: `tests/marketplace-award-isolated.test.ts` 6 on PGlite and 7 on a local PostgreSQL server with independent sessions (`tests/marketplace-pg.sh`); 39 earlier Marketplace, direct-referral, referral-column, network and connection tests; preview click-through on desktop and phone (accept $124, counter, confirm $138, another provider won, both lists, posting from Trips, no reload, no second tab, no overflow).
- Limits: no hosted posting, response or award was made. On the hosted database an award is refused today by the existing referral safeguards (nearby-matching switch off, provider consent, owned trip invoice, active fleet); those were read, not exercised. The live (non-preview) screens were not clicked through with two real accounts. Loser/unavailable states are not pushed as notifications; the open page refreshes every 10 s.

## Pass 5 — Earnings & Payments (not started; needs approval)
- [ ] Dates as MM/DD/YY with the calendar on the left; remove the current-time line.
- [ ] Separate settlement columns for account type, name, ID and direction.
- [ ] Accepted referral amounts reconcile with settlements.

# Per-leg driving mileage
- [x] Linked existing Google Maps connection; applied 0179 per-leg mileage storage/projection and 0180 locked service-only save guard.
- [x] Calculated and saved 7 leg distances across 4 hosted bookings; the remaining synthetic test booking has unlocatable addresses and was left unchanged.
- [x] Wired owned booking creation/retry, bulk booking save, detail update and authorized referral preparation; no map calculation on page reads and no fare/payment changes.
- [x] 29 focused rule/isolated SQL tests passed; hosted readback confirmed 4 of 5 bookings and 7 routed legs, with saved-mileage referral projection present. Harness build OK.
- [x] No hosted end-to-end booking-save UI or publication; the published website's save code remains its previous version. One unrelated preexisting overlap test fails when included; no overlap rule changed.

# Approved direct multi-leg provider referrals — Pass 1
- [x] Traced and corrected authoritative booking-leg selection through directed distribution, offers, acceptance, schedule and settlement; preserved the shared-driver one-leg path.
- [x] Added structured per-leg route/address projections with prospective privacy and honest legacy/mileage fallbacks.
- [x] Built Received/Sent tables, scoped Completed Referrals and shared referral detail/actions in actual and preview Network UI; compact booked trips expose the existing referral action.
- [x] Applied `0178_directed_multi_leg_referrals` through the supported flow and verified the four new hosted functions and two directed columns; no historical bulk rewrite or reset.
- [x] Twelve isolated directed lifecycle/privacy/retry tests plus related suites passed; populated desktop/phone Network and booked-trip form previews and compilation passed. No hosted referral writes, notifications, financial execution or publication.

# Approved final cleanup pass 3/3 — Media Library and Training
- [x] Media Gallery/List views share one authorized private dataset with thumbnails/document tiles, filters, expiry/status and opening.
- [x] Verified current schema lacks media_access/media_expiry_sweep/vehicle_media_access, provider_media/vehicle_media, provider_credentials.document_name and driver document updated_at; library opening remains dependent on #22 staged updates.
- [x] Training uses compact Available/In Progress/Completed/Purchases & Resources sections with existing deep links, cart and certificates.
- [x] Synthetic desktop/phone views and compilation pass; no hosted purchases/uploads/config changes or publication.
- [x] Confirmed in code and tests that one payer can simultaneously link to a patient and contact; relationship model unchanged.

# Approved final cleanup pass 2/3 — Network and Earnings
- [x] Network Overview only recent received/sent summaries; Referrals uses Received/Sent equal panels and full-width Completed, all with four columns and mobile stacking.
- [x] Removed duplicate Network modules; directory profiles resolve in Connections with working Back links and legacy referral/payment deep links retained.
- [x] Trip Earnings has a compact four-column stored-entitlement table, separate W2/W9/referral totals, no settlement-as-wages or duplicate entitlement counting, and existing driver/settlement drilldowns.
- [x] Settlement hold/payment details remain in their rows/dialogs; real Stripe buttons, summary colors/date filters, exports and Payout History retained.
- [x] Thirty-two focused tests plus desktop/phone synthetic Network/Earnings checks passed, including mixed totals, directory Back, driver drilldown, hold details, Stripe navigation and Payout History; build OK.
- [x] No migration, hosted financial action, live data/config change or publication. Hosted trip-earnings reads and real Stripe destinations were not exercised.

# Approved final cleanup pass 1/3 — Connections and People
- [x] Shared actual/preview Connections: two content tabs, Add Connection button, four compact columns and preserved contractor/Admin workflows.
- [x] Shared actual/preview People: individual creation, four columns, standalone records and reciprocal linking/unlinking through existing authorized handlers.
- [x] Removed duplicate Provider/Customer Notifications sidebar entries while preserving bell access and deep links; Driver remains unchanged because its shell has no notification bell.
- [x] Fourteen focused tests passed; synthetic desktop/phone Provider, phone Facility and desktop Admin previews passed Add forms, link controls, requests, sharing and navigation with no overflow/page errors.
- [x] No new migration or staged dependency. Hosted save persistence was not exercised; no hosted writes/config, real messages or publication.

# Approved #20 pass 2 — categorized messaging and driver chat
- [x] Shared category-filtered inbox with active recipients even before a first message; Providers, Contractors, Employees W2, Facilities and Patients as applicable.
- [x] Verified driver-owned W-2/W-9 private chats, current-relationship send gates and retained participant-only history; dual-role sender perspective is explicit.
- [x] Existing active connections, New connection notices, category rows and Connections Message resolve to the same deduplicated chat; retries dedupe chats, driver messages and notices.
- [x] Sixty-one focused tests passed, including actual isolated server send/reload, W-2/W-9 gates, stale/revoked direct calls, cross-provider denial, both-side business revocation and notification dedupe/deep links.
- [x] Synthetic desktop/phone Provider, Driver, Facility and Patient previews passed category counts, no-message recipients, mobile navigation, ended read-only history and overflow/page-error checks.
- [x] Staged only: docs/unapplied-migrations/20261212_connections_pass20_messaging_v2.sql after pass20_v1. No real messages, hosted writes/config or publication.
- [ ] Live activation remains unverified until both staged #20 migrations are applied; Admin/support implementation is preserved but was not separately browser-tested, and no hosted send/reload or real notification click was exercised.

# Backlog only
- [ ] #21 Postlaunch provider AI.
- [ ] #22 Prelaunch existing credentials/Fleet regression: support the currently deployed schema safely without requiring unapplied migrations; no live migration approval.

# Approved #20 pass 1 — centralized Connections
- [x] Shared compact Connections above Messaging for Provider, Patient/Facility, Driver and Admin; active relationships, Incoming/Outgoing requests, inline directory, sharing boundaries, disconnect and authorized Message links.
- [x] Legacy Network/Settings/People connection destinations redirect to the shared page; contractor relationships remain available from Provider Connections without changing referral workflows.
- [x] Earned Semi-Verified/Verified/Super Verified badges precede provider names with hover/focus/tap explanations; Connected remains separate.
- [x] Authoritative membership evidence uses configured $20 Base and approved $15 legacy Base only; rejected $10 and other amounts. No hosted subscription rows existed to validate payment evidence.
- [x] Synthetic desktop/phone checks passed for Provider, Patient, Facility, Driver and Admin: navigation order, tabs, requests, directory match/no-match, badge placement/explanation and no overflow/page errors.
- [x] Forty-eight focused tests passed, including W-2 automatic links, per-provider W-9 acceptance, verified driver invitations, Admin scope/audit/denial and amount/tier access rules.
- [x] Staged only: docs/unapplied-migrations/20261212_connections_pass20_v1.sql for Admin/driver RPCs, connected tier visibility and exact payment evidence. No hosted writes/config/publication or real messages.
- [x] Pass 2 completed above. Live Admin/driver/badge flows still require the staged migrations.

# Optional driver and vehicle upload slots
- [x] One optional Driver’s license slot per saved driver and independent optional Vehicle insurance / Photo 1 / Photo 2 / Photo 3 slots per saved vehicle.
- [x] Reused CompactUploadRow and private Media Library references; existing linked insurance credentials and uploads remain untouched.
- [x] Staged-only vehicle media permissions/storage rules in 20261212_vehicle_media_slots_v1.sql; no hosted migration or publication.
- [x] Nineteen focused tests passed for slot/record independence, cross-provider and cross-slot denial, retry, deletion, Media Library references and empty add/edit saves; desktop/phone synthetic preview passed.

# Compact upload rows and Messaging #18 inspection
- [x] One shared compact upload/open/Edit/Replace/confirmed-Delete row for Driver’s license and provider credential Document fields.
- [x] In-place replacement, failed-replacement preservation, retry, shared credential references, Media Library refresh and cross-provider isolation covered by isolated database checks.
- [x] Fifteen focused tests passed; synthetic desktop/phone preview exercised upload, open action, replacement and cancel/confirm delete without saving hosted data.
- [x] Migration staged only: docs/unapplied-migrations/20261212_compact_upload_rows_v1.sql, after media_library_v1. Dropbox remains unconfigured.
- [ ] #18 follow-up preview: Business Messaging has no New Message recipient lookup; add authorized name/phone/email matching, no-match handling and reuse of the existing conversation workflows.

# Approved checklist #1 and #2 only
- [x] Earnings soft eight-tile layout and shared blue date/time panel; existing date filters retained.
- [x] Schedule shared blue/white mini calendar; interactions retained.
- [x] Desktop/phone synthetic preview: date zeros/restoration, highlighted range, month/day keyboard interactions, tile states and no horizontal overflow; 28 focused existing tests passed.
- [ ] #16 Media Library queued for the end; explicitly excluded from this pass.

# Stripe Settings walkthrough and Earnings dashboard access
- [x] Reuse owner-authorized fresh dashboard links on Earnings; retain no-save preview and test gates.
- [x] Correct onboarding return to Settings section; isolated owner/resume/denial tests.
- [ ] Stripe-hosted test walkthrough: blocked by missing activation and owner-approved liability configuration.

# Current approved billing, payer rates and private storage pass
- [x] Owner subscription period-end cancellation and shared Purchase History entry; existing webhook sync untouched.
- [x] Owner Accounts v2 Express onboarding/resume/dashboard; all real creation remains off, test/liability configuration pending.
- [x] Optional payer rates reuse locked append-only versions and existing quote/invoice snapshots; identity/rate failures retain retry ID.
- [x] Dropbox private employee and business-credential upload/read, provider authorization and failed-save cleanup; old storage retained.
- [x] 40 focused Vitest checks plus 17 existing Bun invoice/entitlement checks; desktop/390 preview payer controls, history links, employee selector checked; no real writes/services/publication.
- [ ] External acceptance: Dropbox OAuth credentials missing; Stripe test activation/liability unapproved. No real Stripe cancellation, account, Dropbox file or issued invoice tested. No-save preview never persists.

# Approved Network wireframes and compact sidebar placement
- [ ] Two Network tabs: referral overview/full lists/details and reusable Provider Directory with connection requests.
- [ ] Independent scrolling panels, today's legs, suggested provider, booking/leg referral action, and retained Network tools.
- [ ] Overview-row desktop sidebar toggle with persistent collapsed state; existing mobile and non-Overview shells unchanged.
- [ ] Verify synthetic admin preview and signed-in route, desktop/phone navigation, focused tests/build; no live requests or publishing.

# W-9 and referral driver trip responses
- [ ] Persist leg-scoped Accept/Decline after authorized placement; show offered payout and safe Fulfilled state after reassignment.
- [ ] Reuse live Driver Portal and read-only preview; leave regular driver assignment and Network permissions unchanged.
- [ ] Verify isolated response/retry/reassignment/privacy rules, desktop/phone presentation, and commit without sends or publishing.

# Current focused Driver Portal pass
- [x] Selected local Day/Week/Month Schedule ranges and separate all-history Earnings reads.
- [x] Own Settings: linked Fleet identity/availability, private base and clock preference; verified contact safeguards.
- [x] Shared read-only preview; 33 focused tests (6 actual SQL isolated tests, 2 long-history pagination tests); 1280/390 preview and real signed-in empty /driver read checks.
- [x] App checks passed; commit at final handoff; no live messages or publication.

# Step 1: canonical legs foundation (current)
- [x] Stable leg rows reconciled from booking create/edit; per-leg status, completion, payout cents, performing provider; leg-scoped referrals and idempotent accept (DB).
- [x] Schedule leg details: payout W-2/W-9 + Complete leg; partner legs on board.
- [x] Share dialog: choose one/several/all legs.
- [x] Isolated DB test: two drivers/two payouts, referred return, independent completions, retries, partner scope; unit tests; commit.

# Step 2: Driver Portal (wired; visual stage next)
- [x] Link existing driver by saved phone/email + verified login (safe invite, no duplicates); Fleet shows pending/connected/remove; revoke one provider relationship keeping history, flag future assignments.
- [x] Driver Portal tabs: Schedule (own legs, working days, provider name) and Earnings (payout per completed leg; daily/weekly/monthly/yearly).
- [x] Provider reporting reconciles the same legs, legacy totals preserved.
- [x] Admin read-only Driver Portal Preview using same screens.
- [x] Verify split round trip, access segregation, reload, retries; no live notices or publishing.

# Schedule leg board + Fleet sharing (current)
- [x] Independent leg storage, overlap-allowed save with warning, off-duty/vehicle blocks (rolled-back DB check).
- [x] Fixed trip-update safety check that blocked every trip change.
- [x] Browser checks (synthetic preview): layout, header colors, pastel blocks, list icon, details, overlap, independent legs, 10/100 columns at 1280/768/390.
- [ ] Waiting on approval: partner sharing toggle location proposal (Fleet & Drivers); avoid-driver editor proposal only.

# Homepage full-screen photo slider
- [x] Make the opening photo edge-to-edge and screen-filling on phones.
- [x] Add the confirmed passenger-assistance photo with gentle directional fades on mobile and desktop.
- [x] Provide accessible previous/next, pagination, swipe and reduced-motion behavior; verify phone, tablet and desktop.

# Mobile menu and sign-in button presentation
- [x] All seven mobile menu navigation links rendered as full-width outlined buttons matching Book a Trip / Call Us / Sign In.
- [x] "Back to website" on the sign-in page and shared auth layout rendered as an outlined button.
- [x] Verified at 320/390/768/1280: visible frames, no clipping or horizontal overflow; typecheck clean.

# Current Provider Schedule independent-leg redesign
- [ ] Stable per-leg persistence and legacy/referral projection; authoritative overlap-permitted manual/batch assignments with eligibility and vehicle constraints retained.
- [ ] One compact sticky scrollable board, matching blue filters, neutral roster cards, leg rows and accessible detail actions.
- [ ] Isolated persistence and notice tests; actual mouse/tap/reload and 10/100-column desktop/tablet/phone checks.
- [ ] Report verified results, external blockers and commit; no live records, services, notices or publication.

# Approved Provider Schedule roster and batch pass
- [x] Acceptance continuation from c90fe65c: mobile/tap, clock/date, batch and saved-contact notice checks; scoped fixes and preview commit.
- [x] Compact native dates/times; exactly two upper lists, full street/city values and ordered Multi Trip/Child Care examples.
- [x] Independent provider/date roster; retained drivers; 12/24 preference; split daily schedules and pointer/keyboard divider.
- [x] Reviewed recommendations and atomic batch confirmation; overlap/stale/duplicate/concurrent retry checks in isolated PGlite. The underlying assignment core is represented by a local conflict-checking fixture, not a full copy of production RPCs.
- [x] Saved-contact email/SMS paths, consent, dedupe, terminal suppression, failed-channel retry/status and uncertain-SMS hold; actual server module tested with fake records/transport. Live launch flag independently confirmed OFF.
- [x] Signed-in Master synthetic preview: real mouse driver roster/assign/reassign/return, mobile taps/unschedule, confirmed five-item batch, one approved referral, month drilldown, all five filter controls, divider, 24-hour Settings cache readback and native value correction/clearing. Widths 1280/768/390: no horizontal overflow or page errors. Normal /portal/schedule opened; no live record was mutated.
- [x] 88 scoped tests passed. Broader trip-form-cleanup run: 19 passed, one existing Reservations presentation assertion failed (hideScheduling occurrence count); deferred unchanged outside this pass.
- [ ] External SMS setup: available Twilio connection is missing; authorized SMS sender, required provider registration and saved SCHEDULE_SMS_FROM needed. Live notices must remain OFF until separately approved.
- [ ] Live Maps and deployed email/SMS acceptance: unavailable here; server Maps connection currently not linked, real routes and delivery were not called. Private-base ranking falls back honestly. No publication.


# Final Provider Trips time, estimates and transfer cleanup
- [x] Repair empty/editable keyboard and touch time entry; preserve chronology and canonical values. Minutes/AM-PM can precede hour entry.
- [x] Outbound arrival with midnight date rollover; complete-only Multi Trip drive-time totals and keyed stale-result clearing. Existing authenticated bounded segment reader extended with complete duration evidence; no new Maps endpoint.
- [x] Delivery invoice below Timing and Items, connected delivery routing/rates; clarify existing transfer actions without adding options or duplicating selected exports.
- [x] Synthetic 1280/390 checks: typing/AM-PM/empty edits, canonical Trip Review, chronology, Multi Trip add/reorder/remove/unavailable total, delivery placement/minimize/input retention, selected-export empty picker, three export-format preview blocks and import destination; no page errors or horizontal overflow. Normal /portal/trips opened as the requester, but that account has no provider workspace; provider controls exercised through existing Master synthetic preview, not impersonation.
- [x] New 10 rule tests pass; initial full relevant suite 56 passed, one preexisting Reservations markup-count assertion failed after the previous combined-referrals pass. Scoped rerun 49 passed/8 skipped, excluding unrelated presentation checks; no Reservations code changed. Latest harness build OK; manual build/typecheck prohibited by workspace instructions.
- [ ] Authorized deployed-origin Google Maps validation required: live Maps calls and Maps mocks prohibited in agent sandbox. Success/missing/partial/midnight calculations tested with synthetic duration evidence only, not browser-returned routes. Live delivery recalculation uses existing saved-rate reader but preview retains its explicitly synthetic fixed invoice. OS-specific native suggestion-picker selection, populated provider-only entry, saved draft readback, real uploads and actual exports remain unverified; no real writes permitted.
- [x] No publication, migration, records, account activation, communications or money actions. Recorded request-window usage was 8.20 credits at the last check, excluding later/final charges.

# Connected Provider New Trip pass
- [x] Provider-only compact services/actions, disabled Child Care, preserved canonical mobility selections and legacy notes, local drop-off fields, coordinate timezone derivation, sticky/minimized invoice and Trip Review.
- [x] Existing series modal with per-occurrence destination timing/type and retained 100-row/deduplication guards; workspace patient matching/address population; authorized copy-to-new clears dates/quotes/assignments and retains draft source evidence.
- [x] Explicit referral review calls existing versioned consent/funding/distribution/wave checks; owned submission reuses immutable occurrence retry keys; failed referral retains owned trip, reports not sent, records scoped audit and links to Network.
- [x] Explicit unchecked invitation and final confirmation; existing invitation template/acceptance reused, additive claim function locks workspace/recipient, limits 5/hour workspace and 3/day recipient with 5-minute cooling, dedupes pending recipient/type and rotates seven-day hash/generation on resend. Delivery flag missing=OFF; existing account holders sign in, no automatic account creation.
- [x] Owned/Sent/Received cards in five lifecycle views, source metadata classification, Booked accepted-referral presentation without payment gate bypass, pending addressed offer/distribution modules and retained History reports.
- [x] 66 focused tests passed (27 connected pure rules, 4 mocked handlers, 35 retained checks). Signed-in synthetic 1280/768/390 checks: patient addresses/mobility, invoice disclosure/minimize, card gate, invitation no-send, series per-occurrence fields, five lifecycle groups and referral acknowledgment/no-send. No page errors or overflow. Solid dialogs/high-contrast screenshots inspected; harness type/build OK. Separate manual type/production commands prohibited by workspace instructions.
- [x] No real records, sends, charges, account activation or publication; only schema function applied. Credit tool reports 899 billing-period credits, not exact pass attribution.
- [ ] Configuration gates: invitation delivery and referral funding preparation flags are absent/OFF; verified funding/matching/launch readiness required before waves. Payment collection remains disabled. No isolated populated transactional/concurrency or live copy/save/readback verification permitted under real-record restriction.
- [ ] Remaining acceptance limitations: existing-account signup/exact-email acceptance and resend delivery lifecycle not exercised end-to-end (mocked no-send and retained acceptance tests only); provider-owned copy preview blocks writes rather than displaying a synthetic copied draft; legacy no-source history classification uses creator/receiver fallback, not new ownership authority. Destination manual text without coordinates retains unknown timezone for review. Mobility extras have no new invented pricing; unsupported rates remain unset.

# Provider Overview and inline New Trip — current pass
- [x] Align desktop Overview columns; six soft action treatments retain counts and destinations. Exact desktop height alignment verified; tablet/phone natural stacking.
- [x] Inline authorized New Trip; ordered reservation tabs, Booked default, draft resume and reports retained. Synthetic resumed passenger reads back Pat at all three widths.
- [x] Unified provider document with compact expandable invoice after passenger/billing, existing calculation/PDF, inactive card readiness. All invoice buttons explicitly non-submit; retained quote history shown.
- [x] Owner draft visibility carries to provider-issued invoices via additive 0151; legacy default true, manager access unchanged, customer RLS/snapshot/PDF and bearer-link reads enforce visibility. No trip access changes.
- [x] 16 scoped Vitest tests, 13 invoice/draft Bun tests and 12 retained operation tests pass; automatic type/build OK. Signed-in synthetic preview at 1280/768/390: no page errors or document overflow, payment dialog, disclosure, tab order/default, History and draft Resume verified. High-contrast screenshots reviewed.
- [ ] Populated live recalculation, hosted visibility/save-readback and permission execution are not exercised because real-record writes are forbidden. SQL gates inspected; denied readers, unchanged manager projection, secure-link denial and PDF paths tested with synthetic/mocked evidence. Exact turn credits unavailable (874 is billing-period usage, not pass usage). Separate manual type/build commands prohibited; harness compilation checked.
- [x] No publication, real records, accounts, messages, email/SMS, notifications, offers, charges or refunds changed/sent/created. Root architecture note skipped: protected file has no remaining rule budget.

# Provider Overview only
- [x] Notes left and New Trips/actions right; compact unchanged destinations, Schedule renamed, no descriptions, Overview-only red/white count circles.
- [x] Existing messaging/activity keys and paginated recipient unread notifications reused; no render-time acknowledgment or mutations.
- [x] Five focused source tests pass; signed-in Master preview checked at 1280/768/390/320, including temporary cache-only badges and read-state clearing. No page errors, overlapping badges or document overflow; harness build OK.
- [x] Final request-level review: all six Overview links plus All trips opened one page further at desktop/phone in standard and high contrast (28 destination checks); screenshots reviewed, no page errors or document overflow. Other pages unchanged.
- [x] Scoped delivery prepared; no records, communications or publication. Root architecture note skipped because its protected size budget prevented adding a rule.
- [ ] Separate manual type-check/production build prohibited by workspace instructions; only harness build OK verified. Populated live provider counts/read acknowledgment not exercised because real-record changes are forbidden; synthetic projection verified.

# Current combined cleanup — Settings first
- [x] Explicit save/reset/dirty/validation/error states added to services/hours, regional areas, customer pricing, program numbers, transported patient, sign-in, accessibility, private/home location and trip-contact preferences. Business contact cards reused in previews; manager/read-only controls retained. Secure password adds valid Save/Cancel; existing Profile/Notifications and assignment-email work preserved.
- [x] Contacts/Payers/Drivers/Vehicles Edit visibility uses the existing authenticated record-manage RPC; missing/inactive Contacts/Payers/Patients updates fail closed, no replacement inserts. Patient editor dirty/valid Save and compact Edit retained; customer pricing gains Edit and reset with estimate/review/version confirmation intact.
- [x] Referral deadlines/disputes moved into Earnings & Payments; Network keeps completion/message operations and links only. Separate holds, Connect status, filters and full-width settlement history cards; existing driver/contractor, transportation and payout tabs retained. Cash-out presentation removed while execution is off. No financial records/rules changed.
- [x] 41 focused Vitest checks + 28 existing Bun checks passed; latest harness compile OK. Eleven routes at desktop/390px: no final page errors or document overflow. Preview service/area/business/accessibility Cancel and write-block, pricing reset, vehicle dialog and populated settlements checked; Admin unsaved valid Save enablement/Cancel checked without submitting.
- [ ] Remaining: full coordinated one-Save-per-tab across independent consent/verification/membership subjects, active-trip detail editor (legacy update endpoint lacks terminal-status/atomic guards), additional payer-source classification where the retained ledger lacks source evidence, and remaining Dispatch/Medicaid/Overview duplicates. No safe active-trip editor was exposed against that legacy endpoint.
- [ ] Save/readback against populated hosted records and live permission execution remain unverified: approved isolated fixtures are unavailable and real-record writes are forbidden. Tests use mocked authenticated handlers; preview never persists.
- [x] SMS/Twilio, assignment switches/flags, public frontend and Scheduler logic untouched. Nothing published, sent, charged, refunded, transferred, released, activated, migrated or changed in real records. Actual pass credits unavailable.
- [x] Final requirement check: Provider/Facility/Patient Settings tabs and Earnings/Fleet/Network checked at desktop/390px in standard/high contrast. Added missing transported-patient preview data and removed provider-only program numbers from Facility preview. Patient Cancel restored values; final settled pages nonblank, no page errors or overflow. Remaining items above are not claimed complete.

# Current continuation — Scheduler first
- [x] Scoped resource drop handler replaces module-global callback; board/fallback preserve counterpart and saved interval. Preview simulates in memory, fallback syncs after drops; failed saves retain assignments. Both native browser driver/vehicle drops verified against preview trip. Existing locked permission/eligibility RPC unchanged; notification import/delivery errors cannot invalidate committed resource/slot saves. Email preferences/launch flag and SMS untouched.
- [x] Draft restore now uses schema keys (including optional provider/payer/patient, drop-off timing, regional values); delivery legacy pickup timing maps to requested timing. Preserve unknown saved payload values, saved return date and quote history; retained mileage/wait/terms populate. Shared form/invoice draft ID prevents duplicates. Owner+unsubmitted update filter fails closed instead of inserting a replacement. No autosave added; Cancel returns without saving.
- [x] Shared personal Profile/Notifications and business-contact Settings gain dirty/valid/loading/saving/saved/error/Cancel states. Existing RPCs/secure email/read-only status retained. Provider/Facility preview blocked; signed-in Admin valid dirty enables Save and Cancel restores values, never submitted.
- [x] Fleet cards/header/action spacing and Admin list/editor spacing; duplicate driver employment classification and redundant same-name/email lines removed. Duplicate Medical Delivery top Save draft removed. Coverage fixture suffixes and source wording removed without changing areas or guards. Dispatch/Medicaid existing cards opt into spacing/mobile wrapping; settlements use RecordTable, remain under Earnings.
- [x] 31 focused Vitest tests and 16 existing Bun Settings tests pass; harness build OK. Nine requested destinations at 1280/390 render with no page overflow or page errors after load/retry. Passenger draft Resume, native driver+vehicle drops/counterpart selection, Admin unsaved Cancel and preview vehicle dialog bounds/save-disabled verified. Initial navigation/load errors resolved on final run.
- [ ] Live assignment/draft/settings save-readback and database permission/concurrency execution require approved isolated fixtures; real-record writes are prohibited. Handler permission failures are mocked, not proof of hosted SQL execution.
- [ ] Full single-Save-per-tab coordination across multiple independently authorized Settings modules, services/pricing/operational preference dirty states, new permission-aware Edit actions across People/CRM/pricing, exhaustive financial subpanel and Dispatch/Medicaid table modernization remain unfinished. Existing Fleet/CRM Edit and Draft Resume retained, not claimed newly completed.
- [ ] Medical Delivery resume, retained quote/pricing fields, relocated settlement table, Route Preparation and populated Admin permissions dialog not separately browser-exercised this turn; compile and focused field tests only. Exact turn credits unavailable (840 billing-period total is not pass usage). No SMS/Twilio, publication, communications, money, uploads, activation, migrations or real-record writes.

# Shared cards and responsive presentation continuation
- [x] Shared transparent canvas, existing card/module boundaries and filter cards; consistent padding, toolbar grids, tab spacing, separate shortcut title rows, compact bordered empty states, blue neutral indicators and explicit sidebar identity tooltips. Scheduler filter wrapper uses shared grid only; board behavior unchanged.
- [x] Admin People keeps email once when the name is absent or identical; details header no longer repeats email, MFN ID or raw status already in Contact and verification. Every field value/action remains available; no record changes.
- [x] Fifteen focused table/overflow/form/navigation tests (90 assertions), harness build OK, 16 presentation observations at 1280/390px with standard/high contrast: Provider Overview/Schedule/Settings and Admin People, plus People detail dialog, Settings next tab and sidebar tooltip/drawer. No page overflow; circular labeled indicators and separate shortcut descriptions passed. Forced page changes still abort two auth reads; not claimed clean-console.
- [x] Legacy/custom Dispatch, Medicaid submission, upload worksheets, financial subpanels and Messaging internals were not individually redesigned; shared shell/styles apply, not every route verified. No publication, messages, actions, account creation or real records changed. Exact turn credits unavailable; tool shows only billing-period aggregate.
- [x] Follow-up actual Patient/Facility preview profile and Security tabs checked at 1280/390 in both contrast modes; fixed touching owner/contact cards via shared Settings form grid. Admin People rendered duplicate-email count is zero. Four focused overflow/spacing tests pass; no records changed.

# Focused module and full-width table continuation
- [x] Transparent shared outer tab shell; SettingsShell opts into the existing transparent Settings canvas. Provider Services/Areas/Pricing and Patient/Facility Settings render independent white cards with visible gray gaps; inner controls and content surfaces retained.
- [x] RecordTable fills the module and distributes unsaved widths within bounds. Migrated Contacts, Provider credentials, credential alerts, Provider pending/available/cash-out histories, Admin payout queue, Network payout evidence, finance run/audit histories and reservation provider matches; all prior RecordTable callers inherit sizing.
- [x] Nine focused width/overflow/form/draft tests (44 assertions) passed; harness build OK. Desktop/390px module transparency/canvas gaps/no overflow, Admin Requests full-width/contained badges/keyboard resizing/mobile stacking, and removable in-memory full-width table verified. Populated financial histories compiled, not exercised live.
- [x] Failed-to-fetch reproduced only when automated hard navigation interrupted auth reads (ERR_ABORTED). Settled owner-session shortcut/sidebar navigation at both widths passed without failed reads, page or console errors. Production auth/navigation/error handling unchanged; this narrow result is not a claim about every production network condition.
- [x] Deliberately unchanged: Scheduler/dispatch boards, Messaging, upload-mapping worksheet, refund-policy matrix and specialized Medicaid submission/inline assignment legacy tables. Unreferenced legacy AdminUsers/FinanceConsole/DirectReferrals components not broadly reworked. No complete legacy-table migration claim; no financial consolidation, duplicates, public changes, real record writes or publishing. Exact turn credits unavailable (tool exposes billing-period aggregate only).

# Platform legibility and data tables
- [x] Narrow shared truncation to compact controls/IDs/tabs and table values; restore natural content wrapping, including checkbox descriptions and profile details.
- [x] Shared icon reservations, responsive Reservations/People filters, reusable shortcut-card title/description spacing and stacked service coverage/operations/pricing Settings modules.
- [x] RecordTable reused by Admin/customer Requests, portal request history, Admin People & Accounts, registered accounts, Admin trips/reservations, Provider trip history, earnings ledger, driver payment/report history, trip releases, monthly payout reports and Admin financial reconciliation. Existing row actions, fields, calculations and history preferences retained; new table widths store only user/table-scoped numbers locally. Previews do not persist.
- [x] Eight focused tests passed; harness build OK. Read-only 1280/390px Requests/People/Messaging search/Provider Reservations plus Settings/Overview checks: no page overflow; final checks no console/page errors. Request keyboard/pointer resize and reload persistence, all ten Status cells fully contained, request overlay, 17px search-icon clearance and temporary preview-only populated table visibility/resizing/mobile stacking verified.
- [ ] Separate manual type/production-build commands prohibited by workspace harness rules. Populated live financial histories were not exercised; those table callers were migrated and compiled, not claimed visually verified. Remaining legacy tables outside the listed callers were not migrated. Scheduler, Messaging layout, duplicate removal, financial consolidation, public pages, real records and publication unchanged.
- [x] Follow-up comparison checked all six Overview shortcut title/description rows, all rendered Requests/People rows, canceled password-reset confirmations (no send), service modules, Reservations filters and customer Settings/Trips at 1280/390 in standard/high-contrast presentation: no page overflow. Eight focused tests and harness build remain passing.
- [ ] Follow-up shortcut navigation produced aborted preview-access reads (Failed to fetch); URL changed but destination screenshot retained Overview. Do not claim clean-console/navigation verification from that run. No auth/server changes made to conceal it. Additional portal-history/monthly/reconciliation callers compile but their populated live UI was not exercised under the no-real-record-action guardrail.

# Pass 7 — shared portal structure cleanup
- [x] Shared fluid width retained, redundant outer preview/People/Pricing surfaces removed; horizontal task tabs and shared form spacing preserved.
- [x] Admin Pricing task tabs/group disclosures, list-first Administrators with focused permissions dialog, Settings Access/Security separated from Profile.
- [x] Provider Settings setup action scoped to Profile, Trips toolbar, Fleet headers, Network offer-first layout, wider Messaging and compact safety notice, Training cards and Earnings toolbar.
- [x] Patient/Facility People consolidated contact actions and payer rows; role-aware Settings and Facility staff task. Existing simple provider search, trip/invoice layout and authorization unchanged.
- [x] Thirteen existing navigation/overflow/padding/draft tests passed; latest harness build OK. Ten representative pages at 1280/390px: 134 page/tab/keyboard/dialog observations, no layout overflow or failed tab selection; one sr-only H1 per page and existing content headings retained. No real writes or publication.
- [ ] Zero-console verification incomplete: navigation produced aborted authenticated reads (Failed to fetch); final network-idle retry timed out on Admin Settings. Populated Accepted/Active preview status crash corrected and all tabs rendered in subsequent run. No server/auth changes to mask read failures.
- [ ] Separate manual type/build commands not run because harness owns compilation. Exact pass credits unavailable: ledger only exposes recording-window/billing-period totals, not a finalized charge for this turn.

# Form padding and notification indicators
- [x] Added exactly 1px to authored portal field padding, including dialogs and previews; non-text controls excluded. Fixed important search-utility precedence and padding-transition drift.
- [x] Shared static light-semantic circles replace compact messaging, Network, connection, change-log, notification and cart markers; exact accessible counts and full written statuses retained.
- [x] Eleven focused tests and 100 read-only page/dialog checks at 1280/768/390/320 passed, including 944 field measurements: exact 1px on every side, circular accessible rendered markers, compact nowrap, no page overflow or console/page errors. Harness build OK. No real writes or publication.
- [ ] Exact pass credits unavailable: ledger project snapshots increased 3.780140422 credits during work, but exclude final unrecorded costs; red/yellow variants defined but absent from loaded real/synthetic notification data, so populated rendering not separately verified.

# Compact portal text
- [x] Shared clipped-text controller and explicit OverflowText, semantic compact targets, multiline exclusions, keyboard/hover disclosure.
- [x] Ten navigation/overflow tests and 96 read-only Admin/Provider/Patient/Facility checks passed at 1280/768/390/320. Request overlays, fleet/offer details, schedule filters, earnings, People, Settings, messaging and notifications covered. Hover/focus exact text, viewport containment, Escape, no extra unclipped stops and multiline help verified. No page errors/overflow. Latest harness build OK.
- [x] No database/schema/record changes, messages, submissions, financial actions or publication. Exact pass credits unavailable; 748 is billing-period usage.

# Final targeted cleanup
- [x] Master-only removable populated booking, invoice, passenger/delivery drafts, offer and fleet examples; real components reused and mutation paths blocked.
- [x] Ten focused tests passed; 128 populated-path and public-instance checks passed at 1280/768/390/320 with zero page/console errors and zero page overflow. Passenger and delivery instructions retained on resume; customer type retained; inactive offer actions and example removal verified.
- [ ] Separate manual type-check and production-build commands were not run: workspace instructions prohibit them. Latest harness compilation reports build OK; separate command results cannot be claimed.
- [x] Targeted changes committed; no real records changed, no publication, communications, PDF generation or financial execution. Exact pass credits unavailable; 742 is billing-period usage, not pass usage.
- [ ] Facility changing-price calculation cannot be demonstrated from approved customer rate evidence in preview; shows a removable fixed synthetic invoice whose route/time projection follows form changes. Patient live portal booking remains the established form; populated checks used Master preview only.

# Florida MVP launch sequence
## Heavy cleanup — current build
- [x] Continuation 3: component-level Admin Overview/Requests/Pricing/Administrators/Payouts/Integrations/Change Log, Provider Schedule/Fleet/Network/Earnings/Settings/Training, shared messaging/notifications/contact/payer/detail dialogs, service/article/coverage links/shop/auth/legal templates refined. Section-specific rate saves preserve the other loaded reference book; saves fail closed when loading fails. No database/schema changes.
- [x] Continuation 3 checks: 68 initial read-only page/width checks; final 74 selected-tab/dialog/public checks at 1280/768/390/320 passed without page errors or page overflow. All six Provider Settings tabs, eight contact and eight payer dialog checks, administrator selection, persistent financial-example removal and corrected 320px shop header verified. Eight navigation tests pass; harness build OK. No manual build/typecheck run because harness owns compilation.
- [ ] Continuation 3 not application-wide complete: populated live customer/provider invoice, draft, offer and fleet-detail paths and every dynamic coverage/product instance remain unverified; no live mutations or broad role matrix allowed. Remaining untouched page-specific internals require further targeted cleanup rather than a completion claim. Exact pass credits unavailable; 733 is billing-period usage only. Nothing published, sent, submitted, activated or charged.
- [x] Shared fluid shell/horizontal tabs, bottom identity, equal controls and public template styling.
- [x] Uploads/Notifications preview mapping, anchor navigation containment/account type, duplicate New Trip heading and detail percentage labels.
- [x] Four training groups, single contractor checkbox, simpler directory filters, focused admin permissions and no live admin demo fallback.
- [x] Loaded admin/provider/customer preview smoke, 1200/390/320 shell overflow checks: no page errors or document overflow; harness compilation OK. No live writes/publication.
- [x] Role-appropriate shared customer Settings; self/another-patient booking; balanced Facility invoice layout; advanced location disclosures; compact security sections, People filters and Network controls; duplicate Overview notifications removed.
- [x] Removable Provider financial examples restricted to Master preview; trip imports reachable from Trips, contact imports from People, credentials from Settings; retained upload routes and owner financial controls.
- [x] Drawer open/Escape/focus/navigation and body-unlock verified at 390/320; 33 public static routes checked desktop/390, 12 Provider preview destinations and selected Patient/Facility Settings/booking/People checked desktop/390/320, 11 real Master Admin pages read-only checked. No page errors or document overflow. Eight navigation tests pass; latest harness compilation OK.
- [ ] Not fully verified: every dynamic coverage/article/product route and every secondary tab/dialog in live customer/provider accounts. No broad role matrix or real mutations run, as requested; no application-wide completion claim. Exact pass credits unavailable (718 billing-period credits, not pass usage).
## Pass 5C — workflow completion
- [x] Mobile menu primary actions first; desktop/tablet unchanged.
- [x] Shared safe invoice/PDF-preparation/email-preview/funding/detail/copy projections; schedules and selected Provider/Patient/Facility/Admin export preparation connected. No live report/download checks.
- [x] Existing workspace-locked assignment RPC retains audit/capability checks and adds explicit endpoint geography, verified local instants, overnight driver/provider hours, configured/retained boundaries and authoritative conflicts. Legacy time evidence blocks conclusions; non-Florida eligibility stays unavailable.
- [x] Shared private person/business profile and multi-area vehicle/driver editors; People schemas validate states/ZIP/timezones; new request INSERT readback verifies retained endpoint/events before success. Five additive migrations; no legacy updates.
- [x] 37 focused regional/readback tests passed; nine invoice tests passed separately (existing synthetic in-memory PDF test only). Harness type/build OK. Header checked 1200/390; schedule/profile/synthetic invoice/real Master readiness checked 1280/390, no page errors or document overflow. Early blank screens retried after readiness; final screenshots populated.
- [ ] Blocker: end-to-end populated save/readback and successful atomic assignment not executed because no approved isolated record fixture and real mutations prohibited. SQL helper direct read checks were permission-denied; no grants widened to run them. Runtime workspace-isolation/export denial checks remain unverified; existing RLS retained.
- [ ] Owner decisions: non-Florida state eligibility/policy/payment/tax evidence, verified radius distances and legacy authoritative schedule evidence remain missing; no legal approval claimed.
- Preservation: five trips/ten requests, no active test profiles, no saved private business regional profiles. Nothing published, activated, matched, offered, assigned, sent, exported, charged, refunded, transferred or paid out. Exact pass credits unavailable; latest billing-period aggregate 695 is not pass usage.
## Pass 5B — responsive header and regional propagation
- [x] Shared single-row header: compact icon-free 1200px layout with short separators; below 1200px logo/hamburger only, all actions in scrollable menu directly below sticky row; desktop preserved, stable color focus/hover.
- [x] Shared stops now retain state/ZIP/county/timezone/local date; endpoint destination date/time, round-trip event zones, request event persistence with server DST/order revalidation, trip INSERT copy, recurrence date shifting/fingerprints, Smart Notes destination fields, CSV destination fields, authorized detail/copy and draft quote context connected. Explicit endpoint state required at sole submission boundary; drafts still allow review.
- [x] Private contact/payer/patient fields and existing patient/driver editors extended; generalized directory projection reuses verified visible-provider read, all-state filters use safe explicit service areas; inactive readiness categories and Master audit history added. Three additive migrations, no backfills.
- [x] 56 focused tests pass (16 regional + 12 recurrence + 28 request/Notes); harness build/type signal OK. Header 1536/1200/390 checked single-row/no overflow; book/readiness/synthetic service areas and customer directory checked, unsupported page noindex verified. Directory initial wrong preview-kind URL corrected; final page errors none.
- [ ] Incomplete: cross-state manual assignment integration remains blocked by existing conservative SQL guard; new gate helper is tested but not wired into assignment. Reviewer-approved eligibility and normalized existing booking conflicts needed; automatic decisions remain OFF.
- [ ] Incomplete: all legacy export/referral-funding/invoice DTO paths, event-aware schedule presentation, edits rederiving events from changed old timing columns, arbitrary stop Smart Notes/import mapping, complete business/profile editors and multi-area driver boundaries remain unfinished. Detail overlay visual flow and populated persistence readback not verified; no real mutations were permitted.
- Preservation: five trips/ten requests, zero recorded new time events/offers/nearby opt-ins/active test profiles/enabled action flags; no publication, activation, submissions, assignments, communications, report execution or money action. Exact pass credits unavailable; latest billing-period usage 676 is not pass usage.
## Pass 5A — nationwide-ready regional foundation
- [x] Shared 50 states/DC and territory-ready jurisdiction type; exact seven Florida regions/67 counties retained. Evidence classifications and U.S. DST/overnight engine added.
- [x] Four additive migrations: 51 inactive foundation records via catalog/view (Florida public-active exception), Master-only audited inactive configuration, owner preference, private service areas, optional vehicle regional context; no legacy backfill or saved-time changes.
- [x] Shared passenger/delivery form, draft restore/copies, recurrence payload/fingerprint, CSV/Smart Notes, authorized detail/invoice/schedule/selected export fields connected. Florida public selector invisible; unsupported availability page noindex; no national branding switch.
- [x] 54 regional tests, 12 recurrence tests and 28 request/Notes tests passed; harness type/production compilation OK. Read-only Master readiness and synthetic service areas plus booking/public checked 1280/390 with no page errors/overflow after recurrence bundling correction.
- [ ] Blocker: complete state-specific reviewer-approved eligibility/document/legal/policy/payment/tax evidence requires owner decisions; categories remain Not configured and all non-Florida matching stays blocked. National name intentionally undecided.
- [ ] Blocker: authoritative regional scheduling normalization across existing bookings is not approved; cross-state resource assignments fail closed rather than use wall-clock conflict comparisons. No saved times changed; drafts remain allowed.
- [ ] Deferred/unverified: state/timezone enrichment of every People/saved-location/directory profile, arbitrary multi-stop regional entry, all legacy export paths, durable authoritative instant fields and populated configuration/service-area persistence were not completed or tested. No authorized isolated mutation fixtures; existing real data must not be changed.
- Preservation: 51 foundation records, zero saved regional changes, five trips/ten requests, zero offers/nearby opt-ins/enabled action flags/active test profiles. No publication, activation, matching, offer, assignment, communication, report execution, submission or money action. Exact pass credits unavailable; billing-period member aggregate 662 is not pass usage.
## Pass 4Z — pilot communications and completion
- [x] Explicit per-offer revision watermarks including expiry; successful authorized detail reads mark only loaded revisions. Addressed pending/counter conversations reuse serialized workspace pairs and retained history.
- [x] Operations-permission/account-scoped admin pilot status and read-only candidate review; Master-only county evidence and scope, DST-safe Eastern/Central hours, server-enforced 19-item checklist. Missing atomic/concurrency evidence blocks activation.
- [x] Patient/Facility selected CSV/XLSX/PDF controls re-read safe request projections and record metadata audit; 21 category template previews, communications sections, required-notice explanations and disabled external preference controls.
- [x] 99 focused rules tests pass; harness compilation OK. Signed-in Master and write-free synthetic offer/message/pilot-read/preferences/category/reminder screens checked at 1280/390; no page errors or viewport overflow. Live checklist read only; no live mutation or report execution.
- [ ] Blocker: full category recipient resolver/producer/audit integration is not complete for every category; template previews are not live preparation. Family confirmation and owner-approved reminder timing remain required.
- [ ] Blocker: populated rollback/concurrency/idempotency verification and live unread/conversation/export save/readback remain unverified. No isolated mutation fixture used; real actions were prohibited. Regular-admin manage fixture and complete driver-log fields remain incomplete.
- [ ] Blocker: existing cross-timezone active resource bookings require authoritative normalization; overnight hours remain unsupported. No existing trip time was changed.
- Preservation: zero offers, zero nearby opt-ins, no enabled matching/delivery flags, zero active test profiles. Nothing published, enabled, offered, assigned, messaged, sent, charged, submitted or exported. Exact pass credits unavailable; latest billing-period aggregate 643, not pass usage.
## Pass 4Y — controlled matching pilot
- [x] Master-only audited default-OFF pilot configuration with explicit sender/receiver/service/city/ZIP scope, bounded manual waves and emergency-stop pending-offer freeze. No configuration row or pilot workspace was selected during checks.
- [x] Installed pilot/config/distribution/offer/source locks, current evidence/actor/funding rechecks, exact reviewed amount/version, safe rollback wrapper, existing atomic owned-trip reservation, competing-offer closure and deduped in-app events. Direct legacy acceptance execute revoked; no financial actions.
- [x] Existing Received Offers/detail and sender review destinations enhanced; private provider-only opportunity filter; Provider History selected-trip CSV/XLSX/PDF controls re-read under RLS with metadata audit, no permanent report storage. Synthetic pending/counter/expiring/accepted/failure/concurrency-loss/stop/history examples added.
- [x] 56 focused pure-rule tests pass; harness type/production compilation OK. Own Master read-only pilot/readiness and synthetic receiving list/detail/sender tabs checked at 1280/390, no page errors or viewport overflow; solid detail surface verified after animation.
- [ ] Launch blocker: populated database rollback/concurrency/idempotency and selected-export execution not verified; no authorized isolated mutation fixture was available. Pure-rule tests do not establish SQL concurrency correctness. Live acceptance/assignment/readback, configuration save/readback and real export were prohibited and not performed.
- [ ] Remaining scope: county/region-only geography and cross-timezone/overnight windows excluded; pre-acceptance Message Sender disabled with reason (existing conversation path is accepted-referral-only). Regular-admin pilot configuration view remains Master-only; selected export picker is Provider History only, customer selections still deferred. Unread/change indicators remain existing tab watermarks, not per-offer.
- Preservation: five trips, zero offers, zero nearby opt-ins and zero enabled global/automatic matching flags after changes. No publication, pilot/global activation, selected real workspaces, offer, assignment, send, Stripe/money, submission or export. Exact pass credit usage unavailable; reported billing-period aggregate 630 is not a pass total.
## Pass 4X — private matching and import completion
- [x] Nearby default-OFF consent and private state/region/radius/timezone/hours/availability extend the existing profile with audited manager RPCs; shared Settings and onboarding controls, directory visibility remains separate and unchanged.
- [x] Deterministic ZIP/city/private-base candidate review, strict service/fleet/driver/standing gates, bounded existing addressed waves, response limits, dedupe, withdrawal and source stop guards connected. Matching missing=OFF; no automatic runner or activation controls. Existing locked acceptance retained, independent of directory publication.
- [x] Florida state/region directory filters and existing generalized center proximity reused; no center displays service-area match, contractors require explicit public business display name/contact choice. Safe offer explanation and sender review added.
- [x] Contact address mapping/storage and existing visible CSV/XLSX exports retained; Patient filtered CSV/XLSX/PDF and Provider History export entry added. Prior authorized request comparisons checked before draft writes; retry fingerprint RPC unchanged; four populated synthetic family notices added without real records.
- [x] Read-only matching readiness counts and flags added. 29 new and 29 retained focused tests pass; harness type/production compilation OK. Own Master read-only Settings/Network/directory/wave/readiness synthetic desktop/390px checks show no errors. No live save/readback or offers/imports exercised.
- [ ] Remaining launch blockers: county/region-only trip matching lacks authoritative pickup geography; overnight/multi-interval hours and cross-timezone normalization, complete service-specific reviewer evidence, provider-only opportunity directory filter and full atomic current-evidence recheck require further completion. These paths remain excluded rather than guessed; Medical Delivery matching stays unavailable.
- [ ] Database isolated mutation test was denied by sandbox database permissions; private candidate execution/atomic acceptance with populated fixtures remains unverified. Real writes/imports/offers are forbidden. Contact/trip import and export synthetic interaction coverage is incomplete; selected-trip exports and history beyond the 5,000-row comparison bound remain incomplete.
- Preservation checked: 28 profiles, five trips, ten requests, zero offers/nearby opt-ins/contact imports; matching flags remain absent/OFF. No publication, opt-in, offer, send, Stripe call, money, trip submission or import. Exact pass credits unavailable; tool reports billing-period total 613, not a pass ledger.
## Pass 4W — secure resources and restricted launch
- [x] Secure guide opens/downloads now require exact server-attested live completed/non-refunded evidence on every request, private 60-second signing and minimal audit; in-portal viewer and unmistakable synthetic preview added. Final file/catalog untouched; legacy enrollments fail closed without payment verification.
- [x] Contact CSV/XLSX/structured-PDF mapping, editable row preview, phone/email validation, file/workspace duplicate review, skip/retain-existing merge, confirmed locked import and CSV/XLSX export audit connected. Originals retain existing seven-day private retention.
- [x] Trip column mapping and explicit PDF uncertainty review added; imports use atomic locked workspace draft RPC with file retry dedupe, schema validation and stripped provider/driver/quote/payment inputs. Existing error reports and provider CSV/XLSX/PDF exports reused, owned-workspace trips included.
- [x] Payer rates extend existing append-only rate versions with payer scope, start/end, active status, labels/notes; shared editor, date-based selection and authoritative quote confirmation connected. Facility agreements remain private to managing accounts, not provider-private rates.
- [x] Family recipient email/status change invalidates consent preparation and audits it; saved consent selection hydrates, six category templates and two confirmations retained. No recipient email is marked confirmed; delivery remains off.
- [x] Public mobile/tablet sign-in/call secondary row, non-dialing placeholder phone, preview control border cleanup and compact truthful autonomous future block added. Existing vehicles default human-driven; future autonomous assignment rejected server-side. Map/Notes outer frames were already absent and retained.
- [x] Read-only readiness no longer calls Stripe or claims hosted webhook verification; mapping/phone/email/auth/domain/policy/booking/indexing/PDF/reminder blockers shown. 29 new focused tests, 21 retained tests and four rollback-only assertions passed; desktop/390px header/resource/contact/trip mapping/payer editor/readiness checks passed; harness compilation OK.
- [ ] Verified purchase reconciliation is not activated: no existing enrollment has resource_payment_evidence. Owner action: separately approve authoritative paid/reversal webhook evidence integration and download policy; secure real-file access intentionally remains blocked, not inferred from enrollment.
- [ ] Remaining nonfinancial scope: arbitrary future digital-product viewer paths, contact address/location mapping, populated family trip-content preview/timezone binding, customer/selected-trip export controls and trip duplicate comparison against prior authorized records are not completed. Structured PDF extraction remains uncertain and scanned/image PDFs are rejected. One-year durable checkout snapshot remains dependent on an approved checkout evidence path.
- [ ] Live save/readback, real file/PDF entitlement, populated agreement import/export are untested because this pass prohibits real records, imports and processor calls. Hosted domain/auth/email/indexing are unverified; owner actions are listed in Launch Readiness.
- Preservation: 28 profiles, seven suspended tests, five trips, ten requests, zero contacts/patients/workspace messages and 22 notifications unchanged; no publish, Stripe call, charge, external send, real import or trip submission. Exact pass credits unavailable; latest billing-period tool reports 596 (previous period snapshot 578), not an exact pass ledger.
## Pass 4V — patient operations and shared resources
- [x] Existing immutable linked-patient authorization reused; owned provider name, creator, custom vehicle name and latest update added to safe patient snapshots; authoritative display status mapping retained.
- [x] Shared People multi-role contacts and accessible contact dialog, Patient Connections tab, Facility multi-patient management reused. Same-workspace contacts and accepted business links saved through locked RPC; family consent/reference/category/minimum-field preparation audited and revocable, never confirms email or sends.
- [x] Patient in-app received/status/assignment/invoice notifications use dedupe keys; accepted connections included in notification list/read-all; dismiss preserves history. Shared Messaging header/read/reply controls and actual synthetic conversation previews reused.
- [x] Network membership banner/cart entry and source-record activity watermarks added; base evidence limited to known membership catalog. Training & Resources tabs, purchase history and unmapped catalog cart review connected; current two courses preserved.
- [x] Focused checks: 60 retained/new rule tests, 4 new handler tests, 25 consent/guide tests; 6 isolated People and 4 isolated linked-visibility/dedupe SQL assertions rollback. Desktop/390px history/People/contact dialog/Messaging/Network/training checked; active/inactive Network previews and unsent reply checked; real catalog $50 cart add observed without checkout. Harness type/production compilation OK.
- [ ] Secure purchased PDF viewer remains blocked: existing guide delivery is OFF and authoritative purchase revalidation requires live Stripe calls forbidden in this pass. No substitute file or client entitlement added.
- [ ] Family email confirmation/send lifecycle and populated upcoming/history recipient previews remain unwired beyond consent/content preparation; no confirmed-recipient system exists for private contacts. Additional payer-specific rate models remain beyond existing confirmed agreements.
- [ ] Populated live save/readback and recipient trip notifications not exercised because real rows/accounts/messages/submissions are prohibited. Exact per-pass credits unavailable: tool exposes only billing-period usage (578 credits), not this pass.
- Preservation verified: 28 profiles, seven suspended test accounts, five trips, ten requests, zero contacts/patient profiles/workspace messages, 22 notifications unchanged; no publication, external delivery, Stripe call, charge or trip submission.
## Pass 4U — trip operations
- [x] Shared provider-owned/customer destinations reused; owned workspace Trips/Reservations/History/Scheduler readers connected; no automatic Network distribution and Medical Delivery remains request-only. Saved/usual provider chooser remains in-form; copied references retained and server-revalidated.
- [x] Bounded individual-date/daily/weekday/weekly/biweekly/monthly generator, exclusions/removable occurrences, per-occurrence pickup/appointment/return times, duplicate preflight, immutable retry keys, series evidence and explicit per-row results. Quotes and assignments are cleared across copies.
- [x] Existing two-column server-calculated invoice retained; passenger charges and reasoned adjustments included; exact patient/payer/contact/capacity binding invalidates quote; owner-scoped draft invoice preview/PDF and saved confirmed quote reused. Referral preparation unavailable until an owned trip exists; payments and delivery remain OFF.
- [x] Workspace-locked driver/vehicle assignment validates ownership, current eligibility/capacity and reviewed intervals; form and resource drag share RPC, failed changes roll back. Reservations and day Scheduler use same controls; preferred confirmation requires reviewed end time. Driver-route preparation supports selection/range and printable PDF; no fake sent history.
- [x] Focused checks: 12 recurrence tests, 35 request/pricing/invoice/network tests, 12 retained provider-handler tests, 9 isolated assignment assertions and 2 isolated destination assertions; automatic type/production compilation OK. Desktop/390px Provider/Facility recurrence/invoice and populated synthetic Scheduler checked; no overflow/runtime errors; printable route PDF downloaded at both widths.
- [ ] Populated live trip/quote/invoice/assignment readback not exercised because real submissions and account creation are prohibited. Per-row series creation is intentionally not all-or-nothing; failures explicitly reported and immutable retry keys retained. Series-wide editing stays disabled because no safe future-series mutation model exists.
- [ ] Medical Delivery multi-date creation is not exposed: existing delivery schema/insert lacks equivalent authorized series payload/review linkage. Provider payer-specific rate versions are not modeled beyond existing confirmed Facility agreements; no private rates inferred. Neither deferred capability is claimed functional.
- Preservation: 5 trips, 10 requests and 7 suspended test accounts remain; no real account, request, trip, communication or financial actions; no publication. Exact final per-turn credits not exposed; Nov 15 project ledger recorded 17.7774192 credits at the last check (date total, not guaranteed pass attribution).
## Pass 4T — provider operations wiring
- [x] Confirmed audited owner subtype change uses existing workspace field; unchanged provider navigation, identity/evidence/subscription records and action-time restrictions. Shared onboarding contact, numbers/hours, Network operations and Fleet records reused.
- [x] Existing contractor application/invitation flows and Settings connected summary wired; repeat acceptance/decline idempotent and ended relationships reuse original connection. Existing unique pair/conversation/notification evidence and delivery OFF retained.
- [x] Fleet vehicle profile fields, private VIN manager edit, scoped insurance/driver linking and truthful Incomplete display completed; missing values never fabricated and authorized contractors may add further vehicles.
- [x] Patient Profile displays saved preference and separate eligible completed driver; New Trip defaults to a suggestion with explicit submission confirmation, owner-scoped immutable request confirmation and atomic trip assignment. Unavailable saved preference leaves unselected.
- [x] Shared authorized dropdown renamed Page shown after sign in with Overview default; existing validation/return-to preserved. Stale $10 verification assertion corrected to retained $15 evidence without changing pricing or billing logic.
- [x] 47 focused rule/handler tests, 16 retained account tests and six isolated SQL persistence/resolution checks pass; Settings/Fleet/Patient/New Trip preview desktop/phone checked, suggestion selected without writes, vehicle dialog settled bounds correct. Harness compilation OK; no real writes/sends/billing/publication.
- [ ] Live populated subtype/relationship/vehicle/patient/driver submit readback not exercised: owner prohibits changing real records and creating accounts; synthetic checks only. Contractor checkout/entitlements stay OFF pending existing verified mapping/lifecycle blockers. Exact per-pass credit attribution unavailable from the exposed date-aggregate ledger.
## Current vehicle backfill
- [ ] Await correct missing vehicle details: six vehicles have no recorded model year and two have no plate; do not fabricate values or partially categorize legacy vehicles in a way that disables compatibility.
## Pass 4S — Admin visual consistency
- [x] Admin Security controls moved inline into Settings Profile → Account & Access, no Security tab; Master-only oversight and legacy redirect retained. Existing required profile fields and mandatory notices remain; email optional.
- [x] Admin Pricing and Administrators grouped headers, borders, amounts, icons and existing actions modernized; no pricing, server or permission changes.
- [x] PortalShell main-module padding uses one token: desktop 24px, tablet 20px, phone 16px; no nested cell inflation.
- [x] Signed-in Settings/Pricing/Administrators and Provider synthetic Trips checked desktop/phone: no overflow; Security redirects to Settings Profile. Harness compilation OK; 11 permission and 8 navigation tests plus 3 focused personal boundary tests pass. Existing unrelated $10 membership assertion fails against newer pricing, left untouched. No data mutations, sends or publication. Exact per-pass credits unavailable from date-aggregated ledger.
## Pass 4R-C — primary rail correction
- [x] Primary Trips/History, Network/relationships, People/Providers, Fleet, Messaging, portal Notifications, Earnings, Training, Admin Requests/People/Messaging/Payouts and all Settings share the Settings-style left rail/content shell. Secondary notification read-state, reservation status, Scheduler period and Notes archive filters plus guided intake progress remain horizontal.
- [x] Provider Trips and Patient Trips synthetic previews plus signed-in Admin People checked at 1280/390: correct dark-blue/white selection, icons, Admin badges, URL changes, Home/End/back, content switch and no page overflow/errors. Automatic type/production build OK. No data/server/permission changes or publication. No unmigrated primary tab caller found; single-section Admin Notifications retains only its read-state filter.
## Pass 4R — safe foundations built; remaining integration explicit
- [x] Shared portal reference borders/grouping, wider content and removable main-content top accent; six Settings groups, duplicate Accessibility removed, preview People fallback repaired and direct People URL checked.
- [x] Additive owner-controlled service roles preserve primary subtype; private manager-only VIN storage/masked lists, insurance credential linkage, vehicle service geography; active driver/vehicle action-time gates and preferred-driver selector/suggestion in reservation review.
- [x] Accepted relationship trigger prepares one recipient-keyed immutable notification with inactive email-template evidence; New Connections tabs, read/all-read/dismiss preserve relationships. No backfill or sends.
- [x] Admin Training reused in Settings with legacy redirect; History shared optional columns/per-user persistence, resizing and mobile list; accessibility reused.
- [x] 35 focused synthetic tests pass; automatic type/build signal OK; Settings 1280/820/390 widths no overflow, People preview/direct URLs and Training redirect checked. Original seven-table fingerprints unchanged; 28 profiles, 13 workspaces, 10 requests, 5 trips, 6 drivers/vehicles and seven suspended test accounts retained. No publication or activation.
- [ ] Remaining integration: additional contractor role does not activate the primary-subtype contractor intake/entitlement path; this needs an approved multi-role eligibility model. Preferred suggestions are explicit reservation actions, not automatic New Trip defaults. Connection profile opens authorized relationship details, not a new full profile; Admin shows only its own recipient alerts. Populated writes/readback and a Provider-owner session were not exercised under real-record preservation rules. Further shared overlay/table migrations remain separate.
- Later priority: automatic matching/distribution range expansion; unmatched-request delivery; conditional New Trip; onboarding popup; Notes parsing; autonomous vehicles/AI; community/announcements; imports/exports; Accounts v2 transactions and tax automation after payout-liability decision.

## Pass 4Q — safe build complete; activation/readback blockers explicit
- [x] Required registration subtype saved in pending Auth metadata and frozen on new workspace INSERT; existing Business accounts untouched. Seven-step owner intake resumes from workspace progress; existing one-primary Fleet/credentials/coverage/hours reused. Reviewed steps never imply eligibility.
- [x] One protected database summary checks current private objects/evidence, complete active ambulatory vehicle, identity/confirmed email, coverage/hours, current contractor entitlement and safety hold. Configurable document/acknowledgment/expiry requirements and scoped audited holds; no legal sufficiency or routine registration approval claims.
- [x] Same Network contractor/business filters and safe cards, Pending/Active/Ended applications/invitations/relationships and existing Messaging entry. Relationship approval creates no workspace membership. Controlled assignment options added to Trips/Schedule, action-time eligibility/relationship triggers block wheelchair/stretcher. Removable Master synthetic discovery/intake/invitation/application/active/ended/assignment fixtures, writes blocked.
- [x] Separate $20/month contractor catalog/cart selection with existing training/guide items and server reconstruction; business $20/$10 pricing unchanged. Admin mapping reference preparation remains unverified; all checkout/lifecycle OFF.
- [x] Contractor homepage band and /for-contractors with unique metadata/canonical/JSON-LD, both sitemaps and subtype-preselected registration; sign-in/create-account Network return preserved. 65 focused synthetic tests pass; desktop/390px public/Network/intake preview checks and automatic compilation pass.
- [ ] Activation and populated persistence readback: blocked by unverified sandbox/live Stripe price mapping, durable subscription/session/acceptance/webhook entitlement linkage, approved purchase/refund/fee/tax configuration, and this pass's prohibition on creating accounts/documents/relationships/trips/purchases. Existing distance-offer base/verification and funding rules remain prerequisites rather than bypassed.
- Preservation: 28 profiles, seven disabled test accounts, 13 Business workspaces, five trips, ten requests, one existing subscription; original profile/trip/request fingerprints match. No contractor accounts/relationships/messages/documents/subscriptions or real data changes, delivery, charges, transfers, jobs or publication.
- Contact/trip imports/exports remain the separate deferred pass. See docs/pass4q-blockers.md.

## Pass 4P — foundation built; blocked completion items explicit
- [x] Shared portal-only Accessibility tab, four existing preference sizes, high contrast and reset; demo write blocking. Synthetic person-scoped save/readback passes; live saving intentionally not exercised.
- [x] Additive workspace subtype defaults existing 13 accounts to Business without reclassification; incomplete owners select once in setup before provider questions. Existing Fleet and private credentials/coverage reused; license option and subtype checklist added.
- [ ] Complete conditional contractor flow: dedicated one-primary-vehicle simplified intake, pre-account signup choice, conditional business-only controls and platform-configured additional checklist. Blocker: review/attestation requirements and configuration need owner decisions; existing tools remain available.
- [x] Database contractor Ambulatory-only profile/vehicle/driver/assignment and offer-selection gates, private storage object checks, vehicle completeness and protected/invalidation-aware evidence status.
- [ ] Contractor Requirement Satisfied review workflow and approved public capability read-time projection across discovery. Blocker: platform reviewer criteria/tooling not defined; contractor eligibility fails closed and no contractor is activated.
- [x] Workspace pickup-delay 5/10/15/Custom (1–120 minutes); evidence/settings only, automation OFF.
- [x] Focused synthetic checks and desktop/phone Accessibility layout (no overflow), automatic build OK; no real accounts/documents/record writes or publication. Existing 28 profile/10 request/5 trip fingerprints unchanged; seven suspended test accounts retained, 13 workspaces remain Business.
- Save-to-login, document-upload and contractor acceptance readback not exercised against real records; requires isolated authorized fixtures.
- Next pass only: contractor Network profiles/opt-in/discovery/applications/invitations/relationships/controlled offers; separate $20 contractor subscription (existing prices unchanged pending review); contractor marketing/CTAs; contact and trip imports/exports.

## Pass 4O-A — implementation
- [x] Recovery: shared tab compile fix and migrations, People and Patient Providers, existing patient relationship controls and per-user authorized Page after sign in. One additive nullable preference column; no backfills or real-row writes.
- [x] Final inset quiet cell grouping retained across shared details and Fleet/Driver editors; no comparison switch.
- [x] Shared accessible rail/horizontal tabs with explicit URL ownership across Trips, Network, Messaging, Notifications, People, Settings, Earnings, Fleet and existing Training sections; parent-controlled Admin Requests/Messaging preserve search context.
- [x] People uses existing Patients/Contacts/Payers; Patient Providers uses existing directory Find/Saved with legacy Saved redirect. Owner/contact and transported patient separated; relationship reuses existing single-patient onboarding evidence, not new relational authority.
- [x] Focused tab/deep-link/back/refresh, authorized preference dropdown and desktop/phone populated detail checks; compilation OK. Sign-in preference writes and live patient saves deliberately unexercised under no-real-record-change rule.
- Deferred: multi-patient family/contact/payer relationship expansion and populated save-to-login/patient readback require separately authorized isolated records. Existing financial/communication blockers remain; no later pass, activation or publication.
- Preservation: 28 profiles, seven disabled test accounts, five trips and ten requests retained; profile/trip/request fingerprints identical before and after read-only checks.

## Pass 4L — in progress: functionality and draft policy gate
- [ ] Authorized Messaging/Notifications single/all read actions, immediate confirmed-success counts and semantic notification tones.
- [ ] Consolidated read-only PAYOUTS: Overview / Held / Available / Paid / Refunds / Reconciliation; immutable owner-review draft matrix, no execution.
- [ ] Shared Settings/Profile/Security foundation, authoritative email and functional Interface Size; preserve Provider Settings reference.
- [ ] Shared detail width +20%, row dividers/default and Master comparison, safe resizable columns, Fleet/Driver reuse, table wrapping and 0.45% texture.
- [ ] Narrow synthetic changed-boundary tests, automatic compilation and read-only preservation checks; no real writes or Stripe calls.

## Pass 4O — prioritized work packages (deferred)
### 4O-A — People and Settings
- [ ] Patient Find + Saved Providers combined, or Saved Providers tab under Contacts/People based on existing architecture.
- [ ] Functional Patient Interface Size and owner-versus-patient relationships.
- [ ] Facility and Provider PEOPLE pages with Patients/Contacts/Payers tabs.
- [ ] Multiple patient profiles and explicit links to providers/family/contacts/payers.
- [ ] Bidirectional authorized contact/payer links; payer-specific billing rates.
- [ ] Family notifications with explicit authorization, recipient verification, minimal necessary information, multiple confirmations and HIPAA-safe audit; billing optional.
- [ ] Patient/Facility/Admin Settings fully aligned to Provider Settings.
### 4O-B — Trip Creation, Invoice and Schedule
- [ ] Duplicate one trip across multiple selected dates with per-copy date/time editing.
- [ ] Recurring schedules by weekdays, selected dates or monthly rules with preview, exceptions and duplicate prevention.
- [ ] Shared Provider/Facility two-column New Trip with form left and live invoice/referral funding right; authoritative provider pricing recalculation.
- [ ] Drag drivers and vehicles to schedule days/time slots with real saved assignments/conflict checks.
- [ ] Driver email/phone/daily route-log preparation; no real sends until communications activation.
### 4O-C — Network, People and Purchases
- [ ] Network detail dividers and unread/update indicators for Received Offers, Sent Offers, Negotiations, Accepted, Active, Settlements, Patient Requests and Provider Directory.
- [ ] Inactive paid Network features gray but legible with JOIN OUR NETWORK; adds $10 add-on to existing combined cart, no duplicate cart.
- [ ] Settings clearly show subscriptions, charges and what account pays for.
- [ ] Rename Training & Tests to broader purchasable-resources destination for PDFs/training/tests/future products.
- [ ] Purchased PDFs securely viewable after authoritative entitlement; purchased training/reviewable completed tests retain existing access rules.
### 4O-D — Regional/Public/Final Visual Polish
- [ ] Previously deferred regional/national behavior, mobile/tablet SIGN IN + CALL US secondary header, and final front-end/portal polish.

## Pass 4M — partial safe foundations built; not financially complete
- [x] Shared cart server review reconstructs allowed catalog IDs/amounts/types, resolves authorized Provider workspace, checks duplicate membership/trial/purchase evidence, binds review hash and resets consent; trial + one-time timing fails closed. Stripe IDs remain unverified/null, not invented.
- [x] One additive migration (0083) extends catalog/subscription/Connect/event/settlement evidence; immutable trial/enrolled snapshots and locked sandbox event claims prepared behind missing=OFF gates. Distinct purposes, exact invoice evidence comparison, conservative policy-review convergence, balanced sender-side referral accounting and 10/4-day hold rules have focused synthetic tests.
- [x] Existing Settings has owner/admin scoped sandbox Connect checklist; account/link creation and subscription mutation blocked. Membership reads no Stripe/card data. Existing Admin Payouts has Master-only safe reconciliation search, amounts/reasons; existing invoice preparation returns explicit single-purpose unavailable contract. Timer-only settlement availability removed.
- [x] 29 narrow tests passed; automatic type/production build OK. Own authenticated Master Admin reconciliation page loaded read-only. No populated cart/invoice/referral flow verified, no financial rows or Stripe calls created.
- [ ] Durable price mapping/enrollment and cart acceptance/replay/session reservations, complete Connect workspace binding/capability persistence, platform/referral event application and refund/dispute freeze producers remain unfinished. Blocked until verified sandbox mappings, secure Connect signing configuration and owner-approved billing/fee/charge rules; see docs/pass4m-owner-blockers.md.
- [ ] Immutable accounting append/reverse RPC and fully funded-before-executable referral enforcement, production release computation, purpose-linked earnings breakdown and populated synthetic readback remain unfinished; no claim that an executable ledger or full reconciliation is complete. Current helpers are isolated preparation, not financial authority.
- Preservation: 28 profiles, seven disabled accounts, five trips, ten requests, one subscription, zero payments/events/accounting rows. Original profile/disabled/trip/request/notification fingerprints match; subscription original columns match (new nullable columns explain whole-row hash change). No data backfill or real-row writes.
- All Stripe writes require separate exact-object owner approval. Checkout, collection, entitlements, transfers, payouts, communications and jobs stay OFF. Pass 4L is the mandatory policy gate, followed by 4O and 4P.

## Pass 4N — safe foundations built; live/populated workflows not exercised
- [x] Notifications extended with immutable workspace/recipient/template/version/dedupe evidence and scoped history RPC; existing business conversations/sent-email history separate. Status preparation RPC is OFF-gated, no worker/queue/scheduler or event rows created.
- [x] Read-only linked-patient status/reminder previews, explicit relationship/confirmed-email checks, IANA timezone and DST ambiguity rejection; future-unsent cancellation RPC and authoritative email-change invalidation append corrections. Missing reminder timing suppresses scheduling, no guessed delivery time.
- [x] Provider owner/admin customer contact settings and per-trip withholding/timezone controls reuse shared details and audited RPCs. Hash-only invoice review binds customer/provider/quote/environment, legacy unbound tokens fail closed; no payment/PDF. Hosted email state displays actual pending confirmation only. Opted-in business requests retained; private email invitation create/renew fails closed pending durable limits.
- [x] Existing Admin Messaging Communications tab: scoped safe history/template/reason search, no send/retry/cancel activation. 22 focused tests passed; authenticated owner read-only empty-history and generic invalid-link browser checks passed without page errors; automatic build checked. No populated write/readback under no-real-write/no-fixture rules.
- [ ] Remaining: Facility external-recipient evidence, comprehensive persisted reminder preparation/reschedule producer linkage, contact/invoice/connection correction producers, full event-category producers, configured Admin cancellation controls and populated preview/readback. Blocked by missing authoritative timing/recipient/configuration and owner-prohibited fixture writes; do not claim unified delivery complete.
- All real sends, jobs, money, checkout/PDF/guide and exact public contact lookup remain OFF. Invitation creation/resend requires an existing authoritative durable rate-limit primitive or stays blocked.
- Next passes only: **4M → 4L → 4O → 4P**. Existing financial blockers remain; regional/header/full-fixture/publishing work is excluded.

## Pass 4K — built presentation and safe review; live financial completion still blocked
- [x] Single 0.3%-contrast stationary micro-dot token applied to shared portal/Admin main gray canvas, gray detail gutters and new public gray bands. Existing public pale-blue/white sections stay unchanged and untextured; no actual gray public bands existed outside the new page. White forms/status/Notes/maps/navigation excluded; forced-colors, increased contrast and print disable texture.
- [x] /why-my-florida-nemt explains both peer connections, independent-business responsibilities and truthful five-minute form completion. Existing homepage and How It Works link naturally; booking and Provider-selected signup reused. Unique metadata/canonical/AboutPage JSON-LD and both sitemap entries, no header expansion.
- [x] Existing Provider/Facility New Trip uses a 1024px two-column layout, scroll-constrained sticky financial panel and phone summary toggle. Read-only server estimate refresh on supported date/time/service/mileage/wait/return/stop changes; missing rate configuration blocks estimates. Complete trip + pricing review identity prevents stale quote attachment; canonical key ordering supports returned JSONB Facility agreements. Confirmed Facility customer quote lines/version/bill-to are shown, no private provider rates. Authorized adjustment controls/history preserved; unconfirmed adjustments explicitly excluded from estimate. Existing linked selectors, drafts and server insertion path unchanged.
- [x] Safe status history expandable on trip rows; wide shared overlay uses a second explicit patient field allowlist, provider/approved contacts, invoice/payment and timeline only. No provider notes, internal rates, Network/staff history or credentials; existing server scope remains authoritative.
- [x] 36 focused tests passed; automatic type/production compilation build OK. Browser checked public explanation → Provider signup, XML sitemap uniqueness, Provider referral toggle, Facility shared screen, safe patient timeline, texture exclusion/print/forced-colors and new-page phone layout; no runtime page errors. No database changes/migrations, real record writes, sends, publishing or activation.
- [ ] Populated Provider/Facility quote→save→invoice→patient overlay readback remains untested under the owner’s no-real-write and deferred test-fixture restrictions. Referral preparation still does not fund/send an offer; authoritative funding receipt/margin/session/event linkage, configured customer fee/tax/charge type, Connect sandbox signing secret and secure-token PDF/payment remain the existing financial blockers. No new owner decision needed for further safe presentation work.
- Deferred items remain below: exact contact lookup, real cards/checkout/guide, Connect money, communications, regions, secondary public header and populated write/readback.

## Pass 4J — built safe preparation; populated write/readback remains prohibited
- [x] Existing pale-orange 30-day CTA now uses four complete approved icon benefits, equal-height two-column rows and explicit $20 base / optional $10 add-on. Main CTA selects Provider on existing signup, no temporary email/checkout; homepage order/motion unchanged.
- [x] Contacts & Payers shared destination (including provider); New Contact uses client-safe option constants, validates supported categories, relationship/status/coordination flags; same shared forms open inline on New Trip. Same-workspace active payer/contact guards, immutable request references, creator/workspace MFN attribution and existing security audit; removal soft-disables with history retained. Duplicate exact records reused on retry. Secure saved/payer card collection/replacement disabled server-side; only token metadata retained.
- [x] Patient/Facility evidence-only verification automatically evaluates confirmed email, required identity/phone/classification/patient relationship/mobility/current policy. Protected current evidence with idempotent audit, read-time stale-status rejection, sidebar/Settings checklist and opted-in Facility profile status. Provider evaluator untouched. No existing-account backfill or badge mutation.
- [x] Explicit bilateral patient defaults and confirmed usual-provider selection connected to shared New Trip. Facility saved-patient account mapping requires confirmed connection; provider Facility-authorized selector requires all three active relationships and no inferred matching. Basic identity/contact/mobility allowlist only; authorized local payer/contact attachment and immutable request IDs; patient-safe existing wide overlay/invoice/history reused. No automatic Network offers or communications.
- [x] Patient empty-field defaults and Facility owner billing defaults read from authorized records without browser storage; Provider settings/services/rates continue existing sources. Existing non-empty fields never overwritten by defaults. No automatic duplicate Facility contacts/payers created.
- [x] 56 focused tests passed (32 Vitest, 24 Bun); automatic type/production build OK. Own-account read-only browser verified signup selection, New Contact and inline payer/contact opens, no page errors; foreign patient/default/contact reads denied and card setup blocked. No populated submit/save/link/invoice end-to-end performed under no-real-write restriction.
- [ ] Populated evidence-transition and linked-patient/Facility trip write/readback needs owner-permitted isolated fixtures; no real or disabled test accounts used. Legacy identity consolidation and multi-workspace selection remain separate follow-ups. Existing financial blockers from 4H remain: approved fees/refund eligibility, missing Connect sandbox signing secret and session/event linkage. No new owner business decision required for this safe pass.
- Eight additive migrations applied (0071–0078), no existing rows changed: 28 profiles, seven disabled accounts, 10 requests, five trips, zero contacts/payers/connections/security-audit/evidence rows. Nothing published, sent, charged, funded, transferred, refunded, paid out or activated.
- Exact email/phone lookup, reminders, guide delivery, checkout and deferred secondary public header remain OFF/deferred.
## Pass 4I — safe implementation, remaining consolidation limits
- [x] Existing $50 guide updated without changing ID/slug/price/history. Authoritative private object: paid-resources/guides/MY-FLORIDA-NEMT-30-Day-Planning-Guide.pdf, 73,310 bytes, SHA256 e502a78ffdd1bc5837812542cba4587765d2ba4bdb81065bc87ec8ee9f34d3fa; authenticated bytes match upload. Prior object remains private and unused. No public/repository copy; checkout and delivery OFF.
- [x] Five Provider Settings areas, compact icon navigation, separated profile/notification controls, workspace-scoped owner/admin business contact and mailing-address saves, existing services/coverage/privacy controls, credentials, membership/security/integrations/exports reused. Preview saves blocked. Legacy aliases retained. Sidebar identity/Change Log/Sign Out and deferred public header unchanged.
- [x] Same server-authoritative pricing engine supplies unsaved estimate before publishing. Existing locked append-only effective versions and new-trip snapshots retained; quotes clone active rates. No rates or historical invoices changed.
- [x] Signup uses three role choices and separate first/last names, existing confirmation flow → onboarding; names initialize only on new profile INSERT. Resumable progress rechecks active non-test owner and confirmed email, retains completed markers; completion requires basic details and unchecked versioned setup acknowledgment, separate from purchase clickwrap. Patient relationship choice and provider NPI-not-yet-available/mailing/private evidence reuse added.
- [x] Existing-account requests reuse hash-only invitation records with server-resolved owner email, no delivery; recipient confirmation bound to exact workspace and confirmed email. Preferred-provider changes require an active bilateral connection. Existing explicit patient request attachment and safe invoice/payment/status projection preserved; labels now Pending/Approved. No automatic Network sharing.
- [ ] Exact email/phone lookup remains deliberately OFF in UI and database pending owner approval of ad-hoc durable rate limiting (platform has no standard primitive). Name search stays opted-in only. Safe badge/services-rich exact-match projection remains part of that blocked follow-up.
- [ ] Full one-source identity consolidation remains incomplete: protected attested legal/address evidence and historical person-owned application records remain separate; no automatic rewriting or inferred verification. Person-owned credential upload/NPI/Medicaid editing remains owner-scoped, not shared with admins. Facility payer/contact creation and complete New Trip defaults were not extended; automatic patient/facility badge criteria remain unimplemented rather than invented.
- [x] 53 focused tests passed (40 Vitest + 13 Bun); automatic type/production build OK. Signed-in Master safe Settings preview and signup/guide checked without submits; foreign patient UUID returns null, unrelated pricing workspace false, exact contact lookup empty, signed-in nonpurchaser private PDF denied. No populated linked-patient or published-rate end-to-end write/readback performed under no-real-write restriction.
- Three additive migrations applied; 28 profiles/seven suspended test profiles retained, zero connections/invitations/customer invoices. Guide catalog mapping is the only intentional existing data update. No real accounts/trips/relationships/acceptances/documents/messages created; all money, delivery and automated communications remain OFF. Nothing published or sent.
## Pass 4H — implemented safe connections; financial activation incomplete
- [x] Facility trip-specific quote request → provider confirmed proposal → facility acceptance → immutable agreement/draft quote → atomic invoice attachment in existing shared New Trip. Facility bill-to/payer, creator MFN, linked patient, version/source audit retained; private provider rates never returned. No real quote/agreement/request/invoice created or end-to-end write fixture exercised.
- [x] Owned-trip explicit Fund/share preparation links existing invoice/distribution, exact sender fee review and policy confirmation; locked retry reuse. Funding-required offers remain ineligible before authoritative funding. No automatic Network submission, offer send or payment. Receiver compensation unchanged; 2% sender fee, configured processing, 10/4-day holds and 24-hour dispute preserved.
- [x] Customer-invoice exact intent/account/environment/amount/acceptance binding and append-only idempotent reconciliation RPC/helper prepared behind OFF gate. **Incomplete:** helper intentionally not connected to the webhook dispatcher (no webhook changes permitted); session binding, secure-token payment/PDF and pre-offer funding payment/acceptance/margin linkage still incomplete. No fabricated payment state.
- [x] One canonical OUR POLICIES at /policies, eight sections, print/version support, old policy redirects preserve version, footer and both sitemaps consolidated. November approved text and October Terms retained; guide educational/license terms added without invented refund eligibility.
- [x] Existing Resources editorial hub: featured article, search, prepared categories, scope labels, reviewed dates and estimated reading times, four original useful detail pages retained. No new thin articles.
- [x] $50 guide added to existing catalog/cart/Training & Resources, marked digital_guide rather than course; sandbox product/price nemt_startup_guide / nemt_startup_guide_50 created once. Supplied 72,871-byte PDF stored unchanged in private paid-resources/guides/MY-FLORIDA-NEMT-30-Day-Startup-Guide.pdf; no public asset/repository copy. Purchaser identity, actual live paid line item and non-reversed intent required before 60-second signed access and minimal audit. Combined-cart first-invoice intent fallback prepared. Delivery OFF; no manual upload needed.
- [x] 41 focused financial/private/cart/policy/invoice tests passed; refund redirect returns 301 to exact-version /policies#refunds; signed-in cart starts unchecked and stays OFF after review. Unauthenticated/public/non-purchaser raw PDF access denied. Automatic compilation build OK at 22:06:14 UTC; no broad audit.
- **Exact remaining blockers:** unapproved membership/add-on/training/test/guide refund eligibility and customer final fee/tax/charge-type configuration; STRIPE_CONNECT_SANDBOX_WEBHOOK_SECRET absent; customer invoice dispatcher and authoritative session/acceptance binding not completed; pre-offer funding receipt/margin integration and secure-token invoice PDF/payment not completed. All collection/delivery/reconciliation flags remain OFF. Financial write/readback fixtures not authorized.
- Preserved seven disabled test accounts; zero invoices/agreements created. Regional, reminders, proximity and deferred mobile/tablet SIGN IN/CALL US untouched. Nothing published, sent, charged, authorized, subscribed, funded, transferred, refunded, paid out or activated.
## Pass 4G — safe foundation (partial pass)
- [x] Public printable Refund & Payment Reversal Policy / updated Terms effective November 7, 2026; frozen October Terms retained; exact-version links, Privacy evidence retention and Accessibility consistency. No existing Payment/Cancellation route was found; its rules are consolidated in the dedicated policy, not duplicated.
- [x] Shared never-preselected clickwrap on cart, invoice, referral and legacy payment reviews; server exact-version rejection. Payment actions remain disabled/unavailable. Selection changes reset cart consent and correction returns to review.
- [x] Single immutable restricted purchase acceptance store and gated server recorder prepared; MFN IDs, references, provider policy/amount/currency/time/attribution snapshot; no raw credentials. **Partial:** complete final fee/tax review and durable session/order/subscription/enrollment linkage across every future payment path remain unfinished; no acceptance row created.
- [x] Charge-type-aware responsible-party allocation tests and immutable evidence extensions on existing payment/Network/admin audit stores; Master Admin read-only Refund & Reversal Review with synthetic examples and actual empty state. No refund/reversal buttons or APIs; legacy test refund/transfer and saved-card trip-charge execution are blocked.
- [x] Provider normal passenger portal requests atomically promote through existing trip function with owner/workspace-derived source and confirmed-quote draft completion. No public-review email or automatic Network sending. Medical Delivery stays request-only.
- [x] Hash-only expiring reusable secure invoice token preparation, fragment-stripped invoice review, scoped Viewed event tracking and Master invoice oversight prepared behind OFF gates.
- [ ] Facility billing: accepted-provider selector and private bilateral version-reference storage/read review built; bilateral creation/confirmation, approved trip-specific scope and atomic facility invoice/bill-to/payer integration remain incomplete. Preferred-only provider selection still uses existing separate selector; connections grant no financial access.
- [ ] Referral funding: locked immutable sender-only version preparation and funding-required wave guard built; actual offer integration, durable funding acceptance/payment linkage and sender invoice/margin link remain incomplete. Existing post-completion settlements are not converted into pre-offer funding. No unfunded prepared distribution bypasses the new guard.
- [ ] Connected customer embedded payment preparation, secure-token PDF/payment action, verified customer-payment reconciliation and future refund/reversal webhook projection remain unfinished. Patient actual PDF/history and real-invoice Waiting on Payment remain on existing links; no unrelated economics exposed.
- [x] Public-only decorative tool/view-control/map frames and repeated shared panel outlines removed; tool navigation wraps without horizontal scrollbar, restrained glass/shadows; portal borders and Florida map/data unchanged. Targeted desktop/phone preview and printable policy rendered without page errors/overflow.
- [x] 41 focused policy/fee/permission/invoice/pricing/patient-rule tests passed; automatic compilation result checked separately. No real write flow exercised under owner prohibition.
- Regional decision remains undecided/unbuilt. Later recommendation: Keep Florida as the default. For detected out-of-state visitors, suggest—not force—a manually changeable state/region experience; show a U.S. map only after user selection or on a national/state-specific route; never imply provider availability without opted-in coverage.
- **Exact blockers:** owner-approved membership/add-on/training purchase eligibility; approved customer processing/tax totals and charge type; connected-account sandbox secret/event setup; durable review→acceptance→session/order/event reconciliation; bilateral Facility agreement workflow; pre-offer Network funding/offer/margin linkage; secure token PDF/payment integration; permitted synthetic owned-trip/patient/invoice/contact end-to-end fixture. All new flags missing=OFF, existing two financial flags false. Reminders/proximity/region/launch/publishing excluded.
- Unchanged read-only counts: 10 requests, 5 trips; zero customer invoices, invoice events/payments, purchase acceptances, invoice tokens and agreements. No real sends, financial objects, activation or publishing.

1. [x] Onboarding foundation — Pass 4B; three signup choices, verified-email continuation, optional saved setup steps, authoritative personal/workspace/patient fields, existing private credential and Network forms, synthetic Master Admin preview. New account setup creates active basic workspaces; no existing workspace statuses/classifications changed.
   - Existing owners may resume/review from Settings without portal lockout; training-only and role routing retained. No real account creation/save/upload/email/payment was exercised.
   - Remaining focused follow-up: consolidate legacy business application and verification legal/address fields after confirming authoritative ownership; credential policy/carrier fields stay limited to the existing model; multiple-owned-account setup selection and legacy missing-organization recovery are not completed here. Single patient mobility default only, no new relationship authority.
2. [x] Provider Settings rebuild and provider-owned pricing — Pass 4C: six sections, private effective-dated Customer Pricing with confirmation and locked owner/admin writes (contractors excluded), integer cents, four services, append-only version/person/workspace attribution, future quote calculation with snapshot; no existing rates or trips rewritten.
   - Existing pricing/team/profile/payout extras moved into sections; legacy application history and attested legal identity intentionally retained because they are different authoritative records, not duplicate copies. Onboarding and Settings share Network services/Medical Delivery and private credential carrier/policy/coverage/effective/expiry fields. Legacy section/tab query aliases retained.
   - Limitations: workspace contact editing still uses the existing single-owner onboarding path; admins cannot read another person's legacy pricing under its existing RLS, so missing values are clearly unsaved placeholders. No historical rate versions can be reconstructed before the first save. New customer pricing is prepared for the later live-invoice/New Trip build, not wired to reprice existing estimates/trips. Weekend surcharge is not an existing supported component. No real pricing save/upload/financial action or browser flow was exercised.
   - Verification: six targeted pricing-rule tests passed; automatic compilation reported build OK. No manual build/typecheck commands, broad tests, scans or real data writes.
   - Business & Operations; Pricing; Credentials & Verification; Team & Integrations; Billing & Payouts; Account & Security.
   - Provider Pricing controls provider customer rates only. Admin Pricing controls platform membership, Referral Network add-on, platform fees and system guardrails.
   - Rate changes apply to new quotes/drafts only, never booked, paid, completed or historical trips.
   - Consolidate duplicate Provider Settings panels only after confirming shared authoritative data/actions.
3. [x] Account linking, Who Referred You, and invitations — Pass 4E: independent default-off signed-in/public business consent, shared eligible Provider/Facility identity, safe public /find-support and signed-in Connections search; no opt-in inferred from existing profiles.
   - Pass 4D built: optional confirmed/corrected referral source with plain-text fallback, separate preferred provider, accepted/deactivated business connections, confirmed send/resend/cancel and recipient accept/decline. Onboarding and Settings share workspace records; provider Team & Integrations shows incoming/accepted connections. Existing messaging gate and conversation store reused, no membership/trip/payment/medical access grants.
   - Invitations use hash-only 256-bit tokens, seven-day expiry, rotation on resend, consumption on accept/decline/cancel, exact verified recipient email + correct active owner/admin workspace, MFN references and append-only actions/delivery audit. Fragment stripped before sign-in; authenticated incoming lookup resumes without browser token storage. No existing accounts guessed, linked or backfilled.
   - Historical Pass 4D limitation resolved by Pass 4E: Facilities now use the same business identity with separately audited audience opt-ins. Patient/Personal workspaces are never directory results. Contacts require exact-field public approval, reset when changed; private contact matching does not disclose account existence. Legacy verified-provider selection still requires its existing verification gate. Master Admin oversight UI was not extended; no silent administrator opt-in path added. Real invitation acceptance/delivery/consent remains unexercised under no-real-write restrictions.
   - Seven targeted relationship/token tests passed; latest automatic compilation build OK. No real relationship/invitation rows created, email/message sends, publishing or activation.
4. [ ] Patient trip visibility, status timeline, and history — Pass 4E foundations implemented: immutable explicit patient request attachment via accepted verified connection; existing request-to-trip link reused; patient-only allowlisted snapshots, overview/upcoming/pending/completed/canceled filters, shared timeline overlay and own trip payment records. Existing authoritative requester links remain readable; no backfills or broad table grants.
   - Existing invitation/token/acceptance flow extended to Patient accounts; Provider/Facility New Trip selector requires separate confirmation and revalidates owner/admin + accepted connection at insert. No organization membership or other trip access granted.
   - Historical Pass 4E invoice/contact limitation partially resolved in Pass 4F: confirmed provider draft quote attaches an immutable MFN invoice atomically to its request; patient snapshot and shared overlay display actual invoice/payment history and Waiting on Payment only for a real unpaid invoice. Designated dispatch and per-assignment driver name/phone projection built; driver/provider confirmation audited and reassignment clears sharing. Legacy unlinked trips remain excluded. Item 4 stays incomplete pending permitted invoice/contact readback and synthetic patient-detail overlay support; no real records were used to prove this flow.
   - Validation: 14 focused visibility/timeline/invitation tests and 16 request schema tests passed; automatic compilation build OK. Public search controls/empty-consent state verified in browser with no page errors or horizontal overflow. Live patient/link/consent end-to-end writes deliberately untested: no permitted synthetic identity/records and no-real-write restrictions. Zero new consents, explicit patient links, consent audit events and patient event notifications confirmed read-only.
5. [ ] Provider/Facility New Trip with live invoice or referral funding — Pass 4F partial implementation: shared form with sticky invoice/referral panel, four-service effective-rate calculation, confirmed manual route mileage, append-only draft quotes, immutable adjustments/reasons and atomic invoice linkage. Changed quotes require confirmation; no automatic Network sending. Facilities without an agreement show Quote required and cannot read provider rates.
   - Pass 4G: normal provider passenger submissions now atomically create an owned operational trip via the existing request-to-trip function. Facility accepted-provider/agreement review and locked funding version storage added; bilateral Facility workflow, offer funding integration and sender invoice/margin linkage remain unfinished. Referral panel is preparation only, using configured sandbox policy with unchanged 2% fee/holds/disputes; it never funds or distributes. Customer-processing configuration remains unapproved.
6. [ ] Linked-patient invoicing and secure payments — Pass 4F partial implementation: scoped invoice details, itemized PDF download, verified linked-patient recipient review and explicit gated email-send workflow, existing trip_payments linkage/idempotency preparation, refund-aware immutable original amounts/references. No new refund behavior.
   - Pass 4G: hash-only expiring non-account invoice-view tokens, Viewed tracking and Master invoice review are prepared behind OFF gates. Token PDF/payment integration, embedded connected-account collection and verified customer-payment reconciliation remain incomplete; Pay securely is not presented as working. Dedicated sandbox Connect secret is absent, customer fee configuration requires approval, and new collection/email/in-app flags remain missing/off. No webhook or launch configuration was changed. Facility invoice-billing workflow remains incomplete; Master read-only invoice oversight added; Viewed recording remains OFF.
   - Verification: 31 focused rate/invoice/schema tests passed, including an in-memory synthetic PDF. Automatic compilation build OK. Authorized synthetic invoice/referral panels checked on desktop/phone without page errors or horizontal overflow; live submit/invoice/email/payment/contact end-to-end checks deliberately not exercised under no-real-write restrictions. Read-only counts confirm zero invoices, invoice events/payments, confirmed quotes, dispatch/driver consents and enabled new flags.
   - [x] Owner refund discussion reached in Pass 4G: hybrid responsibility approved; exact membership/add-on/training eligibility remains unapproved. No refund controls, automation or Stripe refund calls.
7. [ ] Patient trip reminders and status communications — excluded from Pass 4G; requires separate owner authorization and completed invoice/payment foundation.
8. [x] Public five-minute-trip conversion/explainer page — Pass 4K; time estimates form completion only, no provider outcome promise.
9. [ ] Provider Network proximity search using safe public locations.
10. [ ] Stripe/lifecycle/domain/legal/phone/launch configuration.
11. [ ] Final focused validation and publishing.
   - [ ] Final polish (low priority): On tablet and mobile, add a compact secondary public-site header row outside the hamburger menu with SIGN IN and CALL US, including clear icons, so those actions remain obvious to visitors who do not recognize a hamburger menu. Preserve the hamburger menu and avoid duplicating the actions on desktop.

Regional mynnemt.com branding is planned after the Florida MVP and is not a Florida launch blocker.
Historical evidence and blockers remain below; unfinished shared commerce is retained rather than assumed complete.

# Shared commerce checkout
- [ ] Finish existing shared cart selection, secure embedded checkout, pay-now/trial selection and truthful purchase confirmation.
- [ ] Preserve authoritative paid-base verification, course ownership, preview blocking and webhook retry behavior; run focused rules and automatic compilation checks without real payments or activation.

# Membership verification pricing finding
- [x] Confirmed the deployed evaluator still restricted invoice totals to former prices; replaced only its amount guard and outdated requirement label, preserving authoritative live paid-base evidence and all other badge requirements. Course-inclusive totals rely on the existing server-validated succeeded state; no account recalculation or record edits.
- [x] Eight invoice tests (17 assertions) and eight read-only deployed SQL price/proof assertions passed; automatic compilation reported build OK. No publishing, charges, sends or activation. Paid-provider end-to-end recalculation was not exercised because it would change real records.

# Pass 4A — saved notification preferences
- [x] Existing initial pending/unaccepted Network offer notices mapped to in_app; all accepted-trip/security/account/finance/deadline operations preserved, ambiguous legacy categories unchanged.
- [x] One internal server-side decision reads saved preferences before existing Network inserts; required/default/unknown events proceed. Settings distinguishes optional opportunity notices and always-enabled required notices; email choice honestly marked not connected to an optional producer. Queue/templates/history/unread and preview guards unchanged.
- [x] Automatic build OK at 03:49:02 UTC; seven targeted read-only null-recipient helper assertions passed using the service-only endpoint after the read-query runner correctly denied helper execution. Applied function definitions verified read-only. No delivery, data rows, access permissions, publishing, money movement or activation.
- Exception: legacy queue email entries lack reliable optional category/profile mapping; no existing optional training/summary/announcement email producer identified. These remain unchanged, documented in docs/notification-preference-coverage.md. Disabled-preference/live delivery readback intentionally unrun without permitted fixtures.

# Pass 3Z — Administrators and shared Profile & Security
- [x] Compact selectable administrator list and structured existing permission editor, clear preset/read-only/selected/status states, covered accounts and separated red removal confirmation; all authorization retained.
- [x] Shared solid Profile, Contact information, Account status/type, Password & sign-in, Sessions & devices and Security activity groups through Admin settings, Provider/Contractor Account & Security, Patient/Facility Security and synthetic previews; existing actions and guards retained. Customer account details use matching solid groups and above-field labels.
- [x] Automatic compilation reported build OK at 03:44:06 UTC; no manual checks, browser/tests, records, sends, publishing or activation. Interactive verification deliberately unrun under this pass's restrictions.

# Pass 3Y — compact expandable portal details
- [x] Shared compact desktop/tablet detail sizing, viewport Expand/Restore with reset on close and unchanged phone touch sizing.
- [x] Logical worksheet groups and minimal hooks for legacy driver, referral, reservation, settlement, contractor editor and earnings PDF windows; compact confirmations/vehicle forms unchanged.
- [x] Automatic compilation reports build OK; no manual builds, browser/tests, records or activation. Interaction/viewport checks deliberately unrun under pass restrictions.

# Pass 3X — portal visual completion
- [x] Full-height shared sidebar edge strengthens on main-workspace hover/focus; inward glow does not cross header. Drawer edge stays subtle and disappears when unmounted.
- [x] Completed custom Fleet/driver/admin/reservation/settlement dialog borders and dividers; monetary values emphasized across billing, earnings, pricing, payouts, cart and offer histories. Secondary/notification controls brightened; semantic/disabled meanings preserved.
- [x] Automatic compilation log reports build OK; no explicit prohibited commands, browser/audit/test sweeps or activation. Interactive viewport checks intentionally not run.

# Pass 3W — public visual modernization
- [x] Refined shared public header/footer, homepage photo framing and white/blue/pale-blue section rhythm.
- [x] Strengthened path/step cards, product previews, map surround, services and membership emphasis; shared inner-page presentation only. Existing text/photos/links and interactions retained.
- [x] Automatic compilation checks report build OK; no manual builds, browser/test sweeps, backend changes or activation. Visual viewport verification intentionally not run under this pass's check restriction.

# Pass 3L completion — automatic evidence and lifecycle
- [x] One database evaluator reads existing live membership invoices, approved services/business evidence, protected owner-attested documents, explicit Connect linkage, Network settlement/disputes and suspension; event triggers recalculate without browser writes. Future membership/Connect onboarding stamps server-validated company linkage; no existing accounts changed.
- [x] Protected business requirement entry and credential effective-date/name/attestation fields; shared provider/admin safe checklist. Signed-in administrator opened real provider summary: missing requirements shown honestly, no private files/amounts exposed.
- [x] Prepared locked idempotent SQL lifecycle for document expiration/30-day warnings, overdue audit/in-app notices and affected badge recalculation; pg_cron already available. No job activated because shared production records must remain unchanged. Exact hourly activation in docs/verification-lifecycle-activation.md.
- [x] Five new narrow tests/22 assertions passed; latest automatic typecheck/production build OK. Counts unchanged: 7 requests, 5 trips, 28 profiles, 14 memberships, zero audit rows and seven suspended test profiles. Test webhook added only account.updated and three intent events; prior events retained.
- [ ] Owner configuration: authorize hourly SQL lifecycle activation (24 runs/day, up to one-hour notification delay); publishing/live events remain explicitly outside this pass.
- [ ] Genuine blocker: hosted Auth TTL/expiration callback with supported pending-change invalidation remains unavailable; no guessed expiration or managed Auth token edits. New lifecycle does not claim unattended email expiration.
- [ ] Financial evidence: legacy Connect environment/company and existing membership entitlement remain unlinked; new Network intent reconciliation requires an explicit server-created obligation/recipient link from an authorized payment flow. No charge flow invented and no ordinary trip payout treated as Network payment. Full evidence writes/scheduled transitions untested under real-write prohibition.

# Pass 3L — connected payments, verification and email audit
- [x] Owner-confirmed secure setting enables server recent-AMR/password reauthentication and standard Auth update; requested/confirmed/canceled triggers and sanitized failed/expired code outcomes audit permanently. Signed-in personal settings panel verified without submission.
- [x] Extended subscriptions/workspaces rather than duplicate products/tables; existing nemt_membership_monthly_v2 price and current Stripe invoice/charge evidence drive audited Semi only for explicitly linked business entitlement. NULL retains legacy directory status; no existing membership linked or modified.
- [x] Extended trip_distributions with scoped locked completion-information/dispute/resolution actions, New York three-weekday deadline, pause duration, safe timestamps/audit and completion/dispute in-app notices. Payments tab displays safe states; no charging path or real actions exercised.
- [x] Shared badge labels/explanations on directory list/profile, account identity, admin provider rows and detail overlay; scoped billing admin reason/confirmation pause, Master protection, no normal manual approval.
- [x] 42 focused tests/123 assertions pass, anonymous financial RPCs denied and direct badge recalculation denied to authenticated users; harness type/production build OK. Signed-in settings and admin badges read-only checked. Counts unchanged: 7 requests, 5 trips, 28 profiles, 14 memberships, zero audit entries.
- [x] Superseded by completion: automatic evidence calculations/entry/event connections now built; legacy unlinked records still do not qualify.
- [x] Superseded by completion: explicit Network Stripe reconciliation and prepared SQL lifecycle built; activation and authorized payment obligation linkage remain separately listed above.
- [ ] Blocked: live refund/dispute webhook subscriptions deliberately not enabled under no-real-account-change rule; test webhook expanded only. Live setup needs explicit authorization, no publishing performed.
- [ ] Blocked: explicit cancellation and unattended expiration of pending Auth changes need authoritative hosted lifecycle support; current code audits actual pending removal and provider-reported expired code, never treats dismissal/time alone as cancellation/expiration. Full email/payment end-to-end untested under no-real-action restriction.

# Pass 3K completion — email security and automatic verification
- [x] Historical Pass 3K: secure setting unreadable and feature disabled then; superseded by owner-confirmed ON and Pass 3L initiation/lifecycle above.
- [x] Saved approved $10 membership/30-day trial, five-trip Gold, three-business-day sender initiation and 24-hour dispute rules; added pure fail-closed eligibility checks and replaced outdated verification copy with approved checklist and explicit inactive status. Existing membership product/directory badges/records/guidance unchanged.
- [ ] Automatic audited levels blocked: authoritative business billing/invoice entitlement, full applicable business/document checklist with business-name match/Stripe linkage, and Network obligation/payment-initiation/settlement/dispute/deadline evidence are absent; must connect these before enabling real badge writes. No invented evidence, no manual approval requirement.
- [x] 16 narrow tests/64 assertions pass; deployed audit/credential/membership/profile access policies inspected read-only; automatic type/production build OK. No broad roles/browser checks, sends, purchases, migrations, real-record changes or publishing.

# Team menu access finding
- [x] CSV uses server-derived single eligible active customer membership capability; sidebar and page guards share checks, Messaging hidden without capability; existing server authorization unchanged. Eight tests/51 assertions pass; signed-in Master Admin CSV/template-upload opens without runtime errors, automatic build OK. Actual member-account browser check unavailable without authorized member identity; no real writes or publishing.

# Pass 3K — account settings and patient routing
- [x] Target-only patient selection with saved/find/inspect/change/remove UI; server trigger validates eligible recipient and stamps MFN IDs; safe Network patient inbox and accepted-follow-up details, never booking/charges/broadcast
- [x] Shared first/last name, phone and saved notification preferences; password reauthentication; sign out other devices preserves current session; personal/verified-email audit storage
- [x] Reused eleven provider settings tabs, contact/services/hours/service-area editor; public-center proximity separate from private verified offer bases
- [x] Reused owner-scoped dispatch integration tools, masked projections, replacement/revocation; added authorized CSV/XLSX/PDF trip/date-range schedule export; kept Pricing/Payouts/Membership/team tools
- [x] Permanent minimal schedule preview confirmation audit with MFN identities, driver IDs/date range and preview-only sent-zero result; no delivery path
- [x] 36 narrow tests, signed-in settings read and denied empty/missing RPC checks, demo provider select/remove/settings tabs pass; harness typecheck/build OK; existing record fingerprints unchanged (7 requests, 5 trips, 28 profiles, 14 memberships), audit has zero rows
- [x] Email-change initiation superseded by Pass 3L after owner confirmed secure setting ON; delivery/confirmation readback remains intentionally untested, no emails sent.
- [ ] Automatic verification blocked: legacy payment/documents remain person-owned with no authoritative business entitlement/Network settlement-dispute-deadline linkage. Five-trip threshold and detailed requirements now approved and covered by pure policy checks above; live directory verification unchanged.
- [x] Preference delivery enforcement: Pass 4A connects unambiguous initial Network opportunities; required and unmapped legacy producers remain unchanged. Missing optional email mappings are explicitly documented in Pass 4A.
- [ ] Authenticated create/save/accept/audit/export/proximity readback blocked: no permitted synthetic writes or populated public-center fixtures; tested UI choices in isolated demo only and safe live reads/denials, not a complete end-to-end workflow

# Routing and security clarifications
- [x] Owned trips remain Trips/Reservations/Schedule/History; provider offer/proposed-amount/sent activity moved to shared Network page in live and demo, accepted referral confirmation stays under Trips
- [x] Request creation has no distribution creation; separate sharing/payment acknowledgement and wave confirmation retained. Card persistence projects only Stripe IDs/brand/last4/expiry; personal settings expose no role/account_type change. Demo reads remain isolated; 30 focused tests and preview navigation pass, automatic build OK, no writes/publish
- [x] Patient provider selection connected in Pass 3K; targeted request create/accept readback remains untested under real-write prohibition
- Deferred: email changes remain unavailable/read-only; hosted secure-email-change setting not verified and no auth settings or email sends changed

# Pass 3J — training integration and shared details
- [x] Reused six source readings, 25 questions, sequential answer feedback, 80% pass and retake; existing ownership/certificates remain authoritative, no source accounts/secrets/storage
- [x] Training views, materials, result history, safe isolated preview and authenticated multi-course cart; both existing $50 price mappings retained, missing mappings blocked
- [x] Shared colored detail sections/frame for requests/trips/offers/drafts; schedule click wired, original RLS preserved, notes included and dates readable
- [x] Narrow rule tests, signed-in safe preview/materials/cart/admin and authorized detail opening passed; automatic typecheck/build OK; record fingerprints unchanged (0 enrollments/certificates/attempts, 5 trips, 7 requests)
- [ ] Blocker: purchase-to-completion/certificate readback intentionally untested because purchases/attempt writes are forbidden and no existing enrollments are available
- Deferred: source has no question/material/visibility/attempt-rule editors or durable progress; adapted Master-only completion search, not a new management system. Checkout Stripe call was not exercised to avoid creating customer/session records. Source historical certificates require an export if requested.

# Pass 3F completion and Build 1
# Pass 3I — implementation
- [x] Shared New Trip access and provider-created request history separate from incoming offers
- [x] MD notes restore delivery-only secure drafts, original text retained; existing validation unchanged
- [x] Messaging account/sender/subject/preview search, matching borders, combined unread indicator
- [x] Fleet & Drivers reuses existing actions/capacity; legacy links redirect to correct tab
- [x] Earnings & Payments reuses financial tools; single provider-owner access only, no fake preview finances
- [x] Schedule one/multiple/all-driver date/range preparation, confirmation, session-only safe audit; no sends
- [x] Shared header controls and bottom identity, no top identity repeat
- [x] Network reminder and normalized capability labels
- [x] 16 focused tests and six preview-page opening checks pass; automatic typecheck/production build clean; no publish or real writes
- [x] Durable preview-only audit added in Pass 3K; real sending remains disabled and requires an approved delivery workflow
- [ ] Blocker: workspace-wide financial team access needs an approved financial permission model; legacy owner-only tools remain restricted
- [ ] Blocker: saved MD draft authenticated readback not exercised because real-record writes are prohibited; parser/restoration and form opening checked
- Deferred: distance search, dispatch/API/exports Settings, major Admin/security redesign, unrelated public polish, sizing controls
# UI improvements — grouped continuation
- [x] Pass 1: repaired Vehicles missing-type crash and fleet error states; explicit Training empty/error state (no training rebuild); restored live provider notification control; identity above Change Log; full-width compact notes and draft-only instructions; public Sign In icon/order; isolated opt-in removable conversation examples in both portals/previews. Two navigation tests and harness build pass; signed-in Master Admin live pages and preview note/example read-remove flows checked without saving/sending.
- [x] Smart Notes copy addendum: removed "Operational business notes"/"Private to you"/team-sharing wording, instruction now "Write quick notes or create trips with note shortcodes", placeholder "Type your note here...", compact one-line workflow reference; typing/save/archive/restore/Back to notes/Create trip from note and private permissions unchanged, no stored-note or parser changes. This earlier copy-only stage was superseded by the approved shortcode parser below.
- [x] Smart Notes shortcode parser (src/lib/note-shortcodes.ts): full owner-supplied dictionary, case-insensitive, colon or space, bare codes only when uppercase/line-start so prose like "confirm the lift" is not read as a code; maps only onto fields the New Trip form actually restores, everything else kept in Additional Information; compact common-code reference, collapsible full guide, live "what this note will fill" check. 10 bun tests pass, type check and build OK; form verified to open filled from a parsed draft (temporary draft deleted afterwards).


- Deferred: Pricing/content polish, sizing settings and proximity search; Network reminder/capability labels completed in Pass 3I. Proximity needs authorized verified-location data.
- Deferred: dispatch exports/API Settings and live schedule send/audit; safe schedule preparation completed in Pass 3I.
- [x] Training rebuild — source supplied and integrated in Pass 3J; checkout and completion verification limits listed above
- [x] Later build: Admin and shared Profile & Security presentation completed in Pass 3Z; existing permission and authentication systems retained.

- [x] Email update: replaced Lovable queue sends, preserved templates/history, signed outcome receiver, removed five replaced repo files; 25 tests pass and harness build OK; sign-in renders and unsigned callbacks return 401. No real sends or publish. Independent Maps confirmation and driver assignment/schedule notification queue paths unchanged.
- [x] Latest brief: payment responsibility acknowledgement, active wave recipients, shared conditional field layout, exact selected service/trip types, offer amounts/history, People account-status/type/email filters
- [x] Ten focused tests pass; harness build OK; acceptance lock/rollback predicates confirmed; counts unchanged at 28/13/7/5, zero messages/offers, seven disabled tests
- [x] Controlled-offer actions wired; failed association rolls back, source/test-state checks and execution grants hardened
- [x] Shared permission-filtered request/trip overlay, safe offer frame, related record entry points
- [x] Admin dashboard groups and Administrators layout
- [x] People search/activity/status/details, in-app messaging, protected removal controls (no real removal/message performed)
- [x] Small shared Contacts width adjustment
- [x] Current harness build OK; 15 focused tests pass; record totals unchanged at 28/13/7/5 and zero messages/offers
- [x] Business workspace RLS and explicit team Read/Manage permissions; creator identity preserved
- [x] Draft load/save/resume wiring, wheelchair capacity, schedule vehicle filter and conflict indications
- [x] Reviewed distribution, manual distance waves and verified service-base eligibility controls
- [x] Addressed offers, negotiation history, locked acceptance, reservation/schedule association and in-app event functions
- [x] Provider/scoped admin controls, future timing settings (automation off), internal feature entries (partial; public approval false)
- [x] Narrow rule tests, signed-in admin read check, current build result and unchanged record counts
- [ ] Two-provider concurrent acceptance and authenticated overlay readback — blocked: sandbox cannot assume authenticated role or execute protected network RPCs; no real trips or disabled accounts may be used
- [ ] Saved-draft/accepted-provider UI readback — blocked: no approved synthetic authenticated fixture; broad browser review explicitly excluded
- [ ] Contractor assignment-specific controls — deferred outside Build 1; requires approved assignment-sharing design
- [ ] Direct authenticated cross-workspace check — blocked: read-only sandbox is denied execution of protected network access functions; no approved synthetic identity

# Pass 3G — Provider Network, messaging, notes, shared portal UI
- [x] Shared toolbar-control style (.portal-toolbar/.portal-control/.portal-search); Schedule toolbar on one aligned row, visible Vehicle label removed (aria-label kept), equal heights
- [x] Provider Network two-panel layout (list left, profile right; mobile Back to Providers); profile shows safe public business fields only; verified badge from existing RPC, no new statuses
- [x] Message Provider reuses find_or_create_workspace_conversation (no duplicates), permission-checked, safety notice in dialog
- [x] Email-style messaging: sidebar + conversation with mobile list-first and Back to Conversations in WorkspaceMessaging and MessagesPanel; green static unread dot on Messaging nav; read-on-open kept; read-only admins no longer see send/compose/delete controls
- [x] Platform Requests: platform_requests + platform_request_events (MFN-Q- IDs, RLS, grants) via migration 0019; provider tab in Account settings; Admin Messaging REQUESTS tab with reply + status changes + history; no external email
- [x] Notifications: request links open the shared detail overlay; category/unread layout retained; search icon spacing via shared style
- [x] Smart Notes sticky redesign: lighter pale yellow, click-to-type single field, Save/Archive/Restore, list sidebar, mobile list-first, private-to-creator kept
- [x] Notes-to-trip: CREATE TRIP FROM NOTE saves a server-side draft carrying only the note text into Special instructions and opens the draft form; no auto-submit, no browser storage
- [x] Compact identity block under logo (name, role with icon, MFN ID; no email; MFN removed from footer)
- [x] Sidebar hover effect preserved (existing .portal-sidebar::after rule untouched)
- [x] Contacts pages widened modestly (max-w-7xl) with balanced columns
- [x] Checks: tsgo clean, harness build OK 00:19Z, record counts unchanged at 28/13/7/5 with zero messages/offers/platform requests; cross-workspace messaging guard unchanged (can_access_workspace_messages re-verified on every write; direct authenticated execution remains sandbox-blocked as before)

# Pass 3M completion (Option 1)
- [x] Shared overlay: blue top border, context titles, visible MFN ID, gray canvas/white cards, readable dates, ZIPs, deactivated warning; admin status/history and actions inside
- [x] Admin actions: Edit/Save, Deny (reason, In Review only), Deactivate (soft, reason) via audited server function; Resend and Forward/Redistribute disabled with explanation
- [x] People & Accounts: single email, ZIP/city/address, edit details, deactivate/restore with reason (Master Admin and disabled test accounts protected), Open in Messaging selects the conversation
- [x] Provider Viewed recorded once on explicit live-portal open; database limits it to the selected provider while Distributed
- [x] Messaging sidebar red dot includes unread website contacts; removable in-memory DEMO samples when lists are empty
- [ ] Owner decision: Resend needs a chosen request-notification email (none exists to resend)
- [ ] Owner decision: approve the provider-offer distribution build before Forward/Redistribute is enabled

# Editable settings / email preferences continuation (from 25660e61)
- [x] Driver assignment email: business switch (default off, owner/admin RPC, Save/Cancel, preview blocked) + per-driver opt-in (default off); both required plus valid email and server launch flag (still off). 13 notice tests pass.
- [ ] Not started this pass: remaining editable Settings tabs, shared Edit actions, draft restore verification, Fleet/Administrators padding, financial/Dispatch/Medicaid cleanup, duplicate/wording sweep, Scheduler drop tests, responsive checks.

## Trips/Reservations/Child Care pass
- [x] Form order, passengers, hidden location metadata, route estimate, Add Stop, invite position
- [x] Child Care rows, storage, review-only pricing
- [x] Reservations two-column active, unified Past/Canceled/History
- [x] Public form simplified, no invoice

## Final Provider Trips Cleanup — Pass 1
- [x] Widen History date/search controls and wrap adjacent filters.
- [x] One Referrals list using existing authorized readers and authoritative direction; preserve masking/actions.
- [x] Five Overview-palette badges and scoped compact card spacing.
- [x] 47 distinct focused tests passed (4 new); synthetic 1280/768/390 checks confirmed full dates, calendar, masked received offers, sent activity, drafts, details and no overflow/page errors. Booked/Unconfirmed trip rows remained empty in supplied preview fixtures; populated browser injection did not load, so populated trip card appearance/actions remain unverified. Automatic preview compilation passed; no manual builds permitted.
- Pass 2 deferred: Past/History merging, grouping, retention and exports.

## Focused native Trips time repair
- [x] Native Provider time fields; always-editable applicable dropoff; manual edits protected from delayed routes.
- [ ] Focused state/payload, synthetic draft restoration and desktop/mobile checks; commit and usage report.

## Dec 8 corrections pass
- Done: assignment-only placement, compact ticks, slimmer leg details, per-leg booking payouts (edit window), W-2 pay settings/approved hours, Referrals Completed + Connections tabs.
- Done: New Booking per-leg payouts before first save (auto-retry + manual retry), provider rate report includes approved W-2 hours without double count. Smoke-tested in admin preview.

# Referral pass #6/#7/#11 (Dec 11)
- [x] #7 Leg dropped on a shared partner driver (column or Available list) opens the existing referral review prefilled for that one leg with the partner named; City, ST | Out of state label (unknown → no label).
- [x] #11 Sender business links (received offer details, sent rows) open the Network Provider Directory tab in the same tab; Back returns to the list.
- [x] Superseded by Dec 12: actual isolated RPC lifecycle verified; directed migration staged unapplied; hosted execution remains off.
- [x] #4–#5 targeted follow-ups addressed in Dec 12 continuation below; remaining limitations listed there.

# Dec 12 approved unpublished continuation
- [x] Current follow-up: advisory vehicle/driver overlap native drop + retry at desktop/390; actual assignment RPC isolated save/retry, same driver/vehicle and unknown zones; independent inactive/cross-provider rejection; times retained. Version 1 correction staged unapplied.
- [x] #16 Shared single-page Media Library below People; inline filters/search/categories, compact existing table, optional upload expiry, private uploads/links and original source references. Version 1 private schema + existing lifecycle expiry sweep staged unapplied.
- [x] #16 Actual upload/open helpers with synthetic bytes and PGlite RLS; unrelated provider/customer/contractor/view-only denial; immediate/natural expiry/version dedupe and internal date restriction. Desktop/390 preview upload and filters checked; no live files or notifications.
- [x] Mobile Month next/previous/search/partner-only detail verified; actual PayerDialog edit/submit/retry readback via synthetic local save adapter, no pricing writes.
- [x] 45 focused tests passed; latest automatic compilation OK. Recorded credit window 9.10 before final follow-ups, not final total.
- [ ] #16 Hosted upload/signing and hourly runner await unapplied migration approval; Dropbox credentials absent. Existing credential expiry notifications retain legacy lifecycle (not newly version-deduped); employee references have no saved expiry field. Source-reference expiry editing and live role/form execution not claimed.
- [x] #6/#7 Versioned unapplied directed single-leg referral migration; stable receiver, closed discovery/read/accept scope, explicit broad mode preserved.
- [x] #6 Actual isolated send/accept/assign/complete/retry with three synthetic providers; return privacy, outbound retention, one agreed settlement and separate payout. External evidence/services replaced only by explicit fixture helpers.
- [x] #11 Same-tab Directory browser Back restores Sent and negotiating filter at 1280/390.
- [x] #4 Dated multi-stop range query and authorized partner-only details; preview cards and individual leg detail checked at 1280/390.
- [x] #5 Day-specific vehicle filter; native filtered successful drag keeps 09:00–10:00; conflicting vehicle drop refuses and retains 07:34/overlap; desktop/phone checked.
- [x] #17 Existing staff payer submit saved/read back in ephemeral fixture, no rate writes; seven existing save-flow tests passed. Actual staff browser form authorization not exercised.
- [x] 44 focused checks passed; automatic build OK. No production database/config changes, publication, external sends or funds.
- [ ] Hosted execution of directed referrals waits for separate migration approval; never applied in this pass.
- [ ] Full independently attested pilot/funding/invoice/services and concurrent database sessions not exercised; only named fixture evidence, single-session PGlite transactions.
- [ ] Physical touch dragging and hosted staff-form authorization remain unverified; mobile Month and actual synthetic form now checked above.
- [x] Other outstanding checklist remains separate: #16 Media Library; prior launch/Stripe/Dropbox/Maps/SMS and unrelated cleanup tasks unchanged.

# Pass 5 — Earnings screens (Dec 17, built, unpublished)
- [x] Provider Earnings & Payments: MM/DD/YY From/To with left icon, calendar left, 4x2 status totals, no clock line; compact settlement worksheet (Number, Account type, Name, Account ID, Direction, Accepted, Settlement, Pay by, Release eligible, Hold, plus existing Status); Award reconciliation in details (legs, agreed offer, record count, difference). Migration 0188 is read-only.
- [x] Driver Earnings: Day/Week/Month/Year with arrows beside the caption, Today, outlined grid with period total, PDF for Week/Month/Year only; own completed legs, approved W-2 hours and recorded adjustments.
- [x] Tests: pass5-earnings (7), marketplace-award-isolated incl. reconciliation (PGlite 7, PostgreSQL 8), preview checks at 1280 and 390.
- [ ] Not exercised: live signed-in provider/driver accounts with real records (hosted has 0 settlements); live W-2/adjustment rows on screen.

# Pass 7 — People and patient schedules (approved, unpublished)
- [x] Shared authorized itinerary and recorded wait/price projection, no schema or pricing changes.
- [x] People directory/search/pagination, separate patient itinerary/Edit and Payers to Assign.
- [x] Shared patient itinerary and selected PDF/XLSX with original legs and totals once.
- [x] Isolated permissions/selection/export tests; desktop/phone and actual file comparison; checkpoint/cost/commit.

- Checks: 22 focused itinerary/access/People tests and 10 existing wait tests pass. Desktop/phone clicks and parsed browser PDF/XLSX pass; all three independent review findings corrected.
- Limits: no hosted patient reads/writes or live-account end-to-end check; existing server RLS mocked in isolated tests, not a new SQL-policy audit. PDF uses compact outlined rows rather than the reference’s side-by-side address blocks; XLSX uses exact headers/types but not its decorative styling. Missing legacy fares, per-leg assignment and instructions stay withheld/not recorded.

## Pass 8 (preview only)
- Done: People six-column grid and Payers to Assign grid; itinerary wait from confirmed invoices; shared sidebar control by the wordmark; driver Day/Week/Month per-leg grid, Driver App tab; provider month leg details.
- Open, needs owner input: saved patients/contacts/payers have no display ID to show; driver legs record street and city only; no driver timezone setting exists (device date is used); live signed-in accounts not exercised.

# Settings V2 (Dec 22, unpublished preview; hosted database change 0197 applied)
- [x] Four Settings tabs per the approved reference; provider profile page; rates per service across three columns with tiers; Notepad comma-separated codes; dotted upload boundaries; logo/banner screening.
- [x] Billing price switched to $25/month; $299.99 yearly price created (test; goes live at next publish).
- [ ] Yearly checkout: needs the Network add-on billed on its own subscription and membership recognition for the yearly price.
- [ ] Membership checkout stays closed by the existing purchase-terms gate; Terms and payment policy text still say $20 and need a new approved version.
- [ ] New Trip always charges the Provider column; Connections and Contractor totals show as a reference only (no automatic out-of-area choice, no automatic contractor payout fill).
- [ ] Not exercised with a real signed-in provider: profile save, uploads and screening call, connection request/accept/remove, rate save on the hosted database.

# Provider five-page repair (current request)
- [x] Compact independently scrolling split boards, solid clipped-value tooltips, existing five-row paging.
- [x] Network In progress combines direct and Marketplace activity; remove duplicate details and use explicit offered-leg acceptance labels.
- [x] Connections visitor-safe logo/profile details and Settings sharing link; Messaging reuses the same Connections operations.
- [x] Fleet Vehicles includes all vehicles; preserve full driver/vehicle forms and use individual driver pay instead of global W2 rates.
- [x] People separated next-trip address fields, real original legs without displayed fares, contact management and fresh authorized record exports.
- [ ] Exact pre-acceptance addresses, sibling completion/assignment statuses: require separately approved access projection; current privacy restrictions retained.
- [ ] New adjustment fields/default inheritance beyond the existing individual driver pay model: needs saved schema/calculator design, not client-only controls.

- [x] Focused verification: 52 tests across 8 suites passed; five populated pages tested at 1280 and 390, list/record downloads and Messaging Connections; original Medicaid/needs and Driver pay editors checked.
- [ ] Hosted provider mutations (trip creation, assignments, notes, requests/messages) not exercised: current signed-in account has no usable provider workspace; no production rows were written.
- [ ] Provider profile logos/vehicles live projection not exercised with a real connected provider; preview retains existing fixture identities.
- [ ] Contractor relationships retain original specialized screen (no compact pager/export redesign); full authorized operations retained.

## Driver phone app (expo/)
- [ ] Connect sign-in: once `expo/integrations/supabase/client.ts` exists, run the supabase-auth-expo install and point `expo/lib/driver-session.ts` at it (waits on the next message; the account client is generated at the start of a run).
- [ ] Needs new secure backend support before building: driver-recorded pickup/drop-off times, per-leg completion, signature, cancel remaining legs with reason, W-2/W-9 acknowledge, editable wait, clock in/lunch, rider Text/Call, edit home base from the phone.
