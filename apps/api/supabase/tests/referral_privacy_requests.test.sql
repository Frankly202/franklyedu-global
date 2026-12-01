create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(35);

grant referral_privacy_requests_api to postgres with set true;
grant usage on schema extensions to referral_privacy_requests_api;

create temporary table privacy_test_cases (
  subject_type text primary key,
  case_number bigint not null
);
create temporary table privacy_test_actions (
  subject_type text primary key,
  action_id bigint not null
);
grant select, insert on privacy_test_cases, privacy_test_actions
  to referral_privacy_requests_api;

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values
  ('00000000-0000-4000-8000-000000000901', 'authenticated', 'authenticated', 'privacy-manager@example.test', '', now()),
  ('00000000-0000-4000-8000-000000000902', 'authenticated', 'authenticated', 'privacy-technical@example.test', '', now()),
  ('00000000-0000-4000-8000-000000000903', 'authenticated', 'authenticated', 'privacy-unassigned@example.test', '', now()),
  ('00000000-0000-4000-8000-000000000904', 'authenticated', 'authenticated', 'privacy-target@example.test', '', now()),
  ('00000000-0000-4000-8000-000000000905', 'authenticated', 'authenticated', 'privacy-referrer@example.test', '', now());

insert into auth.sessions (id, user_id)
values
  ('00000000-0000-4000-8000-000000000911', '00000000-0000-4000-8000-000000000901'),
  ('00000000-0000-4000-8000-000000000912', '00000000-0000-4000-8000-000000000902'),
  ('00000000-0000-4000-8000-000000000913', '00000000-0000-4000-8000-000000000903'),
  ('00000000-0000-4000-8000-000000000914', '00000000-0000-4000-8000-000000000904');

insert into public.referral_participants (user_id, role)
values
  ('00000000-0000-4000-8000-000000000901', 'admin'),
  ('00000000-0000-4000-8000-000000000902', 'admin'),
  ('00000000-0000-4000-8000-000000000903', 'admin'),
  ('00000000-0000-4000-8000-000000000904', 'participant'),
  ('00000000-0000-4000-8000-000000000905', 'participant');

insert into public.referral_privacy_admin_assignments (user_id, access_role)
values
  ('00000000-0000-4000-8000-000000000901', 'management'),
  ('00000000-0000-4000-8000-000000000902', 'technical_admin');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000904', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000904","session_id":"00000000-0000-4000-8000-000000000914"}', true);
insert into public.referrals (
  id, referrer_id, attributed_referral_code,
  referred_student_name, referred_student_email, referred_student_phone
)
select
  '00000000-0000-4000-8000-000000000921',
  participant.user_id,
  participant.referral_code,
  'Privacy Test Student',
  'privacy-student@example.test',
  '+15550000001'
from public.referral_participants participant
where participant.user_id = '00000000-0000-4000-8000-000000000904';

insert into public.participant_consents (
  participant_id, consent_type, policy_version, locale
) values (
  '00000000-0000-4000-8000-000000000904', 'privacy_notice', 'privacy-test-v1', 'en'
);
insert into public.referral_consents (
  referral_id, consent_type, policy_version, locale, consented_by
) values (
  '00000000-0000-4000-8000-000000000921',
  'referrer_permission_to_share_student_details',
  'privacy-test-v1',
  'en',
  '00000000-0000-4000-8000-000000000904'
);

select extensions.ok(
  not has_table_privilege('referral_privacy_requests_api', 'public.referral_privacy_requests', 'SELECT')
    and not has_table_privilege('referral_privacy_requests_api', 'public.referral_privacy_requests', 'INSERT'),
  'the dedicated API role cannot read or write privacy tables directly'
);
select extensions.ok(
  has_function_privilege('referral_privacy_requests_api', 'public.referral_privacy_request_create(text)', 'EXECUTE')
    and has_function_privilege('referral_privacy_requests_api', 'public.referral_privacy_request_list(bigint,integer)', 'EXECUTE'),
  'the dedicated API role can invoke only the restricted request RPC boundary'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.referral_privacy_request_list(bigint,integer)', 'EXECUTE')
    and not has_function_privilege('service_role', 'public.referral_privacy_request_list(bigint,integer)', 'EXECUTE'),
  'browser and service roles cannot invoke privacy request RPCs'
);
select extensions.ok(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'referral_privacy_data_actions'
      and column_name = 'subject_id'
  ),
  'the permanent data-action ledger does not retain a direct subject identifier'
);

set local role referral_privacy_requests_api;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000903', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000903","session_id":"00000000-0000-4000-8000-000000000913"}', true);
select extensions.throws_ok(
  $$select public.referral_privacy_request_list(null, 10)$$,
  '42501',
  'Privacy request access is unavailable.',
  'an unassigned administrator cannot read the restricted register'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000902', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000902","session_id":"00000000-0000-4000-8000-000000000912"}', true);
select extensions.throws_ok(
  $$select public.referral_privacy_request_create('erasure')$$,
  '42501',
  'Privacy request access is unavailable.',
  'a technical administrator cannot create or manage requests'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000901', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000901","session_id":"00000000-0000-4000-8000-000000000911"}', true);
insert into privacy_test_cases
select 'participant', (public.referral_privacy_request_create('erasure')->>'caseNumber')::bigint;
insert into privacy_test_cases
select 'referral', (public.referral_privacy_request_create('erasure')->>'caseNumber')::bigint;
select extensions.is(
  (select count(*)::integer from privacy_test_cases),
  2,
  'management creates distinct requests with generated case references'
);

select extensions.throws_ok(
  format(
    $$select public.referral_privacy_request_verify_identity(%s, 'participant', '00000000-0000-4000-8000-000000000999')$$,
    (select case_number from privacy_test_cases where subject_type = 'participant')
  ),
  '22023',
  'Invalid verified subject.',
  'identity verification rejects an unknown account instead of binding a guessed target'
);
select public.referral_privacy_request_verify_identity(
  (select case_number from privacy_test_cases where subject_type = 'participant'),
  'participant',
  '00000000-0000-4000-8000-000000000904'
);
select public.referral_privacy_request_verify_identity(
  (select case_number from privacy_test_cases where subject_type = 'referral'),
  'referral',
  '00000000-0000-4000-8000-000000000921'
);
select extensions.throws_ok(
  format(
    $$select public.referral_privacy_request_verify_identity(%s, 'participant', '00000000-0000-4000-8000-000000000904')$$,
    (select case_number from privacy_test_cases where subject_type = 'participant')
  ),
  'P1201',
  'Privacy request changed.',
  'a verified identity and its target cannot be silently replaced'
);

select public.referral_privacy_request_update(
  (select case_number from privacy_test_cases where subject_type = 'participant'),
  1, 'in_progress', '00000000-0000-4000-8000-000000000902', null
);
select public.referral_privacy_request_update(
  (select case_number from privacy_test_cases where subject_type = 'referral'),
  1, 'in_progress', '00000000-0000-4000-8000-000000000902', null
);
select extensions.throws_ok(
  format(
    $$select public.referral_privacy_erase_participant(%s)$$,
    (select case_number from privacy_test_cases where subject_type = 'participant')
  ),
  '42501',
  'Privacy request access is unavailable.',
  'management cannot execute technical erasure'
);
reset role;

set local role referral_privacy_requests_api;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000902', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000902","session_id":"00000000-0000-4000-8000-000000000912"}', true);
select extensions.throws_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 2, 'resolved', '00000000-0000-4000-8000-000000000902', 'fulfilled')$$,
    (select case_number from privacy_test_cases where subject_type = 'participant')
  ),
  '42501',
  'Privacy request access is unavailable.',
  'technical administrators cannot decide request outcomes'
);
insert into privacy_test_actions
select 'participant',
  (public.referral_privacy_erase_participant(
    (select case_number from privacy_test_cases where subject_type = 'participant')
  )->>'actionId')::bigint;
reset role;

select extensions.is(
  (select email from auth.users where id = '00000000-0000-4000-8000-000000000904'),
  null,
  'participant erasure removes the account email'
);
select extensions.ok(
  (select deleted_at is not null and encrypted_password = ''
   from auth.users where id = '00000000-0000-4000-8000-000000000904'),
  'participant credentials are disabled and erased'
);
select extensions.is(
  (select count(*)::integer from auth.sessions
   where user_id = '00000000-0000-4000-8000-000000000904'),
  0,
  'participant sessions are revoked'
);
select extensions.ok(
  (select privacy_erased_at is not null
   from public.referral_participants
   where user_id = '00000000-0000-4000-8000-000000000904'),
  'the participant history row is retained with an erasure marker'
);
select extensions.is(
  (select count(*)::integer from public.participant_consents
   where participant_id = '00000000-0000-4000-8000-000000000904'),
  1,
  'consent evidence is retained'
);
select extensions.is(
  (select referred_student_email from public.referrals
   where id = '00000000-0000-4000-8000-000000000921'),
  'privacy-student@example.test',
  'erasing a participant does not erase another data subject from their referral'
);

set local role referral_privacy_requests_api;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000902', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000902","session_id":"00000000-0000-4000-8000-000000000912"}', true);
insert into privacy_test_actions
select 'referral',
  (public.referral_privacy_erase_referral(
    (select case_number from privacy_test_cases where subject_type = 'referral')
  )->>'actionId')::bigint;
select extensions.is(
  (select count(*)::integer from privacy_test_actions),
  2,
  'technical administrators can separately erase the referral target bound to its verified case'
);
reset role;

select extensions.ok(
  (select referred_student_name = 'Erased on privacy request'
      and referred_student_email = 'erased-00000000-0000-4000-8000-000000000921@invalid.invalid'
      and referred_student_phone is null
      and personal_data_erased_at is not null
   from public.referrals
   where id = '00000000-0000-4000-8000-000000000921'),
  'referral erasure anonymizes direct contact fields while retaining the referral row'
);
select extensions.is(
  (select count(*)::integer from public.referral_consents
   where referral_id = '00000000-0000-4000-8000-000000000921'),
  1,
  'referral consent evidence is retained after referral anonymization'
);
select extensions.is(
  (select count(*)::integer from public.referral_privacy_data_actions),
  2,
  'the append-only action ledger retains both attributable erasure actions'
);
select extensions.is(
  (select count(*)::integer from public.referral_privacy_request_history
   where event_type = 'personal_data_erased'
     and actor_user_id = '00000000-0000-4000-8000-000000000902'),
  2,
  'each erasure is attributed to the technical administrator'
);

set local role referral_privacy_requests_api;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000901', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000901","session_id":"00000000-0000-4000-8000-000000000911"}', true);
select extensions.lives_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 3, 'resolved', '00000000-0000-4000-8000-000000000902', 'fulfilled')$$,
    (select case_number from privacy_test_cases where subject_type = 'participant')
  ),
  'management resolves a fulfilled erasure only after its action is recorded'
);
select extensions.lives_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 4, 'archived', '00000000-0000-4000-8000-000000000902', 'fulfilled')$$,
    (select case_number from privacy_test_cases where subject_type = 'participant')
  ),
  'management archives the resolved request'
);
select extensions.is(
  (public.referral_privacy_request_history(
    (select case_number from privacy_test_cases where subject_type = 'participant')
  )->'request'->>'verifiedSubjectId'),
  null::text,
  'archival removes the temporary target identifier from the request register'
);
select extensions.throws_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 5, 'in_progress', '00000000-0000-4000-8000-000000000902', null)$$,
    (select case_number from privacy_test_cases where subject_type = 'participant')
  ),
  'P1201',
  'Archived privacy requests are immutable.',
  'archived requests cannot be reopened or rewritten'
);
select extensions.lives_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 3, 'resolved', '00000000-0000-4000-8000-000000000902', 'fulfilled')$$,
    (select case_number from privacy_test_cases where subject_type = 'referral')
  ),
  'the referral erasure request can be resolved independently'
);
select extensions.lives_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 4, 'archived', '00000000-0000-4000-8000-000000000902', 'fulfilled')$$,
    (select case_number from privacy_test_cases where subject_type = 'referral')
  ),
  'the referral erasure request can be archived independently'
);
select extensions.is(
  (public.referral_privacy_request_history(
    (select case_number from privacy_test_cases where subject_type = 'referral')
  )->'request'->>'verifiedSubjectId'),
  null::text,
  'archival also removes the referral target identifier'
);
reset role;

select extensions.is(
  (select count(*)::integer from public.referral_audit_events
   where entity_type in ('privacy_request', 'privacy_data_action')
     and event_type like 'privacy.%'),
  12,
  'privacy actions and decisions remain in the audit history'
);

set local role referral_privacy_requests_api;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000901', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000901","session_id":"00000000-0000-4000-8000-000000000911"}', true);
insert into privacy_test_cases
select 'closure', (public.referral_privacy_request_create('account_closure')->>'caseNumber')::bigint;
select public.referral_privacy_request_verify_identity(
  (select case_number from privacy_test_cases where subject_type = 'closure'),
  'participant',
  '00000000-0000-4000-8000-000000000905'
);
select public.referral_privacy_request_update(
  (select case_number from privacy_test_cases where subject_type = 'closure'),
  1, 'in_progress', '00000000-0000-4000-8000-000000000902', null
);
select extensions.throws_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 2, 'resolved', '00000000-0000-4000-8000-000000000902', 'fulfilled')$$,
    (select case_number from privacy_test_cases where subject_type = 'closure')
  ),
  'P1202',
  'Account closure cannot be fulfilled until access deactivation is implemented.',
  'a closure cannot be falsely marked fulfilled'
);
select extensions.is(
  (public.referral_privacy_request_history(
    (select case_number from privacy_test_cases where subject_type = 'closure')
  )->'request'->>'revision'),
  '2',
  'the rejected closure leaves the case revision unchanged'
);
select extensions.is(
  jsonb_array_length(public.referral_privacy_request_history(
    (select case_number from privacy_test_cases where subject_type = 'closure')
  )->'items'),
  3,
  'the rejected closure does not append a misleading decision'
);
select extensions.lives_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 2, 'resolved', '00000000-0000-4000-8000-000000000902', 'partially_fulfilled')$$,
    (select case_number from privacy_test_cases where subject_type = 'closure')
  ),
  'management can record a partial response without claiming account closure'
);
select extensions.lives_ok(
  format(
    $$select public.referral_privacy_request_update(%s, 3, 'archived', '00000000-0000-4000-8000-000000000902', 'partially_fulfilled')$$,
    (select case_number from privacy_test_cases where subject_type = 'closure')
  ),
  'management can archive the partial response'
);
reset role;

select * from extensions.finish();
rollback;
