create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(37);

grant referral_admin_read to postgres with set true;
grant usage on schema extensions to referral_admin_read;

insert into auth.users (id, aud, role, email, encrypted_password)
values
  ('00000000-0000-4000-8000-000000000901', 'authenticated', 'authenticated', 'read-p1@example.test', ''),
  ('00000000-0000-4000-8000-000000000902', 'authenticated', 'authenticated', 'read-p2@example.test', ''),
  ('00000000-0000-4000-8000-000000000903', 'authenticated', 'authenticated', 'read-admin@example.test', ''),
  ('00000000-0000-4000-8000-000000000904', 'authenticated', 'authenticated', 'read-admin2@example.test', '');

insert into auth.sessions (id, user_id)
values
  ('00000000-0000-4000-8000-000000000911', '00000000-0000-4000-8000-000000000901'),
  ('00000000-0000-4000-8000-000000000913', '00000000-0000-4000-8000-000000000903');

insert into public.referral_participants (user_id, role)
values
  ('00000000-0000-4000-8000-000000000901', 'participant'),
  ('00000000-0000-4000-8000-000000000902', 'participant'),
  ('00000000-0000-4000-8000-000000000903', 'admin'),
  ('00000000-0000-4000-8000-000000000904', 'admin');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000901', true);
insert into public.referrals (id, referrer_id, attributed_referral_code, referred_student_name, referred_student_email)
select '00000000-0000-4000-8000-000000000921', user_id, referral_code, 'Student One', 'one@example.test'
from public.referral_participants where user_id = '00000000-0000-4000-8000-000000000901';
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000902', true);
insert into public.referrals (id, referrer_id, attributed_referral_code, referred_student_name, referred_student_email)
select '00000000-0000-4000-8000-000000000922', user_id, referral_code, 'Student Two', 'two@example.test'
from public.referral_participants where user_id = '00000000-0000-4000-8000-000000000902';
insert into public.referral_reward_qualifications (referral_id)
values ('00000000-0000-4000-8000-000000000921'), ('00000000-0000-4000-8000-000000000922');
insert into public.referral_duplicate_review_flags (referral_id, candidate_referral_id, flag_source)
values ('00000000-0000-4000-8000-000000000921', '00000000-0000-4000-8000-000000000922', 'automated_check');
insert into public.referral_qa_exclusions (entity_type, entity_id, reason)
values ('referral', '00000000-0000-4000-8000-000000000921', 'qa_rls_test');

select extensions.ok(
  (select not rolcanlogin and not rolsuper and not rolcreaterole and not rolcreatedb
    and not rolreplication and not rolbypassrls and not rolinherit
   from pg_roles where rolname = 'referral_admin_read'),
  'the read role is non-login, unprivileged and subject to RLS'
);
select extensions.ok(
  not pg_has_role('authenticated', 'referral_admin_read', 'MEMBER')
    and not pg_has_role('anon', 'referral_admin_read', 'MEMBER')
    and not pg_has_role('authenticator', 'referral_admin_read', 'MEMBER')
    and not pg_has_role('service_role', 'referral_admin_read', 'MEMBER'),
  'API roles cannot assume the read role'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.referral_admin_read_allowed()', 'EXECUTE')
    and not has_function_privilege('anon', 'public.referral_admin_read_allowed()', 'EXECUTE'),
  'the authorization predicate is not exposed to browser roles'
);
select extensions.ok(
  (select p.prosecdef and p.proowner = 'postgres'::regrole
    and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.referral_admin_read_allowed()'::regprocedure),
  'the authorization predicate has a trusted owner and empty search path'
);
select extensions.ok(
  not has_table_privilege('referral_admin_read', 'public.referrals', 'SELECT')
    and not has_table_privilege('referral_admin_read', 'public.referral_duplicate_review_flags', 'SELECT')
    and not has_table_privilege('referral_admin_read', 'public.referral_reward_qualifications', 'SELECT')
    and not has_table_privilege('referral_admin_read', 'public.referral_audit_events', 'SELECT'),
  'the read role has column grants rather than unrestricted table SELECT'
);
select extensions.ok(
  not has_any_column_privilege('referral_admin_read', 'public.referral_participants', 'SELECT')
    and not has_any_column_privilege('referral_admin_read', 'public.referral_reward_payments', 'SELECT')
    and not has_any_column_privilege('referral_admin_read', 'public.participant_consents', 'SELECT'),
  'the read role has no participant, payment or consent table access'
);
select extensions.ok(
  not has_column_privilege('referral_admin_read', 'public.referrals', 'referred_student_email', 'SELECT')
    and not has_column_privilege('referral_admin_read', 'public.referrals', 'referred_student_name', 'SELECT')
    and not has_column_privilege('referral_admin_read', 'public.referral_audit_events', 'changes', 'SELECT'),
  'student contact information and raw audit changes are excluded'
);
select extensions.ok(
  not exists (
    select 1
    from (values
      ('public.referrals'),
      ('public.referral_duplicate_review_flags'),
      ('public.referral_reward_qualifications'),
      ('public.referral_audit_events')
    ) as queue(table_name)
    where has_any_column_privilege('referral_admin_read', queue.table_name, 'INSERT,UPDATE')
      or has_table_privilege('referral_admin_read', queue.table_name, 'INSERT,UPDATE,DELETE,TRUNCATE')
  ),
  'the read role has no write privileges'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000901', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000901","session_id":"00000000-0000-4000-8000-000000000911","app_metadata":{"role":"admin"}}', true);
select extensions.is((select count(*)::integer from public.referrals), 1, 'participant still sees only their referral');
select extensions.is((select count(*)::integer from public.referral_reward_qualifications), 1, 'participant still sees only their reward');
select extensions.is(
  (select count(*)::integer from public.referrals where id = '00000000-0000-4000-8000-000000000922'),
  0, 'participant cannot read another owner referral even with an admin claim'
);
select extensions.throws_ok(
  $$update public.referral_participants set role = 'admin' where user_id = '00000000-0000-4000-8000-000000000901'$$,
  '42501', null, 'participant cannot promote their own role'
);
select extensions.throws_ok(
  $$select id from public.referral_duplicate_review_flags$$,
  '42501', null, 'participant cannot read the duplicate queue directly'
);
select extensions.throws_ok(
  $$select id from public.referral_audit_events$$,
  '42501', null, 'participant cannot read the audit queue directly'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000903', true);
select extensions.is(
  (select count(*)::integer from public.referrals),
  0, 'an admin using the authenticated role remains subject to owner RLS'
);
reset role;

set local role referral_admin_read;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000901', true);
select extensions.is((select count(id)::integer from public.referrals), 0, 'participant identity is denied programme-wide referrals');
select extensions.is((select count(id)::integer from public.referral_duplicate_review_flags), 0, 'participant identity is denied duplicate records');
select extensions.is((select count(id)::integer from public.referral_reward_qualifications), 0, 'participant identity is denied programme-wide rewards');
select extensions.is((select count(id)::integer from public.referral_audit_events), 0, 'participant identity is denied audit records');
select extensions.is((select count(*)::integer from public.referral_qa_exclusions), 0, 'participant identity is denied QA exclusions');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000903', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000903","session_id":"00000000-0000-4000-8000-000000000913"}', true);
select extensions.is((select count(id)::integer from public.referrals), 2, 'active admin can read both owners');
select extensions.is((select count(*)::integer from public.referral_qa_exclusions where reason = 'qa_rls_test'), 1, 'active admin can read QA exclusions');
select extensions.is(
  (select count(r.id)::integer from public.referrals r
   where r.id in ('00000000-0000-4000-8000-000000000921', '00000000-0000-4000-8000-000000000922')
     and not exists (
       select 1 from public.referral_qa_exclusions qa
       where qa.entity_type = 'referral' and qa.entity_id = r.id::text
     )),
  1, 'active admin operational referral query excludes QA referrals'
);
select extensions.is((select count(id)::integer from public.referral_duplicate_review_flags), 1, 'active admin can read duplicate flags');
select extensions.is((select count(id)::integer from public.referral_reward_qualifications), 2, 'active admin can read programme-wide qualifications');
select extensions.ok((select count(id) > 0 from public.referral_audit_events), 'active admin can read audit event metadata');
select extensions.is(
  (select count(*)::integer from public.referral_duplicate_review_flags f
   join public.referrals a on a.id = f.referral_id
   join public.referrals b on b.id = f.candidate_referral_id
   where a.reference <> b.reference),
  1, 'the restricted columns support duplicate reference joins'
);
select extensions.throws_ok(
  $$select referred_student_email from public.referrals$$,
  '42501', null, 'read role cannot select student email'
);
select extensions.throws_ok(
  $$update public.referrals set admission_status = 'enrolled'$$,
  '42501', null, 'read role cannot update referrals'
);
select extensions.throws_ok(
  $$delete from public.referral_duplicate_review_flags$$,
  '42501', null, 'read role cannot delete duplicate flags'
);
reset role;

set local role anon;
select extensions.throws_ok(
  $$select id from public.referrals$$,
  '42501', null, 'anonymous users cannot read referrals'
);
select extensions.throws_ok(
  $$select entity_id from public.referral_qa_exclusions$$,
  '42501', null, 'anonymous users cannot read QA exclusions'
);
reset role;
set local role referral_admin_read;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{}', true);
select extensions.is((select count(id)::integer from public.referrals), 0, 'missing identity and session fail closed');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000903', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000903","session_id":"invalid"}', true);
select extensions.is((select count(id)::integer from public.referrals), 0, 'malformed session claim fails closed');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000903","session_id":"00000000-0000-4000-8000-000000000911"}', true);
select extensions.is((select count(id)::integer from public.referrals), 0, 'another user session cannot authorize an admin');
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000904', true);
update public.referral_participants set role = 'participant'
where user_id = '00000000-0000-4000-8000-000000000903';
set local role referral_admin_read;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000903', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000903","session_id":"00000000-0000-4000-8000-000000000913"}', true);
select extensions.is((select count(id)::integer from public.referrals), 0, 'role revocation takes effect on the next read');
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000904', true);
update public.referral_participants set role = 'admin'
where user_id = '00000000-0000-4000-8000-000000000903';
delete from auth.sessions where id = '00000000-0000-4000-8000-000000000913';
set local role referral_admin_read;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000903', true);
select extensions.is((select count(id)::integer from public.referrals), 0, 'session revocation takes effect on the next read');
reset role;

select * from extensions.finish();
rollback;
