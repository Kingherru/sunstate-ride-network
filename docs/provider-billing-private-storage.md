# Provider billing and private storage setup

## Implemented surfaces
- Settings membership: confirmed owner-only recurring subscription cancellation at period end. Stripe updates `cancel_at_period_end`; the existing webhook retains entitlement synchronization. One-time enrollments are untouched.
- Purchase History links to the same Settings membership area, including Stripe Express payouts.
- Stripe Express: Accounts v2 recipient onboarding, stored-account resume and fresh dashboard login links. Owner, workspace and environment are verified. No live creation is enabled.
- Payer editor: optional special base/minimum/mileage/wait amounts per supported service; existing rate-version RPC and quote/invoice snapshots reused. Blank inherits provider amounts, zero is explicit. Disabling appends an inactive version; old active versions do not revive. Other agreement fields remain intact.
- Dropbox: Settings credentials (including Fleet insurance opens) and Fleet private employee documents. Existing objects remain in existing storage; new Dropbox paths use the existing record fields. Files are fetched through authenticated functions, not public/shared links.

## Dropbox configuration — no secrets in chat or source
1. Create a Dropbox API application with **App folder** access; only that application folder is used. Grant `files.content.write`, `files.content.read`, and `files.metadata.read`.
2. Authorize the app with OAuth authorization-code flow using `token_access_type=offline` and a registered redirect URI you control. Exchange the authorization code at Dropbox's OAuth token endpoint to obtain a refresh token. Do not use a short-lived generated access token as a refresh token.
3. Save `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`, and `DROPBOX_REFRESH_TOKEN` in **Project Settings → Secrets**. No tokens are requested, returned to browsers, or committed.
4. This is one project-managed app-folder storage account, partitioned into `/providers/<workspace UUID>/…`; it is not per-provider Dropbox account linking. App authorization enforces isolation on every upload/read. File sizes are capped at 10 MB; allowed signed content is PDF, PNG, JPEG and WebP (business credential picker retains PDF/JPEG/PNG).
5. No customer files were moved. Failed record saves trigger deletion of the new private upload; if cleanup itself fails, the user sees that cleanup is pending. Downloads use authenticated bytes and temporary browser object URLs, never Dropbox shared links.

## Stripe Express configuration remains OFF
No activation values were saved. `STRIPE_CONNECT_SANDBOX_ENABLED=true` would allow test setup only; `live` remains refused. Before any account creation, owner-approved `STRIPE_CONNECT_FEES_COLLECTOR` and `STRIPE_CONNECT_LOSSES_COLLECTOR` must each be `stripe` or `application`. These are financial responsibility decisions, not defaults. Existing managed Stripe credentials are reused; never paste a private Stripe API key.
No Connect events, payouts, transfers, refund policies or financial launch flags were changed. Accounts v2 payout readiness/event compatibility still requires a separately approved sandbox acceptance pass before activation.

## Verification limitations
Stripe and Dropbox were mocked in tests; no provider calls, actual accounts, charges or file transfers occurred. Preview browser checks exercise no-save components. Payer identity and rate-version writes are separate authorized saves: a rate failure reports that the payer was saved, retains the payer ID for retry, and never claims the rate succeeded. Blank values are resolved into an immutable rate snapshot on save, not a perpetual dynamic inheritance pointer. New quote defaults are reviewed again when rates are changed.
