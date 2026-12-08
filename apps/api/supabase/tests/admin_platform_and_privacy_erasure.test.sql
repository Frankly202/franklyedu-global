create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(23);

-- 1. Seed admin, regular student, and privacy technical_admin assignment
do $$
declare
  admin_id uuid := '61111111-1111-4111-8111-111111111111';
  student_id uuid := '62222222-2222-4222-8222-222222222222';
  admin_sess uuid := 'f1111111-1111-4111-8111-111111111111';
  student_sess uuid := 'f2222222-2222-4222-8222-222222222222';
  student_sess2 uuid := 'f3333333-3333-4333-8333-333333333333';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-p4@example.test', 'hash', now(), now(), now()),
    (student_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'student-p4@example.test', 'hash', now(), now(), now())
  on conflict (id) do nothing;

  insert into auth.sessions (id, user_id, created_at, updated_at, not_after, user_agent)
  values
    (admin_sess, admin_id, now() - interval '1 hour', now(), now() + interval '7 days', 'Admin Chrome'),
    (student_sess, student_id, now() - interval '1 hour', now(), now() + interval '7 days', 'Student Safari'),
    (student_sess2, student_id, now() - interval '30 minutes', now(), now() + interval '7 days', 'Student Mobile')
  on conflict (id) do nothing;

  insert into public.referral_participants (user_id, role)
  values (admin_id, 'admin')
  on conflict (user_id) do update set role = 'admin';

  insert into public.referral_privacy_admin_assignments (user_id, access_role)
  values
    (admin_id, 'management'),
    (admin_id, 'technical_admin')
  on conflict do nothing;

  insert into public.user_profiles (user_id, full_name, phone, nationality, preferred_locale)
  values (student_id, 'Student Phase Four', '+905559990001', 'Kenya', 'en')
  on conflict (user_id) do nothing;

  insert into public.platform_account_consents (user_id, consent_type, policy_version, locale)
  values (student_id, 'platform_privacy_notice', 'platform-account-v1.0', 'en');
end
$$;

-- 2. Non-admin student cannot call any admin platform RPC
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"62222222-2222-4222-8222-222222222222","session_id":"f2222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select extensions.throws_ok(
  $$select * from public.admin_list_platform_users()$$,
  '42501',
  'Administrator authorization is required.',
  'non-admin cannot list platform users'
);

select extensions.throws_ok(
  $$select * from public.admin_list_student_applications()$$,
  '42501',
  'Administrator authorization is required.',
  'non-admin cannot list student applications'
);

select extensions.throws_ok(
  $$select * from public.admin_list_auth_sessions()$$,
  '42501',
  'Administrator authorization is required.',
  'non-admin cannot list auth sessions'
);

-- Student submits an application so we can test admin review & privacy erasure
select extensions.ok(
  (
    select reference ~ '^FE-APP-'
    from public.submit_student_application(
      'idem-p4-student-0001',
      'hash-p4-student-0000000000000001',
      'northern-cyprus',
      'eastern-mediterranean-university',
      'computer-engineering',
      'Eastern Mediterranean University',
      'Computer Engineering',
      'bachelors',
      'January 2027',
      'Student Phase Four',
      '+905559990001',
      'Kenya',
      '{"passport":true}'::jsonb,
      'My personal application note',
      'en'
    )
  ),
  'student submits application for Phase 4 review and erasure test'
);

-- 3. Switch to verified Admin
select set_config('request.jwt.claims', '{"sub":"61111111-1111-4111-8111-111111111111","session_id":"f1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.ok(
  (select count(*) >= 2 from public.admin_list_platform_users('example.test', null, 25, 0)),
  'verified admin can search and list platform users'
);

select extensions.is(
  (public.admin_get_platform_user_detail('62222222-2222-4222-8222-222222222222'::uuid) ->> 'applicationCount')::integer,
  1,
  'admin user detail reports accurate applicationCount'
);

-- Admin cannot suspend self
select extensions.throws_ok(
  $$select public.admin_set_platform_user_status('61111111-1111-4111-8111-111111111111'::uuid, 'suspended', 'Self suspend attempt')$$,
  '42501',
  'Administrators cannot change their own account status.',
  'admin cannot suspend own account'
);

-- Admin revokes one specific student session
select extensions.is(
  (public.admin_revoke_auth_session('f3333333-3333-4333-8333-333333333333'::uuid, 'Suspicious mobile login') ->> 'revoked')::boolean,
  true,
  'admin can revoke a specific user session with reason'
);

-- Admin updates student application status (valid transition: submitted -> under_review)
select extensions.is(
  (
    select public.admin_update_student_application_status(
      sa.id,
      'under_review',
      'Your documents are now being reviewed.',
      'Internal advisor note: transcript looks strong.'
    ) ->> 'toStatus'
    from public.admin_list_student_applications(null, 'student-p4@example.test', 10, 0) sa
    limit 1
  ),
  'under_review',
  'admin can advance application status through valid transition'
);

-- Invalid jump (under_review -> enrolled) is rejected with P1402
select extensions.throws_ok(
  $$select public.admin_update_student_application_status(
    (select id from public.admin_list_student_applications(null, 'student-p4@example.test', 10, 0) limit 1),
    'enrolled',
    'Invalid jump',
    null
  )$$,
  'P1402',
  'Invalid application status transition.',
  'invalid application status transition is rejected with P1402'
);

-- Admin suspends student -> revokes remaining active sessions
select extensions.is(
  (public.admin_set_platform_user_status('62222222-2222-4222-8222-222222222222'::uuid, 'suspended', 'Temporary compliance hold') ->> 'revokedSessions')::integer,
  1,
  'suspending a user revokes their remaining active sessions'
);

-- Suspended student cannot opt into Referral Programme (bypass prevention)
reset role;
insert into auth.sessions (id, user_id, created_at, updated_at, not_after, user_agent)
values ('f4444444-4444-4444-8444-444444444444', '62222222-2222-4222-8222-222222222222', now(), now(), now() + interval '1 day', 'Retry Browser');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"62222222-2222-4222-8222-222222222222","session_id":"f4444444-4444-4444-8444-444444444444","role":"authenticated"}', true);

select extensions.throws_ok(
  $$select public.register_referral_participant('en', 'referral-v1.0', true)$$,
  '42501',
  'This account is suspended or closed.',
  'suspended user cannot bypass suspension via referral opt-in'
);

-- Admin reactivates student cleanly
select set_config('request.jwt.claims', '{"sub":"61111111-1111-4111-8111-111111111111","session_id":"f1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.is(
  (public.admin_set_platform_user_status('62222222-2222-4222-8222-222222222222'::uuid, 'active', 'Compliance review cleared') ->> 'accountStatus'),
  'active',
  'admin can reactivate a suspended (non-erased) user'
);

-- Admin platform activity view returns real audit events
select extensions.ok(
  (select count(*) >= 3 from public.admin_list_platform_activity(null, '61111111-1111-4111-8111-111111111111'::uuid, null, null, null, 25, 0)),
  'admin platform activity returns real immutable audit events'
);

-- 4. Privacy erasure of ordinary platform user (with user_profiles + student_applications + consents + sessions)
reset role;
do $$
declare
  v_case bigint;
begin
  insert into public.referral_privacy_requests (
    request_type,
    status,
    identity_verified_by,
    identity_verified_at,
    verified_subject_type,
    verified_subject_id,
    created_by,
    assigned_admin_id
  )
  values (
    'erasure',
    'in_progress',
    '61111111-1111-4111-8111-111111111111',
    now(),
    'participant',
    '62222222-2222-4222-8222-222222222222',
    '61111111-1111-4111-8111-111111111111',
    '61111111-1111-4111-8111-111111111111'
  )
  returning case_number into v_case;

  perform set_config('test.p4_erasure_case', v_case::text, true);
end
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"61111111-1111-4111-8111-111111111111","session_id":"f1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

-- Grant technical_admin role to execute erasure in test
reset role;
grant execute on function public.referral_privacy_erase_participant(bigint) to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"61111111-1111-4111-8111-111111111111","session_id":"f1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.ok(
  (public.referral_privacy_erase_participant(current_setting('test.p4_erasure_case')::bigint) -> 'changedFields') ? 'student_applications.applicant_name',
  'privacy erasure redacts platform user_profiles and student_applications atomically'
);

-- Re-running erasure on already-erased subject fails cleanly (idempotency guard P1201)
select extensions.throws_ok(
  $$select public.referral_privacy_erase_participant(current_setting('test.p4_erasure_case')::bigint)$$,
  'P1201',
  'Participant data changed or is unavailable.',
  're-running erasure on already-erased subject is rejected with P1201'
);

-- Erased account cannot be reactivated via admin_set_platform_user_status (P1401)
select extensions.throws_ok(
  $$select public.admin_set_platform_user_status('62222222-2222-4222-8222-222222222222'::uuid, 'active', 'Should fail after erasure')$$,
  'P1401',
  'Privacy-erased accounts cannot be reactivated or modified.',
  'privacy-erased account cannot be reactivated'
);

-- Verify redacted state in DB while preserving structural history and audit records
reset role;

select extensions.is(
  (select full_name from public.user_profiles where user_id = '62222222-2222-4222-8222-222222222222'),
  null,
  'user_profiles.full_name is redacted after privacy erasure'
);

select extensions.ok(
  (select privacy_erased_at is not null from public.user_profiles where user_id = '62222222-2222-4222-8222-222222222222'),
  'user_profiles.privacy_erased_at is recorded'
);

select extensions.is(
  (select applicant_name from public.student_applications where user_id = '62222222-2222-4222-8222-222222222222' limit 1),
  '[REDACTED]',
  'student_applications.applicant_name is redacted in place while preserving row and status'
);

select extensions.is(
  (select applicant_notes from public.student_applications where user_id = '62222222-2222-4222-8222-222222222222' limit 1),
  null,
  'student_applications.applicant_notes is cleared'
);

select extensions.is(
  (select count(*)::integer from auth.sessions where user_id = '62222222-2222-4222-8222-222222222222'),
  0,
  'all active auth.sessions are deleted during privacy erasure'
);

select extensions.is(
  (select count(*)::integer from public.platform_account_consents where user_id = '62222222-2222-4222-8222-222222222222' and withdrawn_at is null),
  0,
  'active platform_account_consents are marked withdrawn during privacy erasure'
);

select * from extensions.finish();

rollback;
