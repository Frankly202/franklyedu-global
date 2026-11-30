# FranklyEdu Referral API

Independent Express API project for the Student Referral Programme, now the `apps/api` workspace of
the FranklyEdu monorepo. It is intended for Render, with Supabase Auth and PostgreSQL. The Vercel
frontend (`apps/web`) remains a separately deployed project.
The local Phase 2 foundation verifies existing-user sessions and provides an audited, on-demand
participant bootstrap. Public registration and referral submissions remain disabled. Participant
data views and selected admin workflows are local-only and explicitly opt-in; production admin
access remains disabled.

## Current foundation

- Express 5 API with Helmet security headers, explicit-origin credentialed CORS, request size limits,
  generic error responses, and request logs that omit URLs, headers, bodies, and personal data.
- `/health/live` checks process liveness. `/health/ready` calls the database health RPC and reports
  only ready/unavailable.
- `GET /auth/session` validates Supabase access tokens server-side. `POST /participant/bootstrap`
  verifies the bearer token, invokes the database-owned bootstrap using the same user JWT, and
  verifies the resulting row through participant-owner RLS. `GET /participant/overview` uses that
  verified JWT for owner-scoped participant and referral counts; it returns only verified account
  access plus persisted referral/enrolment totals, never participant IDs or student details. Both
  responses are no-store. The BFF owns browser sessions with Secure/HttpOnly/SameSite cookies and
  CSRF checks; public registration, referral submissions, and participant data collection are not
  enabled.
- PostgreSQL migrations define participant roles, unique referral codes/references, referral
  attribution and prospective-student details, admission status history, consent records, duplicate
  review flags, reward qualification (initially €170 EUR), separate payment records, and audit events.
- RLS is enabled. Authenticated database users have owner-scoped read policies only; browser writes
  are revoked. Protected admin endpoints verify the current session, role, and capability for each
  request and use restricted server-only database roles. No database credential is sent to the
  browser.
- `bootstrap_referral_participant()` is executable only by `authenticated`, derives its actor from
  `auth.uid()`, assigns only the default participant role, and writes a minimal audit event in the
  same transaction. The API does not use its service-role key for this operation. Production
  deployment of this local migration remains gated on Phase 1 verification.

## Local setup

Use Node.js 22.12+ as the runtime and Bun for workspace installs. Run `bun install` once from the
monorepo root. For local development, `bun run dev:api` obtains the API URL and service-role key
from the local Supabase CLI status in memory, without writing or printing credentials. If the local
stack is stopped, the command starts it. Docker and the Supabase CLI must be available. The API
refuses a non-loopback Supabase URL in this local workflow.

```sh
bun install        # from the monorepo root
bun run dev:api    # from the monorepo root; local Supabase only
```

The API uses port 3000 by default. `PORT` may be set locally. `bun run dev` inside `apps/api` is a
manual-config alternative that loads `apps/api/.env`; only use local Supabase credentials there.
The example file contains placeholder settings and blank credential fields only.

## Supabase setup and migrations

`supabase/config.toml` is local CLI configuration. Run these commands with the working directory
set to `apps/api` (or prefix them with `cd apps/api &&`). Do not link the local development project
to a hosted project. Local reset and test commands use the local Supabase stack only; never supply a
production database URL to a test command.

```sh
cd apps/api
bun run supabase:start    # from the monorepo root; captures generated keys in memory
bunx supabase db reset --local --no-seed
bunx supabase test db
```

For interactive API development, `bun run dev:api` from the monorepo root starts the local
Supabase stack if needed and launches the API. Both commands capture CLI status output; generated
local keys are not written to files or printed.

The checked-in database test is at `apps/api/supabase/tests/referral_foundation.test.sql`. To
validate the manual rollback locally, first apply the migration to the disposable local database,
then pipe `supabase/rollback/202610270001_referral_foundation.down.sql` to `psql` inside the local Supabase
PostgreSQL container with `ON_ERROR_STOP=1`. Confirm the schema objects are removed, then reset the
local database and rerun the migration/tests. This down script destroys the referral schema objects;
never run it against production or a database containing referral data.

The fixed reward is database-constrained to exactly `170.00 EUR`. Qualification and payment rows
are separate. The schema does not automatically qualify or pay a referral. An authorized admin
confirmation workflow must be implemented and audited in a later phase.

## Configuration

| Variable                    | Purpose                                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PORT`                      | Render-provided listener port; defaults to `3000` locally.                                                                                                         |
| `NODE_ENV`                  | Runtime environment.                                                                                                                                               |
| `SUPABASE_URL`              | Supabase project URL.                                                                                                                                              |
| `SUPABASE_ANON_KEY`         | Public Supabase key used with a verified participant JWT for user-scoped RLS operations. It cannot replace the bearer token or assign actor identity.              |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only database access key. Store only in Render's secret environment configuration. Never use in frontend code or logs.                                      |
| `WEB_ORIGINS`               | Comma-separated exact browser origins allowed by CORS. Wildcards are rejected. Render's blueprint defaults to `https://franklyedu.com`; add only approved origins. |

Participant queries and administrator session/role checks use the public key with the verified
user's bearer token, so Supabase RLS evaluates the user's identity. Authentication verification
also uses the public key. The server uses the service-role key only for its readiness RPC; local
admin operations use separately restricted database roles and recheck authorization. The API
rejects an identical service-role key, an `sb_secret_` key, or a legacy JWT without the `anon` role
in the public-key setting. These checks do not prove key provenance or replace a production
effective-grant review. No production service-role privileges are changed by this implementation.

The Stage 5 admin resolver requires `ADMIN_SESSION_PROOF_SECRET`: 32 cryptographically random bytes
encoded as 64 hexadecimal characters, stored server-side only. Missing or invalid configuration
leaves admin authorization unavailable without disabling participant routes. Local development
login requires the same secret in the web server and is restricted to loopback Auth and API
origins. Production admin login and real dashboard data remain disabled.

The resolver checks a separate proof against the provider-verified user and session, checks session
existence through `referral_current_session_exists()` using that user's JWT, and checks the current
role through the existing owner-RLS policy. All checks must pass. The session-status migration must
be present; unavailable or invalid results fail closed. Session-row existence detects sign-out but
does not prove every provider expiry or refresh-token revocation condition.
The resolver assigns the implemented overview, queue-read and separate settings-read capabilities.
Settings-management capabilities are granted to the current binary admin role only when the
separately opted-in local settings adapter is enabled. Individual granular role assignments remain
unapproved.

Local admin read fixtures use live keyset pagination, not a cross-request snapshot. Signed cursors
are bound to the verified actor and query and expire 15 minutes after the first continuation. The
cursor service uses a domain-separated HMAC with `ADMIN_SESSION_PROOF_SECRET`; without a configured
cursor service, admin reads fail closed.
The four programme-wide read queues have an opt-in, local-only PostgreSQL adapter. The
`referral_admin_read_api` login is created as NOLOGIN; a disposable local environment must
separately provision its login credential. Set `ADMIN_READ_LOCAL_ENABLED=true` in both local web
and API processes, and provide `ADMIN_READ_DB_PORT` and the server-only `ADMIN_READ_DB_PASSWORD`
to the API. The API accepts only development mode, loopback Supabase and loopback PostgreSQL; it
never enables this adapter in production. No database credential is sent to the browser. The
default synthetic preview remains unchanged when the flag is absent.

The privacy-request register has a separate local opt-in:
`ADMIN_PRIVACY_REQUESTS_LOCAL_ENABLED=true` in the local web and API processes, plus a server-only
`ADMIN_PRIVACY_REQUESTS_DB_PASSWORD` for the NOLOGIN `referral_privacy_requests_api` role. It also
requires the existing local read adapter and loopback-only configuration. Database owners must
separately provision that local login password and assign `management` or `technical_admin` roles
only to approved active admins; no assignments are seeded. Management verifies identity and binds
the case to an existing participant/referral UUID. Technical admins can erase only that bound
target. The UI confirms the irreversible action; the database enforces the binding again. Archived
cases clear the temporary UUID while retaining minimized actor/time/field-name history. Never use
this local opt-in, database role, or password in production without a separately approved design.

The API verifies the provider token, separate proof, current session, role and capability before
each read. A read-only transaction assumes the non-bypass `referral_admin_read` role and supplies
the verified actor/session to its RLS checks. The login credential is a trusted server credential:
someone with direct database access to it could forge those transaction claims, so it must never be
exposed or reused without a production security and credential-management review. Participant
policies are unchanged. The read role excludes contact data, raw audit changes, participant records,
consents and payments; a narrowly scoped function returns only approved bootstrap attribution.
Read-only transaction defaults are defense in depth, not a credential-level security boundary:
the narrow grants, RLS and function privileges must prevent writes even if a client requests a
read-write transaction. The existing session-existence limitation above also applies here.

Production remains disabled. Before considering activation, review the entire target database's
effective grants and role memberships, provider session-revocation semantics and the ability of a
stolen login credential to forge an active admin's claims. Independently approve server-only
credential provisioning, storage, rotation and network restrictions, and authenticated TLS with
certificate and hostname verification. Do not copy the loopback-only, TLS-disabled local settings.

The local dashboard overview exposes only currency-separated sums of recorded student reward
payment amounts through `referral_admin_payment_totals()`. The SECURITY DEFINER function rechecks
the current admin/session predicate and grants no direct payment-table access. It does not assert
that money was transferred. Referrer, unique-student, pending, successful-registration and
outstanding-reward totals remain unavailable until their definitions and source data are approved.
The aggregate migration is local only and must not be applied to production.

The local settings migration stores separate student and partner settings. Student rewards start
at €170 EUR; partner commission starts unconfigured. Settings are read from PostgreSQL at
`/admin/v1/settings/student-reward` and `/admin/v1/settings/partner-commission`. Locally opted-in
PUT requests require distinct management capabilities, current administrator/session checks, a
revision and an externally verified management approval reference. The reference is recorded, not
independently verified by the application. Changes are atomic with append-only audit entries
containing the actor, timestamp, previous/new values and reference. Stale revisions fail with 409.
Partner amounts require explicit EUR or GBP and are never inferred from the approximate guidance.

New reward qualifications snapshot the current student amount; payments snapshot the associated
qualification amount. Existing qualification and append-only payment records are never rewritten.
There is no partner transaction model yet. The local migration and guarded rollback must not be
applied to production; rollback refuses after settings changes or non-default reward history.
Settings writes use the separate `referral_admin_settings_api` role, initially NOLOGIN, which can
execute only the narrow settings function and has no direct table grants. To opt in locally, set
`ADMIN_SETTINGS_LOCAL_ENABLED=true` in the local web and API processes, enable local reads, and
provide a separately provisioned server-only `ADMIN_SETTINGS_DB_PASSWORD` to the API. Production
mode and non-loopback connections remain rejected. As with the read credential, compromise of this
trusted login can allow claims to be forged; production activation requires a separate security
review and stronger identity assurance.

Local duplicate investigation is separately opted in with
`ADMIN_DUPLICATES_LOCAL_ENABLED=true` in the local web and API processes, local reads enabled,
and a separately provisioned server-only `ADMIN_DUPLICATES_DB_PASSWORD` for
`referral_admin_duplicate_api`. The migration creates this narrow role NOLOGIN. It can execute
only the review/history functions and has no direct table grants. The API and database recheck
admin identity/session and reject the owner of either referral. The writer locks the flag,
compares the latest review-event ID, and atomically records pending investigations, final
decisions and linked corrections in the append-only audit history. Reopening or changing a final
decision requires acknowledgement that the original evidence was reviewed. Legacy decisions
without a rationale remain visible as such; reviewers must consult their original evidence
externally. The UI requires a non-sensitive rationale and warns against personal information;
the application cannot independently verify the evidence or ensure free text contains no personal
information. A decision affects only the flagged pair and never changes referrals, admission or
rewards. The guarded rollback refuses after new review events. This role is a trusted credential
with the same active-admin impersonation risk as the existing local database credentials; neither
it nor the migration is enabled for production.

Referral review is a separate, local-only workflow using
`ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED=true` in the local web and API processes, local reads enabled,
and the separately provisioned server-only `ADMIN_REFERRAL_REVIEW_DB_PASSWORD` for
`referral_admin_review_api`. Migration `202611240001_referral_review_workflow.sql` adds the
independent `pending → under_review → approved/rejected` state, revision and append-only history.
Pending cannot transition directly to a final decision; every transition requires a rationale. The
restricted writer has no table grants and can execute only the referral-review history and
transition functions. The API and database verify the current admin session/role for each request,
exclude the referral owner, lock the referral and compare its expected status/revision, then record
status, actor, rationale, timestamp and audit event atomically. Review approval does not mean
admission, successful registration or reward eligibility. The dashboard asks for confirmation and
warns reviewers not to put student personal data in rationale text; this cannot be automatically
guaranteed. The guarded rollback refuses once any review history or final state exists. This role
and migration are not enabled in production.

Manual admission and successful-registration confirmations are a separate local-only workflow.
Migration `202611250001_referral_manual_verification.sql` adds two independent `unconfirmed` /
`confirmed` states and append-only actor/timestamp history. It does not backfill confirmations from
legacy `admission_status` values such as `enrolled`, referral-review decisions, duplicate outcomes,
or reward records. The states are recorded only after Abraham or Frank has confirmed the outcome
directly with the university; the application does not automate verification, collect evidence
documents, change the legacy admission status, qualify rewards, or send email.

To opt in locally, set `ADMIN_ADMISSIONS_LOCAL_ENABLED=true` in the local web and API processes,
enable `ADMIN_READ_LOCAL_ENABLED`, and provide the separately provisioned server-only
`ADMIN_ADMISSIONS_DB_PASSWORD` to the API for the `referral_admin_verification_api` login. The login
has no direct table grants and can execute only the scoped confirmation/history functions. API and
database authorization check the current admin session and role on every request and exclude an
administrator's own referral. Participants can read only the two confirmation statuses for their
own referrals through existing owner-scoped RLS; confirming administrator IDs and timestamps remain
in the admin-only history. The guarded rollback refuses after confirmation history exists. The
migration, credential, and adapter remain local-only; no production provisioning or migration has
been performed.

Reward eligibility and approval are separate local-only decisions. Migration
`202611260001_referral_reward_decisions.sql` adds an approval state, append-only decision history,
a payment-approval guard and a restricted NOLOGIN `referral_admin_reward_api` role. It preserves
existing qualification amounts and payment records; historical decisions have
`legacy_unknown` approval rather than an invented approval. The rollback refuses after any new
reward decision or audit event. Eligibility requires manually confirmed successful registration,
not the legacy admission status. An authorized non-owner administrator explicitly records an
eligibility outcome and, only for qualified rewards, a separate approval or rejection. Decisions
lock the referral, require a non-sensitive rationale, and atomically record actor, timestamp and
audit event. No decision records or sends a payment. A later explicit payment must have approval.
New qualifications snapshot the configured student reward, initially €170 EUR; setting changes
never rewrite existing snapshots.

Local migration `202611270001_referral_reward_read_status.sql` extends the existing admin read role
with the approval column and a session-authorized payment-existence function, not direct payment
table access. Its rollback removes only those read permissions and the function; roll it back
before the reward-decision migration. With the local rewards adapter enabled, admin queues show
recorded eligibility, approval and payment separately and participant responses include approval
state under the existing owner-scoped RLS. Legacy approval remains unknown, and an absent
qualification is not fabricated as a pending record. When the local adapter is disabled, the
previous contracts remain usable and approval is unavailable. Paid totals still sum only recorded
payments; other undefined aggregate metrics remain unavailable.
Rollback guards require removing the read-status migration before the reward-decision migration,
and the reward-decision migration before manual verification. Decision-history safeguards still
refuse rollback when it would destroy recorded decisions.

To opt in locally, set `ADMIN_REWARDS_LOCAL_ENABLED=true` in the local web and API processes,
enable `ADMIN_READ_LOCAL_ENABLED`, and provide the separately provisioned server-only
`ADMIN_REWARDS_DB_PASSWORD` to the API. The role has no direct table grants. Both requests and
database functions recheck the admin session and current role; the trusted database credential
retains the active-admin impersonation risk described above. Existing-student/prior-lead sources,
first-valid attribution, eligibility criteria beyond confirmed registration, commission-receipt
conditions and decision corrections remain unresolved. The local workflow does not verify them
and is not approved for production use or real payment decisions.

`bun run --cwd apps/api test:admin-read:integration` starts disposable Docker services for real
GoTrue password sign-in and sign-out, PostgREST, API and PostgreSQL checks. It uses isolated test
fixtures, provider-issued sessions and a separately signed forged-claim negative test. It checks
role/session revocation, unauthorized writes, separate settings authorization, audit attribution,
concurrent updates, guarded rollback, historical snapshots, role isolation and transaction-local
identity cleanup, plus manual admission/registration confirmation authorization, owner exclusion,
independent concurrent transitions, append-only history and participant status visibility. It removes
the services after testing. It also checks reward prerequisites, authorization, separate
eligibility/approval transitions, concurrency, immutable snapshots and guarded rollback. No hosted
database or production credentials are used.

The root `render.yaml` pins Bun for workspace installation/build, compiles only `apps/api`, and
starts the compiled server directly with Node. The service remains on Render's Node runtime. It
declares production secrets as unsynchronized values so deployment requires explicit configuration
in Render. Do not copy secret values into the blueprint.

## Data access, privacy, and operations

- `referral_participants.role` defaults to `participant`. Admin role assignment is an operational
  action, not a client-provided registration field.
- Referral rows hold prospective-student contact details separately from participant identity.
  Duplicate candidates are flagged for review; the schema does not merge or reject a referral.
- Audit `changes` is for state/field names and status transitions only. Do not copy names, emails,
  phone numbers, tokens, or request payloads into audit metadata or logs.
- Bootstrap audit reads use a null user actor and event-specific `attribution`: authorization
  includes `databaseApprover`, `databaseOperator`, and `approvalReference`; completion includes only
  `databaseOperator` and `approvalReference`. The local authorized database adapter maps these
  from the corresponding audit changes without exposing raw changes or the operator OID.
  Production audit reads remain disabled.
- Frank's privacy and consent approval is recorded in the programme roadmap. Localized text
  and a shared version (`referral-privacy-v1.0`) were supplied on 2026-11-25. The local Supabase
  `seed.sql` configures the four provided locales and email; it is loaded on local database reset
  only and must never be applied to production. The submission-policy table permits one active
  version per locale; the authenticated policy RPC returns only configured text, and submission
  fails closed when the active policy/version is missing or stale. Never seed synthetic fixtures
  as launch policy.
- Participant reads use the verified user's JWT and owner RLS; admin access requires a verified
  session/current role and enabled capability through the restricted server-side boundary. Do not
  put personal details in logs, audit metadata or free-text rationales.
- Interim purpose-based retention direction: participant data only while the account is active and
  needed for programme administration; referred-student data while processing or relevant to
  programme administration; consent evidence while associated data is processed and as needed to
  demonstrate the basis; and only necessary audit records for accountability, security and disputes,
  minimizing personal information. When purpose ends, delete or anonymize unless legal, financial
  or legitimate audit needs require retention. This sets no fixed periods; no automated
  expiry/deletion is implemented.
- Route privacy requests through the approved contact channel and record only a generated case
  reference, request type, received time, status, assigned handler, resolution, identity-verification
  actor/time and append-only case history. The local register uses separate `management` and
  `technical_admin` assignments; it does not grant access through the general admin role. Abraham
  or Frank must verify identity and bind the case to an existing participant or referral UUID before
  processing. The target UUID is transient case data and is cleared on archive; permanent data-action
  history records only the case, actor, time, target type and changed field names, never the target
  UUID or personal-data values. Do not copy identity evidence, names, email, phone or free-text notes
  into the register or audit metadata.
- A technical administrator can anonymize a target only when its type and UUID match the target
  bound during management identity verification. Participant erasure clears Auth contact and user
  metadata, credentials, identities, sessions, MFA factors and one-time tokens, and marks the
  participant erased. Referral erasure replaces student name/email with non-identifying sentinels,
  clears phone and marks the referral erased. Both are transactional; referral, consent, status,
  reward/payment and audit records are retained. The register requires a recorded erasure action
  before a fulfilled erasure can be resolved, then allows a separate archive transition. Its
  guarded rollback refuses once request, assignment or audit history exists.
- Privacy roles are not provisioned automatically. A trusted database owner must assign them only
  to approved active administrators and record that provisioning in the approved operator
  procedure. The local migration does not create assignments or change production. Fixed retention
  periods and lawful exceptions remain unresolved; the UI and database do not automatically delete
  archived cases or apply a retention schedule. Production activation, target-lookup procedure and
  per-read audit/retention review remain approval gates.
- Supabase service-role access bypasses RLS. Every future API operation must authenticate the user,
  check participant ownership or admin role, validate input, and write an audit event server-side.
- The frontend and Render service are currently on different hosting origins. Before Phase 2,
  confirm the API hostname and browser cookie policy. A custom same-site API hostname may be needed
  for reliable HttpOnly-cookie sessions; do not assume cross-site cookies will be available in all
  browsers.

## Validation

```sh
bun run lint
bun run typecheck
bun run build
bun run test
npx supabase db reset
npx supabase test db
```

Run the API commands from `apps/api` (or use `bun run lint:api`, `bun run typecheck:api`,
`bun run build:api`, and `bun run test:api` from the monorepo root). Run all Supabase CLI commands
from `apps/api`, where `supabase/` lives. These commands are local-only; do not link a production
project or use production credentials for local tests.

The API and local database checks run without a hosted project. The standard `supabase test db`
runner additionally requires `pg_prove`; the SQL test file can be executed directly with `psql` in
the local Supabase PostgreSQL container. Migration apply/rollback has only been checked locally;
create a non-production hosted project and verify its configuration before deployment. This
repository contains no production credentials or linked project reference.
