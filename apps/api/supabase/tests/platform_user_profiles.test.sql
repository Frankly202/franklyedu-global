create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(22);

-- 1. Schema & privilege surface checks
select extensions.has_table('public', 'user_profiles', 'user_profiles table exists');
select extensions.has_table('public', 'platform_account_policies', 'platform_account_policies table exists');
select extensions.has_table('public', 'platform_account_consents', 'platform_account_consents table exists');

select extensions.ok(
  has_function_privilege('anon', 'public.get_active_platform_account_policy(text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.get_active_platform_account_policy(text)', 'EXECUTE')
  and not has_table_privilege('anon', 'public.platform_account_policies', 'SELECT')
  and not has_table_privilege('authenticated', 'public.platform_account_policies', 'SELECT'),
  'policy table is readable only through the narrow RPC'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.user_profiles', 'SELECT')
  and not has_table_privilege('authenticated', 'public.user_profiles', 'INSERT')
  and not has_table_privilege('authenticated', 'public.user_profiles', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.user_profiles', 'DELETE')
  and has_table_privilege('authenticated', 'public.user_profiles', 'SELECT'),
  'authenticated users have SELECT-only table privilege on user_profiles (mutations via RPC)'
);

select extensions.is(
  (select count(*)::integer from public.platform_account_policies where policy_version = 'platform-account-v1.0' and approval_status = 'approved' and is_active),
  4,
  'all four localized platform account policies (en/tr/fr/sw) are approved and active'
);

select extensions.is(
  (
    select count(*)::integer
    from unnest(array['en', 'tr', 'fr', 'sw']) as loc(locale)
    where exists (
      select 1
      from public.get_active_platform_account_policy(loc.locale) p
      where p.policy_version = 'platform-account-v1.0'
    )
  ),
  4,
  'narrow policy RPC returns the approved active policy for all four locales'
);

-- Insert a draft policy inside this rolled-back test transaction to prove drafts cannot be activated
insert into public.platform_account_policies (
  policy_version,
  locale,
  notice_text,
  consent_text,
  approval_status,
  is_active
)
values (
  'draft-platform-account-v2.0',
  'en',
  'Draft v2 platform account privacy notice awaiting approval before activation.',
  'I consent to the draft v2 platform account policy.',
  'draft',
  false
);

select extensions.throws_ok(
  $$update public.platform_account_policies set is_active = true where policy_version = 'draft-platform-account-v2.0' and locale = 'en'$$,
  '23514',
  null,
  'database check constraint blocks activating an unapproved draft privacy notice'
);

select extensions.is(
  (select count(*)::integer from public.get_active_platform_account_policy('en') where policy_version = 'draft-platform-account-v2.0'),
  0,
  'unapproved draft policies are never returned by the narrow policy RPC'
);

-- 2. Seed two test auth users & active auth sessions
do $$
declare
  user_a uuid := '11111111-1111-4111-8111-111111111111';
  user_b uuid := '22222222-2222-4222-8222-222222222222';
  sess_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  sess_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  values
    (user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'student-a@example.test', 'hash', now(), now(), now()),
    (user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'student-b@example.test', 'hash', now(), now(), now())
  on conflict (id) do nothing;

  insert into auth.sessions (id, user_id, created_at, updated_at)
  values
    (sess_a, user_a, now(), now()),
    (sess_b, user_b, now(), now())
  on conflict (id) do nothing;
end
$$;

-- 3. Act as Student A: register platform account (must NOT enrol in referral_participants)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select extensions.is(
  public.register_platform_account('en', 'platform-account-v1.0', true, 'Student Alpha'),
  true,
  'authenticated user with active session can register platform account'
);

select extensions.is(
  public.register_platform_account('en', 'platform-account-v1.0', true, 'Student Alpha'),
  true,
  'repeated register_platform_account call with same active policy succeeds idempotently'
);

reset role;

select extensions.is(
  (select count(*)::integer from public.referral_participants where user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'ordinary platform account registration does NOT enrol user in referral_participants'
);

select extensions.is(
  (select count(*)::integer from public.platform_account_consents where user_id = '11111111-1111-4111-8111-111111111111' and policy_version = 'platform-account-v1.0'),
  1,
  'repeated platform account registration does NOT create duplicate consent rows'
);

select extensions.is(
  (select count(*)::integer from public.platform_account_consents where user_id = '11111111-1111-4111-8111-111111111111'),
  1,
  'exact total platform_account_consents rows for user remains 1'
);

select extensions.is(
  (select count(*)::integer from public.referral_audit_events where entity_id = '11111111-1111-4111-8111-111111111111' and event_type = 'platform.account_registered'),
  1,
  'platform account registration writes an audit event'
);

-- 4. Student A updates own profile via RPC
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select extensions.is(
  (select full_name from public.upsert_my_user_profile('Student Alpha Updated', '+905551112233', 'Nigeria', 'en')),
  'Student Alpha Updated',
  'authenticated user can update own profile via upsert_my_user_profile'
);

select extensions.is(
  (select count(*)::integer from public.user_profiles),
  1,
  'Student A can read own active user_profiles row via RLS'
);

-- 5. Cross-user isolation: Student B cannot see Student A's profile or consents
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","session_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.user_profiles where user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Student B cannot read Student A user_profiles row'
);

select extensions.is(
  (select count(*)::integer from public.platform_account_consents where user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Student B cannot read Student A consent rows'
);

-- 6. Revoked session fails closed
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","session_id":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.user_profiles),
  0,
  'revoked/missing session cannot read user_profiles'
);

-- 7. Suspended account fails closed for both SELECT and profile update
reset role;
update public.user_profiles set account_status = 'suspended' where user_id = '11111111-1111-4111-8111-111111111111';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.user_profiles),
  0,
  'suspended account cannot read own user_profiles row via RLS'
);

select extensions.throws_ok(
  $$select * from public.upsert_my_user_profile('Should Fail', null, null, 'en')$$,
  '42501',
  'This account is suspended or closed.',
  'suspended account cannot update own profile via RPC'
);

select * from extensions.finish();

rollback;
