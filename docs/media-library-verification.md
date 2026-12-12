# Dec 12 unpublished Media Library and Schedule follow-up

## Verified
- 45 focused tests passed across nine files. PGlite only; no shared database mutations.
- Actual `assign_schedule_leg` definition from version-1 staged SQL executed for same-driver/same-vehicle overlap, retry, unknown timezone fallback, inactive vehicle rejection and unrelated provider driver rejection. Existing booking reconciliation/locking retained original 15:17–16:02 and outbound assignment. Named fixture helpers supply eligibility/access; independent helpers still reject inactive/unrelated resources.
- Native Schedule MIME drop handler in shared Master preview at 1280 and 390 accepted vehicle overlap twice, retained original 07:34, and displayed a small warning. This is preview placement, not a hosted database save.
- Media Library actual upload/open server helpers executed with synthetic PDF bytes, a local object adapter and ephemeral PostgreSQL row/object RLS. Metadata and file reference read back. Other provider/customer/contractor/view-only readers and uploads denied. No real Storage request.
- Expired upload and natural expiration sweeps created existing in-app notifications once per expiry version/recipient; retries did not duplicate. Renewal/re-expiration created a second version notice. Browser cannot supply internal sweep dates. Existing scheduled lifecycle definition extended and exercised with a synthetic lifecycle stub; no new timer configured.
- Shared Media Library desktop/390 preview: All Files and Images initial; Documents/Images update same list; category/search intersect; synthetic upload with optional expired date appears as a link; no page errors or horizontal overflow.
- Mobile Month Next/Previous, search and authorized partner-only detail checked; no Open booking action for partner-only leg.
- Actual PayerDialog rendered with a local React renderer, edited, submitted twice and read back through a PGlite adapter; no rate writes or replacement insert. Authorization/rate hook represented by explicit staff fixtures, not hosted permissions.

## Staged, never applied
- `docs/unapplied-migrations/20261212_schedule_overlap_v1.sql`: remove vehicle overlap refusal, return driver/vehicle overlap warnings including unknown local zones; preserve independent eligibility and assignment-only times.
- `docs/unapplied-migrations/20261212_media_library_v1.sql`: provider media identity, RLS, existing private provider-docs policies, expiry-version claims, in-app notifications and existing lifecycle runner extension. No bucket creation/configuration/backfill/cron activation.
- Previously staged directed-referral version 1 remains unapplied.

## Limits
- Hosted file upload/signing, hosted assignment and scheduled runner require migration review/application; none exercised on production.
- Existing employee and credential records are referenced without copying. Employee records have no expiry field; credential expiry uses retained legacy lifecycle, not the new Media Library version claims. Editing expiry on existing source references remains unfinished.
- Dropbox integration exists, but its app key/secret/refresh token are absent and no Dropbox connection is available. Existing private Storage used; no external setup attempted or secrets requested.
- Physical touch dragging, concurrent database sessions and hosted staff-form authorization remain unverified.
- #11 Directory Back was verified in the prior pass and not changed or rerun here.

## Other outstanding activation/services/cleanup
- Directed-referral and current overlap/Media Library migration review/application.
- Stripe test activation, Accounts v2 liability decisions, funding/matching pilot readiness and financial gates.
- Dropbox authorization; deployed Google Maps acceptance; email/SMS delivery acceptance (SMS/Twilio deferred).
- Existing-account invitation delivery and exact-contact lookup approval/rate limiting.
- Coordinated one-Save-per-Settings-tab, safe active-trip editor, payer-source evidence, Dispatch/Medicaid/Overview duplicates and remaining legacy table cleanup.
- Populated hosted save/readback, exhaustive permissions/concurrency and public dynamic-page verification.

## Credits and preservation
Recorded request window: 9.10 credits as of 03:29:10 UTC, excluding later/final charges. No publication, real users/files/customer records, notifications, external delivery, funds or live configuration changed.
