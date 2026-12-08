begin;

-- 1. Extend referral_audit_events entity_type constraint to support auth_session
alter table public.referral_audit_events
  drop constraint referral_audit_events_entity_type_check;

alter table public.referral_audit_events
  add constraint referral_audit_events_entity_type_check check (
    entity_type in (
      'participant',
      'referral',
      'duplicate_review',
      'reward_qualification',
      'reward_payment',
      'privacy_request',
      'privacy_data_action',
      'student_application',
      'auth_session'
    )
  );

-- 2. List the authenticated user's own active auth sessions
create function public.list_my_auth_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  not_after timestamptz,
  user_agent text,
  is_current boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  raw_session_id text := nullif(trim(coalesce(auth.jwt() ->> 'session_id', '')), '');
  current_session_id uuid;
begin
  if actor is null or not public.referral_current_session_exists() then
    raise exception using
      errcode = '42501',
      message = 'An active authenticated session is required.';
  end if;

  if not public.platform_account_is_active() then
    raise exception using
      errcode = '42501',
      message = 'This account is suspended or closed.';
  end if;

  if raw_session_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    current_session_id := raw_session_id::uuid;
  end if;

  return query
  select
    s.id as session_id,
    s.created_at,
    s.updated_at,
    s.not_after,
    nullif(left(trim(coalesce(s.user_agent, '')), 200), '') as user_agent,
    (current_session_id is not null and s.id = current_session_id) as is_current
  from auth.sessions s
  where s.user_id = actor
    and (s.not_after is null or s.not_after > now())
  order by
    (current_session_id is not null and s.id = current_session_id) desc,
    coalesce(s.updated_at, s.created_at) desc;
end;
$$;

alter function public.list_my_auth_sessions() owner to postgres;
revoke all on function public.list_my_auth_sessions()
  from public, anon, authenticated, service_role;
grant execute on function public.list_my_auth_sessions()
  to authenticated;

-- 3. Revoke one specific session belonging to the authenticated user
create function public.revoke_my_auth_session(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  raw_session_id text := nullif(trim(coalesce(auth.jwt() ->> 'session_id', '')), '');
  current_session_id uuid;
  deleted_id uuid;
begin
  if actor is null or not public.referral_current_session_exists() then
    raise exception using
      errcode = '42501',
      message = 'An active authenticated session is required.';
  end if;

  if not public.platform_account_is_active() then
    raise exception using
      errcode = '42501',
      message = 'This account is suspended or closed.';
  end if;

  if p_session_id is null then
    raise exception using
      errcode = '22023',
      message = 'A valid session identifier is required.';
  end if;

  if raw_session_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    current_session_id := raw_session_id::uuid;
  end if;

  delete from auth.sessions s
  where s.id = p_session_id
    and s.user_id = actor
  returning s.id into deleted_id;

  if deleted_id is null then
    return false;
  end if;

  perform public.write_referral_audit_event(
    actor,
    'session.revoked',
    'auth_session',
    deleted_id::text,
    jsonb_build_object(
      'revoked_current',
      (current_session_id is not null and deleted_id = current_session_id)
    )
  );

  return true;
end;
$$;

alter function public.revoke_my_auth_session(uuid) owner to postgres;
revoke all on function public.revoke_my_auth_session(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.revoke_my_auth_session(uuid)
  to authenticated;

-- 4. Revoke all other active sessions belonging to the authenticated user (keeping current session)
create function public.revoke_my_other_auth_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  raw_session_id text := nullif(trim(coalesce(auth.jwt() ->> 'session_id', '')), '');
  current_session_id uuid;
  revoked_count integer := 0;
begin
  if actor is null or not public.referral_current_session_exists() then
    raise exception using
      errcode = '42501',
      message = 'An active authenticated session is required.';
  end if;

  if not public.platform_account_is_active() then
    raise exception using
      errcode = '42501',
      message = 'This account is suspended or closed.';
  end if;

  if raw_session_id is null
    or raw_session_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then
    raise exception using
      errcode = '42501',
      message = 'Current session identifier is unavailable.';
  end if;

  current_session_id := raw_session_id::uuid;

  delete from auth.sessions s
  where s.user_id = actor
    and s.id <> current_session_id;

  get diagnostics revoked_count = row_count;

  if revoked_count > 0 then
    perform public.write_referral_audit_event(
      actor,
      'session.revoked_others',
      'auth_session',
      current_session_id::text,
      jsonb_build_object('revoked_count', revoked_count)
    );
  end if;

  return revoked_count;
end;
$$;

alter function public.revoke_my_other_auth_sessions() owner to postgres;
revoke all on function public.revoke_my_other_auth_sessions()
  from public, anon, authenticated, service_role;
grant execute on function public.revoke_my_other_auth_sessions()
  to authenticated;

commit;
