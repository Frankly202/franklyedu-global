create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(14);

-- 1. Privilege surface checks
select extensions.ok(
  not has_function_privilege('anon', 'public.list_my_auth_sessions()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.list_my_auth_sessions()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.revoke_my_auth_session(uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.revoke_my_auth_session(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.revoke_my_other_auth_sessions()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.revoke_my_other_auth_sessions()', 'EXECUTE'),
  'session management RPCs are executable only by authenticated users'
);

-- 2. Seed two users with multiple active sessions + one expired session
do $$
declare
  user_a uuid := '51111111-1111-4111-8111-111111111111';
  user_b uuid := '52222222-2222-4222-8222-222222222222';
  sess_a1 uuid := 'e1111111-1111-4111-8111-111111111111';
  sess_a2 uuid := 'e2222222-2222-4222-8222-222222222222';
  sess_a3 uuid := 'e3333333-3333-4333-8333-333333333333';
  sess_a_expired uuid := 'e4444444-4444-4444-8444-444444444444';
  sess_b1 uuid := 'eb111111-1111-4111-8111-111111111111';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  values
    (user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sess-a@example.test', 'hash', now(), now(), now()),
    (user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sess-b@example.test', 'hash', now(), now(), now())
  on conflict (id) do nothing;

  insert into auth.sessions (id, user_id, created_at, updated_at, not_after, user_agent)
  values
    (sess_a1, user_a, now() - interval '2 hours', now() - interval '5 minutes', now() + interval '7 days', 'Mozilla/5.0 Chrome Laptop'),
    (sess_a2, user_a, now() - interval '1 hour', now() - interval '10 minutes', now() + interval '7 days', 'Mozilla/5.0 Safari Phone'),
    (sess_a3, user_a, now() - interval '30 minutes', now() - interval '20 minutes', now() + interval '7 days', 'Mozilla/5.0 Firefox Tablet'),
    (sess_a_expired, user_a, now() - interval '10 days', now() - interval '10 days', now() - interval '1 hour', 'Expired Browser'),
    (sess_b1, user_b, now() - interval '1 hour', now() - interval '1 minute', now() + interval '7 days', 'Other User Browser')
  on conflict (id) do nothing;
end
$$;

-- 3. User A lists own active sessions (3 active, excludes expired and excludes User B)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"51111111-1111-4111-8111-111111111111","session_id":"e1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.list_my_auth_sessions()),
  3,
  'User A sees only their 3 non-expired active sessions'
);

select extensions.is(
  (select session_id from public.list_my_auth_sessions() where is_current = true),
  'e1111111-1111-4111-8111-111111111111'::uuid,
  'current session is accurately flagged with is_current = true'
);

-- 4. Cross-user isolation: User A cannot revoke User B's session
select extensions.is(
  public.revoke_my_auth_session('eb111111-1111-4111-8111-111111111111'::uuid),
  false,
  'User A cannot revoke User B session'
);

-- 5. User A revokes one of their own other sessions (sess_a2)
select extensions.is(
  public.revoke_my_auth_session('e2222222-2222-4222-8222-222222222222'::uuid),
  true,
  'User A can revoke one of their own other sessions'
);

-- 6. Revoked session (sess_a2) immediately fails referral_current_session_exists() and list_my_auth_sessions()
select set_config('request.jwt.claims', '{"sub":"51111111-1111-4111-8111-111111111111","session_id":"e2222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select extensions.is(
  public.referral_current_session_exists(),
  false,
  'revoked session immediately fails referral_current_session_exists()'
);

select extensions.throws_ok(
  $$select * from public.list_my_auth_sessions()$$,
  '42501',
  'An active authenticated session is required.',
  'revoked session is rejected by list_my_auth_sessions()'
);

-- 7. Back to active sess_a1: revoke_my_other_auth_sessions() revokes remaining other sessions (sess_a3 + expired)
select set_config('request.jwt.claims', '{"sub":"51111111-1111-4111-8111-111111111111","session_id":"e1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.is(
  public.revoke_my_other_auth_sessions(),
  2,
  'revoke_my_other_auth_sessions removes remaining non-current sessions for User A'
);

select extensions.is(
  (select count(*)::integer from public.list_my_auth_sessions()),
  1,
  'only the current session remains active for User A'
);

-- 8. Verify audit events were written and User B's session is untouched
reset role;

select extensions.is(
  (select count(*)::integer from public.referral_audit_events where actor_user_id = '51111111-1111-4111-8111-111111111111' and event_type = 'session.revoked' and entity_type = 'auth_session'),
  1,
  'single session revocation writes session.revoked audit event'
);

select extensions.is(
  (select count(*)::integer from public.referral_audit_events where actor_user_id = '51111111-1111-4111-8111-111111111111' and event_type = 'session.revoked_others' and entity_type = 'auth_session'),
  1,
  'bulk other-session revocation writes session.revoked_others audit event'
);

select extensions.is(
  (select count(*)::integer from auth.sessions where id = 'eb111111-1111-4111-8111-111111111111'),
  1,
  'User B session remains completely untouched'
);

-- 9. Suspended account fails closed on session RPCs
insert into public.user_profiles (user_id, account_status)
values ('51111111-1111-4111-8111-111111111111', 'suspended')
on conflict (user_id) do update set account_status = 'suspended';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"51111111-1111-4111-8111-111111111111","session_id":"e1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select extensions.throws_ok(
  $$select * from public.list_my_auth_sessions()$$,
  '42501',
  'This account is suspended or closed.',
  'suspended account cannot list auth sessions'
);

select extensions.throws_ok(
  $$select public.revoke_my_other_auth_sessions()$$,
  '42501',
  'This account is suspended or closed.',
  'suspended account cannot invoke revoke_my_other_auth_sessions'
);

select * from extensions.finish();

rollback;
