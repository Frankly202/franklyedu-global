# FranklyEdu Student Referral Programme — Completion Roadmap

This is the canonical, end-to-end finish line for the referral programme. The companion
[admin roadmap](./student-referral-admin-dashboard-roadmap.md) defines only the essential admin
workflow. Keep the existing public site, application routes and contact flows unchanged.

## Current status

**Participant registration and authentication: implemented and locally verified. Programme: not
yet production-ready.**

- Participant registration, login, logout, session refresh, protected routes, owner-scoped reads,
  referral links and consent-gated referral submission are implemented locally. Registration
  creates only the participant role and records the active localized privacy consent before
  dashboard access.
- Admin authentication and workflow operations are development-only. Local operations include
  referral and duplicate review, manual admission/registration confirmation, reward decisions and
  restricted privacy-request handling.
- Account erasure is implemented as a restricted privacy operation; durable account deactivation
  is not. A local database guard prevents newly fulfilling account-closure requests until an
  access-deactivation outcome is implemented; erasure or case closure does not deactivate access.
- Reward eligibility, approval and minimal offline payment recording are separate persisted
  operations. Only manually confirmed successful registrations may proceed to eligibility. The
  student reward is **€170 EUR** and is snapshotted for historical records. Offline payment recording
  links directly to an approved reward, rejects duplicate payments, prevents self-review, and never
  executes automated transfers.
- Core dashboard statistics are implemented locally:
  - Admin overview surfaces persisted counts for participant accounts (excluding administrators),
    submitted referrals, referrals awaiting review, confirmed successful registrations, approved-but-
    unpaid rewards, and recorded payment totals grouped by currency, safely preserving "Not yet available"
    fallbacks when data is undefined.
  - Participant dashboard displays the authenticated participant's own referral counts/statuses and
    own approved, unpaid, and paid reward amounts without fabricating false empty states or mock aggregates.
- Local EN/TR/FR/SW consent policies use the approved notice. The seed is for local Supabase only.
  Production Supabase policy configuration was verified via read-only queries: `public.referral_submission_policies`
  is currently empty (0 active policies for EN, TR, FR, SW), keeping production participant registration
  safely disabled by design until production consent policy records are explicitly configured.
- No production application changes were made. The last production audit reported `NODE_ENV=production`;
  it is not an open blocker. It reported `SUPABASE_ANON_KEY` absent from Render, although the
  current API requires it. Recheck presence and deployment configuration without displaying values.
- The local migration directory contains 21 migrations, through
  `202611290002_referral_offline_payment_recording.sql`. All 21 migrations are now applied and verified on
  **both local Supabase and production Supabase** (`cycqebrgtwptjhupkoir`). `public.referral_admin_record_payment` exists with intended SECURITY DEFINER configuration and execute permissions.
- First-admin bootstrap mechanism: Defined in migration `202611220001_referral_first_admin_bootstrap.sql` under
  the isolated `referral_first_admin` schema. It enforces a strict two-person separation of duties: an approver
  role authorizes the bootstrap for a target user and designated operator role (`referral_first_admin.authorize`),
  and the operator role provisions the admin (`referral_first_admin.provision`). The target must have an
  email-confirmed `auth.users` account and must NOT already have a `referral_participants` record.
  `public.referral_admin_bootstrap_attribution` (from `202611220003`) is an audit read-only function, not a provisioning path.
- Local PostgreSQL admin integration is active for local development via dedicated least-privilege roles
  (`referral_admin_read_api`, `referral_admin_review_api`, `referral_admin_verification_api`, `referral_admin_reward_api`,
  `referral_admin_duplicate_api`, `referral_admin_settings_api`) configured in secure, untracked local environment files.
- The admin workspace connects to real persisted Postgres data, safely falling back if the local database is unreachable.
- End-to-end real-data verification is complete against the connected local database:
  - Six admin overview metrics computed from real persisted records (14 submitted referrals, 14 referrals awaiting review,
    0 confirmed registrations, 0 approved unpaid rewards, 14 participant accounts, `[]` paid totals).
  - Referral review transitions (`pending` -> `under_review` -> `approved`) executed via `referral_admin_review_api`.
  - Manual admission and registration confirmation executed via `referral_admin_verification_api`.
  - Reward eligibility (`qualified`) and approval (`approved`) decisions executed via `referral_admin_reward_api`.
  - Minimal offline payment recording executed via `public.referral_admin_record_payment` with timestamp and tx reference `OFFLINE-TEST-TX-001`, updating `paidTotals` to `[{"amount": "170.00", "currency": "EUR"}]` and decrementing unpaid count.
  - Participant dashboard reflections verified against persisted database records (`admission_confirmation_status: confirmed`, `registration_confirmation_status: confirmed`, `reward_decision: qualified`, `reward_approval: approved`, `reward_amount: 170.00 EUR`, `paid_at` timestamp, `internal_reference: OFFLINE-TEST-TX-001`).
  - Isolated test records safely cleaned up, returning overview metrics precisely to baseline.

### Latest verified local validation

- Real-data end-to-end verification script (`verify-real-data-workflow.mjs`) passed all steps against local Supabase.
- API unit tests passed **166/166** (`bun run --cwd apps/api test`).
- Web unit tests passed **51/51** (`bun run --cwd apps/web test:unit`).
- Workspace lint and typecheck passed with zero errors (`bun run typecheck`).
- Production build succeeded (`bun run build`).
- End-to-end browser smoke test suites:
  - Admin Auth browser smoke (`test:admin-auth-smoke`) passed across 375, 768, and 1440px viewports.
  - Admin route smoke (`test:admin-smoke`) passed across 375, 768, 1024, and 1440px viewports.
  - Participant dashboard browser smoke passed across 375, 390, 768, 1024, and 1440px viewports.
  - Public-site Playwright smoke tests (`test:smoke`) passing.
- Previous full local validation through `202611280001`: pgTAP passed **198/198 assertions across
  seven files**, including registration consent/bootstrap and privacy-request tests.
- These are local results only; they do not verify deployed services, production configuration,
  production policies or production data.

## Prioritised completion checklist

### 1. Participant registration and authentication — locally complete

- The existing Supabase Auth flow now creates accounts server-side, verifies the user session
  against the API, records consent against the active localized policy, then grants only the
  participant role. Client-supplied identity, referral code, role and consent version are not
  trusted.
- Login, logout, refresh-token rotation, session persistence and protected participant routes are
  implemented and tested locally. Accounts without a participant registration/consent record
  cannot bootstrap into the dashboard.
- Recovery delivery remains as currently scoped; do not add email automation or Resend. Production
  account confirmation and recovery delivery still require deployment configuration review.
- Registration is enabled only when the selected locale has an active policy and required Auth/API
  configuration is available. The approved consent copy is displayed unchanged. It includes a
  statement about obtaining a referred student's permission; confirm that this existing wording is
  appropriate at account-registration time before public production rollout.

**Accept when:** local registration, required consent, login, logout, session persistence/refresh,
forced expiry and protected routes pass browser/API tests; anonymous and cross-participant access
is denied; bootstrap is idempotent and cannot grant admin access. Provider email confirmation and
recovery delivery remain unverified and must not be enabled without the required configuration.

### 2. Complete referral submission and tracking

- Keep referral codes server-generated and attribution derived from the verified participant.
- Require the active, approved localized policy and record its version and consent with each
  submission. Fail closed when policy is missing or inactive.
- Preserve validation, idempotency, rate limits, minimized audit events and owner-scoped reads.
- Treat email/name matches as review signals only. Do not use a duplicate signal or submission
  timestamp alone as proof of ownership or first-valid priority. Resolve competing claims manually
  under an agreed rule; do not automate the unresolved rule.
- **Open rule for contested claims:** identify the authoritative existing-student/prior-lead source
  and define the minimum evidence and exceptions for first-valid priority. Until then, retain
  competing submissions for review and do not award contested attribution from matching contact
  details or submission order.
- Show participants only their own referral and manual admission/registration statuses.

**Accept when:** a successful submit persists exactly one attributed referral and consent record;
safe retries do not duplicate it; invalid, unauthenticated, unconsented and cross-owner requests
fail; status changes and history remain consistent.

### 3. Finish essential admin operations

- Use the dedicated admin sign-in and server-side authorization boundary; verify current identity
  and authorization on every protected request. Keep production access disabled until rollout.
- Provide one practical queue for reviewing referrals and duplicate signals, recording a manual
  admission outcome and confirming successful registration directly with the university.
- Prevent an administrator from reviewing or approving their own referral or reward. Keep duplicate
  review, admission, successful registration and reward decisions distinct.
- Retain the restricted privacy-request process: verify identity, restrict access to the assigned
  privacy duties, record case history, and anonymize unnecessary personal data without deleting
  legally necessary financial, consent or audit records.
- Track account-closure requests separately from erasure. Define and implement the minimal access
  deactivation outcome before marking a closure request fulfilled. The local database and admin UI
  now block that resolution; partial and other applicable outcomes remain available. Existing
  historical cases are not rewritten. The deactivation outcome itself remains unimplemented.
  Rolling back the guard removes this protection.

**Accept when:** permitted actions succeed; unauthorized, owner/self-review, stale and conflicting
actions fail closed; each decision records its verified actor, timestamp and immutable history.

### 4. Complete reward approval and offline payment recording — locally complete

- Permit eligibility only after the manual successful-registration confirmation.
- Keep eligibility, approval/rejection and payment recording separate. Preserve the €170 EUR
  qualification snapshot; later settings changes must not rewrite history.
- The minimal authorized admin operation to record a payment **after an offline payment has
  actually occurred** is implemented locally (`public.referral_admin_record_payment` in migration
  `202611290002_referral_offline_payment_recording.sql`, protected API route `POST /admin/v1/referrals/:id/reward-payment`,
  and an offline payment recording form in the admin workspace UI). It records the payment date and
  optional internal reference linked to an approved reward, preventing duplicate records and
  disallowing self-review.
- Keep payment records auditable and protected from unauthorized edits. Never automatically mark
  rewards paid or execute financial transfers.

**Accept when:** unconfirmed or unapproved rewards cannot be recorded as paid; duplicate or
concurrent writes are rejected safely; participant views show only their own persisted eligibility,
approval, amount and recorded-payment status. (Locally verified in API tests and browser smoke tests;
database migration not yet run pending explicit user instruction).

### 5. Finish core dashboard statistics — locally complete

- Admin overview: surfaces participant accounts (excluding administrators), submitted referrals,
  referrals awaiting review, manually confirmed successful registrations, approved-but-unpaid rewards,
  and recorded payment amounts grouped by currency. Computes values safely from persisted records and
  explicit status fields, safely falling back to "Not yet available" if data is undefined or during loading.
- Participant overview: displays the authenticated participant’s own referral counts/statuses and own
  approved, unpaid and paid reward amounts directly from persisted records, distinguishing genuine zeroes
  from unsupported metrics without fabricating summary aggregates.
- Values reconcile strictly with their source records, exclude unauthorized personal data, and reject
  negative, float, or malformed counts.

**Accept when:** dashboard totals reconcile with their source records, exclude unauthorized
personal data, and have tested loading, empty and unavailable states. (Locally verified in API tests,
web unit tests, and browser smoke test suites).

### 6. Production rollout

- Recheck the intended Vercel project and Render service, deployed commits, required variable names
  and scopes, API origin, CORS origins, health/readiness and frontend-to-API connectivity. Verify
  presence only; never expose or copy secret values. Keep the service-role key exclusively
  backend-side. Confirm Render has the anon key required by the current API; `NODE_ENV` was
  previously confirmed as production.
- Compare the production migration ledger and relevant schema/security state read-only against all
  local migrations. Apply only migrations proven necessary, in dependency order, with a reviewed
  recovery plan. Do not apply or roll back migrations based on the old ledger counts.
- Configure the approved localized policies through the normal production process; do not use the
  local seed as a production seed. Confirm empty/missing policy still disables collection.
- Provision the initial administrator strictly via the two-person `referral_first_admin` procedure
  (`referral_first_admin.authorize` called by an approver role, followed by `referral_first_admin.provision()`
  called by the authorized operator role); the target user must have an email-confirmed `auth.users` account
  and must not possess an existing `referral_participants` record.
- Deploy the reviewed frontend/API revisions and verify authentication, consent, submission,
  owner isolation, admin authorization, reward decisions and audit history with controlled test
  accounts and no unnecessary real participant data.

**Accept when:** the deployed commits and configuration match the reviewed release; migrations,
policies and access controls match the intended state; end-to-end desktop, tablet and mobile smoke
tests pass; no secret is present in client assets, responses or logs.

## Essential safeguards

- Use verified user identity and user-scoped database access for participant operations. Keep
  privileged credentials server-side and narrowly constrained.
- Deny by default; enforce ownership and admin authorization in the API/database, not only in UI.
- Collect only necessary personal data; require approved consent at collection; keep credentials,
  contact details and unnecessary personal data out of logs and audit metadata.
- Preserve attributable, timestamped audit history and financial records. Anonymize personal data
  only through the restricted privacy workflow; do not invent retention periods.
- Track account-closure requests separately from erasure; do not report a closure as complete until
  the agreed account-access outcome has been carried out.
- No payment gateway, bank, wallet, processor or automatic payment. An offline payment record is
  only a record of a payment already made.

## Deferred / Out of Scope

- Advanced analytics, forecasting, complex attribution automation, Realtime and custom workflow
  engines.
- Complex role/capability hierarchies. Keep the simple authorized admin boundary; retain the
  dedicated management/technical-admin restriction for privacy operations.
- Elaborate reports, bulk exports, audit exports and unrestricted search.
- Automated payments, payment-provider integrations and payment execution.
- Complex partner/agent commission rules, FX handling and commission transaction workflows.
- Automated university admission verification, university integrations and automated duplicate
  ownership decisions.
- Member badges or verification programmes beyond the account checks needed for referral access.
- Resend and programme email automation until the programme phases are complete.

## Finish line

The programme is complete when checklist items 1–6 pass, the defined business rules are applied
without inference, all essential actions are audited and owner-scoped, and production browser
checks confirm the same behavior as the validated local release. No deferred feature is required
for this finish line.
