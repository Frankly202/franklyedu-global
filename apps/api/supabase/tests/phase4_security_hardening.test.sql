create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(23);

-- 1. Privilege surface: student_application_internal_notes has zero anon/authenticated table access
select extensions.ok(
  not has_table_privilege('anon', 'public.student_application_internal_notes', 'SELECT')
  and not has_table_privilege('authenticated', 'public.student_application_internal_notes', 'SELECT')
  and not has_table_privilege('authenticated', 'public.student_application_internal_notes', 'INSERT')
  and not has_table_privilege('authenticated', 'public.student_application_internal_notes', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.student_application_internal_notes', 'DELETE'),
  'student_application_internal_notes has zero direct table access for anon/authenticated'
);

-- 2. Seed two admins (for peer-admin session revocation), one ordinary student (no referral row), and one referral-enrolled participant
do $$
declare
  admin1 uuid := '71111111-1111-4111-8111-111111111111';
  admin2 uuid := '72222222-2222-4222-8222-222222222222';
  ordinary_student uuid := '73333333-3333-4333-8333-333333333333';
  referral_student uuid := '74444444-4444-4444-8444-444444444444';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  values
    (admin1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin1-hardening@example.test', 'hash', now(), now(), now()),
    (admin2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin2-hardening@example.test', 'hash', now(), now(), now()),
    (ordinary_student, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ordinary-student@example.test', 'hash', now(), now(), now()),
    (referral_student, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'referral-student@example.test', 'hash', now(), now(), now())
  on conflict (id) do nothing;

  insert into auth.sessions (id, user_id, created_at, updated_at, not_after, user_agent)
  values
    ('a1111111-1111-4111-8111-111111111111', admin1, now(), now(), now() + interval '7 days', 'Admin1 Chrome'),
    ('a2222222-2222-4222-8222-222222222222', admin2, now(), now(), now() + interval '7 days', 'Admin2 Safari'),
    ('a3333333-3333-4333-8333-333333333333', ordinary_student, now(), now(), now() + interval '7 days', 'Ordinary Student'),
    ('a4444444-4444-4444-8444-444444444444', referral_student, now(), now(), now() + interval '7 days', 'Referral Student')
  on conflict (id) do nothing;

  insert into public.referral_participants (user_id, role)
  values
    (admin1, 'admin'),
    (admin2, 'admin'),
    (referral_student, 'participant')
  on conflict (user_id) do nothing;

  insert into public.referral_privacy_admin_assignments (user_id, access_role)
  values
    (admin1, 'management'),
    (admin1, 'technical_admin')
  on conflict do nothing;

  insert into public.user_profiles (user_id, full_name, phone, nationality, preferred_locale)
  values
    (ordinary_student, 'Ordinary_100% Student', '+905550001001', 'Ghana', 'en'),
    (referral_student, 'Referral Student', '+905550001002', 'Kenya', 'en')
  on conflict (user_id) do nothing;

  perform set_config('request.jwt.claims', '{"sub":"74444444-4444-4444-8444-444444444444","session_id":"a4444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
  insert into public.referrals (referrer_id, attributed_referral_code, referred_student_name, referred_student_email)
  select rp.user_id, rp.referral_code, 'Friend One', 'friend1@example.test'
  from public.referral_participants rp
  where rp.user_id = referral_student;
end
$$;

-- 3. Ordinary student submits an application
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"73333333-3333-4333-8333-333333333333","session_id":"a3333333-3333-4333-8333-333333333333","role":"authenticated"}', true);

select extensions.ok(
  (
    select reference ~ '^FE-APP-'
    from public.submit_student_application(
      'idem-hardening-0001', 'hash-hardening-0000000000000001',
      'northern-cyprus', 'eastern-mediterranean-university', null,
      'Eastern Mediterranean University', 'Architecture', 'bachelors', 'January 2027',
      'Ordinary_100% Student', '+905550001001', 'Ghana', '{"passport":true}'::jsonb,
      'Student note', 'en'
    )
  ),
  'ordinary student submits application'
);

-- Student cannot call admin_add_student_application_internal_note
select extensions.throws_ok(
  $$select public.admin_add_student_application_internal_note(gen_random_uuid(), 'Should fail')$$,
  '42501',
  'Administrator authorization is required.',
  'student cannot add internal advisor note'
);

-- 4. Admin1 adds applicant-visible update AND separate internal-only note
select set_config('request.jwt.claims', '{"sub":"71111111-1111-4111-8111-111111111111","session_id":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.is(
  (
    select public.admin_update_student_application_status(
      sa.id,
      'under_review',
      'Admin applicant-visible timeline note mentioning Ordinary_100%.',
      'Applicant-visible advisor summary.'
    ) ->> 'toStatus'
    from public.admin_list_student_applications(null, 'ordinary-student@example.test', 10, 0) sa
    limit 1
  ),
  'under_review',
  'admin advances application with applicant-visible notes'
);

select extensions.is(
  (
    select public.admin_add_student_application_internal_note(
      sa.id,
      'Strictly internal-only review commentary.'
    ) ->> 'note'
    from public.admin_list_student_applications(null, 'ordinary-student@example.test', 10, 0) sa
    limit 1
  ),
  'Strictly internal-only review commentary.',
  'admin adds separate internal-only advisor note'
);

select extensions.is(
  (
    select jsonb_array_length(public.admin_get_student_application_detail(sa.id) -> 'internalNotes')
    from public.admin_list_student_applications(null, 'ordinary-student@example.test', 10, 0) sa
    limit 1
  ),
  1,
  'admin application detail returns internalNotes'
);

-- 5. Low #4: Escaped LIKE wildcards — searching literal "100%" matches only Ordinary_100%, not everyone
select extensions.is(
  (select count(*)::integer from public.admin_list_platform_users('100%', null, 25, 0)),
  1,
  'LIKE wildcard % is escaped in admin_list_platform_users'
);

select extensions.is(
  (select count(*)::integer from public.admin_list_platform_users('_', null, 25, 0)),
  1,
  'LIKE wildcard _ is escaped in admin_list_platform_users'
);

-- 6. Item #5: Peer-admin session revocation works and records actor + target in audit log
select extensions.is(
  (public.admin_revoke_auth_session('a2222222-2222-4222-8222-222222222222'::uuid, 'Incident response revocation') ->> 'targetUserId'),
  '72222222-2222-4222-8222-222222222222',
  'authorized admin can revoke peer-admin session for incident response'
);

-- 7. Medium #3: Suspension blocks legacy referral access even with a fresh session; reactivation restores it
-- First verify active referral_student can read own referral_participants and referrals
select set_config('request.jwt.claims', '{"sub":"74444444-4444-4444-8444-444444444444","session_id":"a4444444-4444-4444-8444-444444444444","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.referral_participants where user_id = '74444444-4444-4444-8444-444444444444'),
  1,
  'active participant can read own referral_participants row'
);

select extensions.is(
  (select count(*)::integer from public.referrals where referrer_id = '74444444-4444-4444-8444-444444444444'),
  1,
  'active participant can read own referrals row'
);

-- Admin suspends referral_student
select set_config('request.jwt.claims', '{"sub":"71111111-1111-4111-8111-111111111111","session_id":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select extensions.is(
  (public.admin_set_platform_user_status('74444444-4444-4444-8444-444444444444'::uuid, 'suspended', 'Suspension enforcement test') ->> 'accountStatus'),
  'suspended',
  'admin suspends referral participant'
);

-- Suspended user obtains a FRESH session
reset role;
insert into auth.sessions (id, user_id, created_at, updated_at, not_after, user_agent)
values ('a5555555-5555-4555-8555-555555555555', '74444444-4444-4444-8444-444444444444', now(), now(), now() + interval '1 day', 'Fresh Login Browser');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"74444444-4444-4444-8444-444444444444","session_id":"a5555555-5555-4555-8555-555555555555","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.referral_participants where user_id = '74444444-4444-4444-8444-444444444444'),
  0,
  'suspended participant with fresh session cannot read referral_participants'
);

select extensions.is(
  (select count(*)::integer from public.referrals where referrer_id = '74444444-4444-4444-8444-444444444444'),
  0,
  'suspended participant with fresh session cannot read referrals'
);

select extensions.throws_ok(
  $$select public.bootstrap_referral_participant()$$,
  '42501',
  'This account is suspended or closed.',
  'suspended participant with fresh session is blocked from bootstrap_referral_participant'
);

-- Admin reactivates referral_student -> access is restored
select set_config('request.jwt.claims', '{"sub":"71111111-1111-4111-8111-111111111111","session_id":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select extensions.is(
  (public.admin_set_platform_user_status('74444444-4444-4444-8444-444444444444'::uuid, 'active', 'Suspension cleared') ->> 'accountStatus'),
  'active',
  'admin reactivates referral participant'
);

select set_config('request.jwt.claims', '{"sub":"74444444-4444-4444-8444-444444444444","session_id":"a5555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.referrals where referrer_id = '74444444-4444-4444-8444-444444444444'),
  1,
  'reactivated participant regains access to own referrals'
);

-- 8. High #1 & #2: End-to-end privacy identity verification + erasure for ORDINARY student (no referral_participants row)
reset role;
grant execute on function public.referral_privacy_request_create(text) to authenticated;
grant execute on function public.referral_privacy_request_verify_identity(bigint, text, uuid) to authenticated;
grant execute on function public.referral_privacy_erase_participant(bigint) to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"71111111-1111-4111-8111-111111111111","session_id":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

do $$
declare
  v_created jsonb;
  v_case bigint;
begin
  v_created := public.referral_privacy_request_create('erasure');
  v_case := (v_created ->> 'caseNumber')::bigint;
  perform public.referral_privacy_request_verify_identity(v_case, 'participant', '73333333-3333-4333-8333-333333333333'::uuid);
  perform set_config('test.ordinary_case', v_case::text, true);
end
$$;

reset role;
update public.referral_privacy_requests
set status = 'in_progress', assigned_admin_id = '71111111-1111-4111-8111-111111111111'
where case_number = current_setting('test.ordinary_case')::bigint;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"71111111-1111-4111-8111-111111111111","session_id":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.ok(
  (public.referral_privacy_erase_participant(current_setting('test.ordinary_case')::bigint) -> 'changedFields') ? 'student_application_internal_notes',
  'ordinary student verified via referral_privacy_request_verify_identity and erased atomically including internal notes'
);

reset role;

select extensions.is(
  (select advisor_note from public.student_applications where user_id = '73333333-3333-4333-8333-333333333333' limit 1),
  null,
  'student_applications.advisor_note is redacted during privacy erasure'
);

select extensions.is(
  (select count(*)::integer from public.student_application_status_history h join public.student_applications sa on sa.id = h.application_id where sa.user_id = '73333333-3333-4333-8333-333333333333' and h.visible_note is not null),
  0,
  'all status history visible_note entries (student and admin) are redacted during privacy erasure'
);

select extensions.is(
  (select count(*)::integer from public.student_application_status_history h join public.student_applications sa on sa.id = h.application_id where sa.user_id = '73333333-3333-4333-8333-333333333333'),
  2,
  'structural status history transitions remain intact after privacy erasure'
);

select extensions.is(
  (select count(*)::integer from public.student_application_internal_notes n join public.student_applications sa on sa.id = n.application_id where sa.user_id = '73333333-3333-4333-8333-333333333333'),
  0,
  'student_application_internal_notes are deleted during privacy erasure'
);

-- Verify referral-enrolled participant ALSO still passes referral_privacy_request_verify_identity
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"71111111-1111-4111-8111-111111111111","session_id":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.lives_ok(
  $$
  do $inner$
  declare
    v_case bigint;
  begin
    v_case := (public.referral_privacy_request_create('erasure') ->> 'caseNumber')::bigint;
    perform public.referral_privacy_request_verify_identity(v_case, 'participant', '74444444-4444-4444-8444-444444444444'::uuid);
  end
  $inner$;
  $$,
  'referral-enrolled participant still passes referral_privacy_request_verify_identity'
);

select * from extensions.finish();

rollback;
