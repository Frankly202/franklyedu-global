create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(31);

-- 1. Schema and privilege surface checks
select extensions.has_table('public', 'student_applications', 'student_applications table exists');
select extensions.has_table('public', 'student_application_status_history', 'student_application_status_history table exists');
select extensions.has_table('public', 'student_application_idempotency', 'student_application_idempotency table exists');
select extensions.has_table('public', 'student_application_rate_limits', 'student_application_rate_limits table exists');

select extensions.ok(
  not has_table_privilege('anon', 'public.student_applications', 'SELECT')
  and has_table_privilege('authenticated', 'public.student_applications', 'SELECT')
  and not has_table_privilege('authenticated', 'public.student_applications', 'INSERT')
  and not has_table_privilege('authenticated', 'public.student_applications', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.student_applications', 'DELETE')
  and not has_table_privilege('authenticated', 'public.student_application_idempotency', 'SELECT')
  and not has_table_privilege('authenticated', 'public.student_application_rate_limits', 'SELECT'),
  'authenticated users have SELECT-only access to applications and zero direct access to idempotency/rate-limit tables'
);

-- 2. Controlled status transition matrix checks (BD-1)
select extensions.is(
  public.is_valid_student_application_transition('submitted', 'under_review'),
  true,
  'submitted -> under_review is allowed'
);
select extensions.is(
  public.is_valid_student_application_transition('submitted', 'enrolled'),
  false,
  'submitted -> enrolled direct jump is rejected'
);
select extensions.is(
  public.is_valid_student_application_transition('offer_received', 'enrolled'),
  true,
  'offer_received -> enrolled is allowed'
);
select extensions.is(
  public.is_valid_student_application_transition('enrolled', 'withdrawn'),
  false,
  'terminal state enrolled cannot transition'
);
select extensions.is(
  public.is_valid_student_application_transition('not_eligible', 'under_review'),
  false,
  'terminal state not_eligible cannot transition'
);
select extensions.is(
  public.is_valid_student_application_transition('withdrawn', 'submitted'),
  false,
  'terminal state withdrawn cannot transition'
);

-- 3. Seed three test users: verified Student A, verified Student B, unverified Student C
do $$
declare
  user_a uuid := '31111111-1111-4111-8111-111111111111';
  user_b uuid := '32222222-2222-4222-8222-222222222222';
  user_c uuid := '33333333-3333-4333-8333-333333333333';
  sess_a uuid := 'daaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  sess_b uuid := 'dbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  sess_c uuid := 'dccccccc-cccc-4ccc-8ccc-cccccccccccc';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  values
    (user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'applicant-a@example.test', 'hash', now(), now(), now()),
    (user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'applicant-b@example.test', 'hash', now(), now(), now()),
    (user_c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'applicant-c@example.test', 'hash', null, now(), now())
  on conflict (id) do nothing;

  insert into auth.sessions (id, user_id, created_at, updated_at)
  values
    (sess_a, user_a, now(), now()),
    (sess_b, user_b, now(), now()),
    (sess_c, user_c, now(), now())
  on conflict (id) do nothing;
end
$$;

-- 4. Unverified user cannot submit
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","session_id":"dccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}', true);

select extensions.throws_ok(
  $$select * from public.submit_student_application(
    'idem-unverified-0001',
    'hash-unverified-0000000000000001',
    'turkey',
    'istanbul-medipol-university',
    'computer-engineering',
    'Istanbul Medipol University',
    'Computer Engineering',
    'bachelors',
    'Fall 2026',
    'Unverified Student',
    '+905550001122',
    'Nigeria',
    '{"passport":true}'::jsonb,
    null,
    'en'
  )$$,
  'P1304',
  'Verify your email address before submitting an application.',
  'unverified email account is blocked from submitting an application'
);

-- 5. Verified Student A submits first application
select set_config('request.jwt.claims', '{"sub":"31111111-1111-4111-8111-111111111111","session_id":"daaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select extensions.ok(
  (
    select reference ~ '^FE-APP-[0-9]{8}-[A-Z0-9]{6}$' and status = 'submitted' and not idempotent_replay
    from public.submit_student_application(
      'idem-student-a-0001',
      'hash-student-a-0000000000000001',
      'turkey',
      'istanbul-medipol-university',
      'computer-engineering',
      'Istanbul Medipol University',
      'Computer Engineering',
      'bachelors',
      'Fall 2026',
      'Applicant Alpha',
      '+905551110001',
      'Nigeria',
      '{"passport":true,"transcript":true}'::jsonb,
      'Looking forward to Fall 2026.',
      'en'
    )
  ),
  'verified student can submit application and receives FE-APP reference'
);

-- 6. Idempotent replay with same key + same hash returns existing application without creating a duplicate
select extensions.is(
  (
    select idempotent_replay
    from public.submit_student_application(
      'idem-student-a-0001',
      'hash-student-a-0000000000000001',
      'turkey',
      'istanbul-medipol-university',
      'computer-engineering',
      'Istanbul Medipol University',
      'Computer Engineering',
      'bachelors',
      'Fall 2026',
      'Applicant Alpha',
      '+905551110001',
      'Nigeria',
      '{"passport":true,"transcript":true}'::jsonb,
      'Looking forward to Fall 2026.',
      'en'
    )
  ),
  true,
  'same Idempotency-Key + same hash replays existing submission'
);

-- 7. Same Idempotency-Key + different payload hash fails with P1303
select extensions.throws_ok(
  $$select * from public.submit_student_application(
    'idem-student-a-0001',
    'hash-student-a-different-0000001',
    'turkey',
    'bahcesehir-university',
    'medicine',
    'Bahcesehir University',
    'Medicine',
    'bachelors',
    'Fall 2026',
    'Applicant Alpha',
    '+905551110001',
    'Nigeria',
    '{}'::jsonb,
    null,
    'en'
  )$$,
  'P1303',
  null,
  'reusing Idempotency-Key with different payload hash raises P1303'
);

-- 8. Active duplicate with new Idempotency-Key fails with P1301 (BD-2)
select extensions.throws_ok(
  $$select * from public.submit_student_application(
    'idem-student-a-dup-0001',
    'hash-student-a-dup-000000000001',
    'turkey',
    'istanbul-medipol-university',
    'computer-engineering',
    'Istanbul Medipol University',
    'Computer Engineering',
    'bachelors',
    'Fall 2026',
    'Applicant Alpha',
    '+905551110001',
    'Nigeria',
    '{}'::jsonb,
    null,
    'en'
  )$$,
  'P1301',
  null,
  'identical active duplicate (same uni/course/intake) is rejected with P1301'
);

-- 9. Multiple applications for different university/course/intake are allowed (up to 5 per 24h)
select extensions.is(
  (
    select not idempotent_replay
    from public.submit_student_application(
      'idem-student-a-0002', 'hash-student-a-0000000000000002',
      'turkey', 'istanbul-medipol-university', 'computer-engineering',
      'Istanbul Medipol University', 'Computer Engineering',
      'bachelors', 'Spring 2027',
      'Applicant Alpha', '+905551110001', 'Nigeria', '{}'::jsonb, null, 'en'
    )
  ),
  true,
  'same university/course for a different intake is allowed (2/5)'
);

select extensions.is(
  (
    select not idempotent_replay
    from public.submit_student_application(
      'idem-student-a-0003', 'hash-student-a-0000000000000003',
      'turkey', 'bahcesehir-university', 'medicine',
      'Bahcesehir University', 'Medicine',
      'bachelors', 'Fall 2026',
      'Applicant Alpha', '+905551110001', 'Nigeria', '{}'::jsonb, null, 'en'
    )
  ),
  true,
  'different university/course is allowed (3/5)'
);

select extensions.is(
  (
    select not idempotent_replay
    from public.submit_student_application(
      'idem-student-a-0004', 'hash-student-a-0000000000000004',
      'germany', 'iu-international', 'data-science',
      'IU International', 'Data Science',
      'masters', 'Fall 2026',
      'Applicant Alpha', '+905551110001', 'Nigeria', '{}'::jsonb, null, 'en'
    )
  ),
  true,
  'different destination/course is allowed (4/5)'
);

select extensions.is(
  (
    select not idempotent_replay
    from public.submit_student_application(
      'idem-student-a-0005', 'hash-student-a-0000000000000005',
      'north-cyprus', 'eastern-mediterranean-university', 'architecture',
      'Eastern Mediterranean University', 'Architecture',
      'bachelors', 'Fall 2026',
      'Applicant Alpha', '+905551110001', 'Nigeria', '{}'::jsonb, null, 'en'
    )
  ),
  true,
  '5th distinct application within 24 hours succeeds (5/5)'
);

-- 10. 6th application within 24 hours is rejected with P1302 (BD-2)
select extensions.throws_ok(
  $$select * from public.submit_student_application(
    'idem-student-a-0006', 'hash-student-a-0000000000000006',
    'poland', 'warsaw-university', 'economics',
    'Warsaw University', 'Economics',
    'bachelors', 'Fall 2026',
    'Applicant Alpha', '+905551110001', 'Nigeria', '{}'::jsonb, null, 'en'
  )$$,
  'P1302',
  null,
  '6th submission within 24 hours is rejected by rolling rate limit (P1302)'
);

-- 11. Verify Student A can read own 5 applications and 5 initial status history rows via RLS
select extensions.is(
  (select count(*)::integer from public.student_applications),
  5,
  'Student A reads all 5 own applications via RLS'
);

select extensions.is(
  (select count(*)::integer from public.student_application_status_history),
  5,
  'Student A reads all 5 own initial status history rows via RLS'
);

-- 12. Verify lazy profile enrichment & audit events
reset role;
select extensions.is(
  (select full_name from public.user_profiles where user_id = '31111111-1111-4111-8111-111111111111'),
  'Applicant Alpha',
  'application submission lazily creates/enriches user_profiles without enrolling in referral_participants'
);

select extensions.is(
  (select count(*)::integer from public.referral_participants where user_id = '31111111-1111-4111-8111-111111111111'),
  0,
  'application submission does NOT enrol student in referral_participants'
);

select extensions.is(
  (select count(*)::integer from public.referral_audit_events where actor_user_id = '31111111-1111-4111-8111-111111111111' and entity_type = 'student_application' and event_type = 'application.submitted'),
  5,
  'each application submission writes an audit event'
);

-- 13. Cross-user isolation: Student B sees 0 of Student A's applications and history
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"32222222-2222-4222-8222-222222222222","session_id":"dbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.student_applications),
  0,
  'Student B cannot read Student A applications via RLS'
);

select extensions.is(
  (select count(*)::integer from public.student_application_status_history),
  0,
  'Student B cannot read Student A status history via RLS'
);

-- 14. Revoked session fails closed
select set_config('request.jwt.claims', '{"sub":"31111111-1111-4111-8111-111111111111","session_id":"ffffffff-ffff-4fff-8fff-ffffffffffff","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.student_applications),
  0,
  'revoked session cannot read student_applications'
);

-- 15. Suspended account fails closed for both SELECT and submit
reset role;
update public.user_profiles set account_status = 'suspended' where user_id = '31111111-1111-4111-8111-111111111111';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"31111111-1111-4111-8111-111111111111","session_id":"daaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.student_applications),
  0,
  'suspended account cannot read own student_applications via RLS'
);

select extensions.throws_ok(
  $$select * from public.submit_student_application(
    'idem-student-a-susp-0001', 'hash-student-a-susp-00000000001',
    'poland', 'warsaw-university', 'economics',
    'Warsaw University', 'Economics',
    'bachelors', 'Spring 2027',
    'Applicant Alpha', '+905551110001', 'Nigeria', '{}'::jsonb, null, 'en'
  )$$,
  '42501',
  'This account is suspended or closed.',
  'suspended account cannot submit an application'
);

select * from extensions.finish();

rollback;
