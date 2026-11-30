create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(24);

select extensions.has_table('public', 'referral_participants', 'participant table exists');
select extensions.has_table('public', 'referrals', 'referral table exists');
select extensions.has_table('public', 'referral_status_history', 'status history table exists');
select extensions.has_table('public', 'participant_consents', 'participant consent table exists');
select extensions.has_table('public', 'referral_consents', 'referral consent table exists');
select extensions.has_table(
  'public',
  'referral_duplicate_review_flags',
  'duplicate review table exists'
);
select extensions.has_table(
  'public',
  'referral_reward_qualifications',
  'reward qualification table exists'
);
select extensions.has_table(
  'public',
  'referral_reward_payments',
  'reward payment table exists'
);
select extensions.has_table('public', 'referral_audit_events', 'audit table exists');

select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.referral_participants'::regclass),
  'participant records have row-level security enabled'
);
select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.referrals'::regclass),
  'referral records have row-level security enabled'
);
select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.referral_audit_events'::regclass),
  'audit records have row-level security enabled'
);
select extensions.ok(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'referrals'
      and policyname = 'referrals_select_owner'
  ),
  'participants can only read referrals allowed by the owner policy'
);
select extensions.ok(
  not has_table_privilege('authenticated', 'public.referrals', 'INSERT'),
  'authenticated browser users cannot insert referral rows directly'
);
select extensions.ok(
  not has_table_privilege('service_role', 'public.referral_audit_events', 'UPDATE'),
  'audit events cannot be updated through the API database role'
);
select extensions.ok(
  not has_table_privilege('service_role', 'public.referral_audit_events', 'DELETE'),
  'audit events cannot be deleted through the API database role'
);
select extensions.ok(
  (select amount = 170.00 and currency = 'EUR'
   from public.referral_programme_settings
   where kind = 'student_reward'),
  'the configured student reward starts at €170 EUR'
);
select extensions.ok(
  exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.referral_reward_qualifications'::regclass
      and tgname = 'referral_reward_qualification_guard'
      and not tgisinternal
  ) and exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.referral_reward_qualifications'::regclass
      and tgname = 'referral_reward_amount_snapshot'
      and not tgisinternal
  ),
  'qualification decisions are guarded and approved amounts are snapshotted'
);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values
  (
    '00000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'referral-test-participant@example.test',
    '',
    now()
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'referral-test-admin@example.test',
    '',
    now()
  );

insert into public.referral_participants (user_id)
values ('00000000-0000-4000-8000-000000000001');
insert into public.referral_participants (user_id, role)
values ('00000000-0000-4000-8000-000000000002', 'admin');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
insert into public.referrals (
  id,
  referrer_id,
  attributed_referral_code,
  referred_student_name,
  referred_student_email,
  admission_status
)
select
  '00000000-0000-4000-8000-000000000003',
  p.user_id,
  p.referral_code,
  'Test Student',
  'referral-test-student@example.test',
  'enrolled'
from public.referral_participants p
where p.user_id = '00000000-0000-4000-8000-000000000001';

select extensions.lives_ok(
  $$
    insert into public.referral_reward_qualifications (
      referral_id
    ) values (
      '00000000-0000-4000-8000-000000000003'
    )
  $$,
  'a new reward record starts pending without granting eligibility'
);

select extensions.is(
  (select reward_amount from public.referral_reward_qualifications
   where referral_id = '00000000-0000-4000-8000-000000000003'),
  170.00::numeric,
  'the qualification retains the configured reward amount as a historical snapshot'
);

set local role service_role;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select extensions.throws_ok(
  $$
    update public.referral_reward_qualifications
    set decision = 'qualified',
        reviewed_by = '00000000-0000-4000-8000-000000000001',
        reviewed_at = now()
    where referral_id = '00000000-0000-4000-8000-000000000003'
  $$,
  '42501',
  'Reward decision unavailable.',
  'a participant cannot bypass the authorized reward-decision workflow'
);
reset role;

set local role service_role;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select extensions.throws_ok(
  $$
    insert into public.referral_reward_payments (
      qualification_id, paid_at, recorded_by
    )
    select id, now(), '00000000-0000-4000-8000-000000000001'
    from public.referral_reward_qualifications
    where referral_id = '00000000-0000-4000-8000-000000000003'
  $$,
  '23514',
  'Reward approval is required before payment.',
  'a participant cannot record payment before reward approval'
);
reset role;

set local role service_role;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select extensions.throws_ok(
  $$
    insert into public.referral_reward_payments (
      qualification_id, paid_at, recorded_by
    )
    select id, now(), '00000000-0000-4000-8000-000000000002'
    from public.referral_reward_qualifications
    where referral_id = '00000000-0000-4000-8000-000000000003'
  $$,
  '23514',
  'Reward approval is required before payment.',
  'an administrator cannot bypass the separate reward-approval state'
);
reset role;

set local role service_role;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select extensions.throws_ok(
  $$
    update public.referral_reward_qualifications
    set decision = 'qualified',
        reviewed_by = '00000000-0000-4000-8000-000000000002',
        reviewed_at = now()
    where referral_id = '00000000-0000-4000-8000-000000000003'
  $$,
  '42501',
  'Reward decision unavailable.',
  'an administrator cannot mutate qualification state outside the restricted workflow'
);
reset role;

select * from extensions.finish();
rollback;
