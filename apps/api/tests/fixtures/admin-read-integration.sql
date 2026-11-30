insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000901', 'authenticated', 'authenticated', 'fixture-one@example.test', '', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000902', 'authenticated', 'authenticated', 'fixture-two@example.test', '', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000903', 'authenticated', 'authenticated', 'fixture-admin@example.test', '', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000904', 'authenticated', 'authenticated', 'fixture-admin-two@example.test', '', now(), now(), now());

update auth.users
set confirmation_token = '', recovery_token = '', email_change = '',
    email_change_token_new = '', raw_app_meta_data = '{}'::jsonb, raw_user_meta_data = '{}'::jsonb
where id in (
  '00000000-0000-4000-8000-000000000901', '00000000-0000-4000-8000-000000000902',
  '00000000-0000-4000-8000-000000000903', '00000000-0000-4000-8000-000000000904'
);

insert into public.referral_participants (user_id, role)
values
  ('00000000-0000-4000-8000-000000000901', 'participant'),
  ('00000000-0000-4000-8000-000000000902', 'participant'),
  ('00000000-0000-4000-8000-000000000903', 'admin'),
  ('00000000-0000-4000-8000-000000000904', 'admin');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000901', false);
insert into public.referrals (id, referrer_id, attributed_referral_code, referred_student_name, referred_student_email, created_at)
select '00000000-0000-4000-8000-000000000931', user_id, referral_code, 'Fixture One', 'fixture-one-student@example.test', '2026-01-01 00:00:00.123456+00'
from public.referral_participants where user_id = '00000000-0000-4000-8000-000000000901';
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000902', false);
insert into public.referrals (id, referrer_id, attributed_referral_code, referred_student_name, referred_student_email, created_at)
select '00000000-0000-4000-8000-000000000932', user_id, referral_code, 'Fixture Two', 'fixture-one-student@example.test', '2026-01-01 00:00:00.123455+00'
from public.referral_participants where user_id = '00000000-0000-4000-8000-000000000902';
insert into public.referrals (id, referrer_id, attributed_referral_code, referred_student_name, referred_student_email, created_at)
select '00000000-0000-4000-8000-000000000933', user_id, referral_code, 'Fixture Three', 'fixture-three-student@example.test', '2026-01-01 00:00:00.123456+00'
from public.referral_participants where user_id = '00000000-0000-4000-8000-000000000902';

insert into public.referral_reward_qualifications (referral_id, created_at)
values
  ('00000000-0000-4000-8000-000000000931', '2026-01-01 00:00:00.123456+00'),
  ('00000000-0000-4000-8000-000000000932', '2026-01-01 00:00:00.123455+00');

insert into public.referral_duplicate_review_flags (id, referral_id, candidate_referral_id, flag_source, flagged_at)
overriding system value
values
  (9007199254740993, '00000000-0000-4000-8000-000000000931', '00000000-0000-4000-8000-000000000932', 'automated_check', '2026-01-01 00:00:00.123456+00'),
  (9007199254740994, '00000000-0000-4000-8000-000000000931', '00000000-0000-4000-8000-000000000933', 'automated_check', '2026-01-01 00:00:00.123456+00');

insert into public.referral_audit_events (event_type, entity_type, entity_id, changes)
values (
  'administrator.first_bootstrap_authorized', 'participant',
  '00000000-0000-4000-8000-000000000903',
  '{"database_approver":"fixture_approver","database_operator":"fixture_operator","approval_reference":"fixture-approval","operator_oid":"999"}'
);

insert into public.referral_audit_events (id, actor_user_id, event_type, entity_type, entity_id, occurred_at)
overriding system value
values
  (9007199254740994, '00000000-0000-4000-8000-000000000903', 'referral.created', 'referral', '00000000-0000-4000-8000-000000000931', '2099-01-01 00:00:00.123456+00'),
  (9007199254740995, '00000000-0000-4000-8000-000000000903', 'referral.created', 'referral', '00000000-0000-4000-8000-000000000932', '2099-01-01 00:00:00.123456+00');
