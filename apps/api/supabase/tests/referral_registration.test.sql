create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(21);

select extensions.has_function(
  'public',
  'get_active_referral_registration_policy',
  array['text'],
  'localized registration policy has a narrow read function'
);
select extensions.has_function(
  'public',
  'register_referral_participant',
  array['text', 'text', 'boolean'],
  'registration consent is recorded atomically'
);
select extensions.ok(
  has_function_privilege(
    'anon',
    'public.get_active_referral_registration_policy(text)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.get_active_referral_registration_policy(text)',
    'EXECUTE'
  )
  and not has_table_privilege(
    'anon',
    'public.referral_submission_policies',
    'SELECT'
  ),
  'anonymous policy access exposes only the narrow policy function'
);
select extensions.ok(
  has_function_privilege(
    'authenticated',
    'public.register_referral_participant(text,text,boolean)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'anon',
    'public.register_referral_participant(text,text,boolean)',
    'EXECUTE'
  ),
  'only authenticated users can register participant consent'
);
select extensions.is(
  (select count(*)::integer
   from public.get_active_referral_registration_policy('en')
   where policy_version = 'referral-privacy-v1.0'
     and length(trim(notice_text)) > 0
     and length(trim(consent_text)) > 0),
  1,
  'the approved active locale policy is available for registration'
);
select extensions.is(
  (select sw.notice_text <> english.notice_text
   from public.get_active_referral_registration_policy('sw') sw
   cross join public.get_active_referral_registration_policy('en') english),
  true,
  'the policy function returns the selected locale rather than fallback copy'
);
select extensions.throws_ok(
  $$select * from public.get_active_referral_registration_policy('xx')$$,
  '22023',
  'A supported locale is required.',
  'unsupported policy locales fail closed'
);
update public.referral_submission_policies
set is_active = false
where locale = 'fr' and is_active;
select extensions.is(
  (select count(*)::integer
   from public.get_active_referral_registration_policy('fr')),
  0,
  'a locale without an active approved policy returns no registration copy'
);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values
  ('00000000-0000-4000-8000-000000000841', 'authenticated', 'authenticated', 'registration-one@example.test', '', now()),
  ('00000000-0000-4000-8000-000000000842', 'authenticated', 'authenticated', 'registration-two@example.test', '', now()),
  ('00000000-0000-4000-8000-000000000843', 'authenticated', 'authenticated', 'registration-admin@example.test', '', now());
insert into public.referral_participants (user_id, role)
values ('00000000-0000-4000-8000-000000000843', 'admin');

select extensions.throws_ok(
  $$select public.register_referral_participant('en', 'referral-privacy-v1.0', true)$$,
  '42501',
  'An authenticated user is required.',
  'anonymous registration is rejected'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000841', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select extensions.throws_ok(
  $$select public.register_referral_participant('en', 'referral-privacy-v1.0', false)$$,
  '22023',
  'A valid registration and explicit consent are required.',
  'registration without explicit consent is rejected'
);
select extensions.throws_ok(
  $$select public.register_referral_participant('xx', 'referral-privacy-v1.0', true)$$,
  '22023',
  'A valid registration and explicit consent are required.',
  'registration with an unsupported locale is rejected'
);
select extensions.throws_ok(
  $$select public.register_referral_participant('en', 'stale-policy', true)$$,
  'P1202',
  'The registration policy changed or is unavailable.',
  'a stale policy version is rejected'
);
select extensions.is(
  public.register_referral_participant('en', 'referral-privacy-v1.0', true),
  true,
  'valid consent creates the participant registration'
);
select extensions.is(
  public.bootstrap_referral_participant(),
  false,
  'bootstrap does not recreate a registered participant'
);
reset role;

select extensions.is(
  (select role::text from public.referral_participants
   where user_id = '00000000-0000-4000-8000-000000000841'),
  'participant',
  'registration assigns only the participant role'
);
select extensions.is(
  (select count(*)::integer from public.participant_consents
   where participant_id = '00000000-0000-4000-8000-000000000841'
     and consent_type = 'privacy_notice'
     and policy_version = 'referral-privacy-v1.0'
     and locale = 'en'
     and withdrawn_at is null),
  1,
  'registration records the active localized privacy consent once'
);
select extensions.is(
  (select count(*)::integer from public.participant_consents
   where participant_id = '00000000-0000-4000-8000-000000000841'),
  1,
  'registration does not record unaccepted programme terms'
);
select extensions.is(
  (select count(*)::integer from public.referral_audit_events
   where actor_user_id = '00000000-0000-4000-8000-000000000841'
     and entity_id = '00000000-0000-4000-8000-000000000841'
     and event_type in ('participant.account_bootstrapped', 'participant.consent_recorded')),
  2,
  'participant creation and consent are audited'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000842', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select extensions.throws_ok(
  $$select public.bootstrap_referral_participant()$$,
  'P1201',
  'Participant registration consent is required.',
  'direct bootstrap cannot bypass required registration consent'
);
reset role;
select extensions.is(
  (select count(*)::integer from public.referral_participants
   where user_id = '00000000-0000-4000-8000-000000000842'),
  0,
  'a user without consent has no participant access row'
);

select set_config('request.jwt.claim.sub', '', true);
select extensions.throws_ok(
  $$select public.register_referral_participant('en', 'referral-privacy-v1.0', true)$$,
  '42501',
  'An authenticated user is required.',
  'registration still requires a trusted authenticated actor'
);

rollback;
