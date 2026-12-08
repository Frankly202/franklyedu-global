begin;

-- 1. Centralized verified-admin guard for Phase 4 admin platform RPCs
create function public.platform_admin_caller_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() is not null
    and public.referral_current_session_exists()
    and public.platform_account_is_active()
    and exists (
      select 1
      from public.referral_participants rp
      join auth.users u on u.id = rp.user_id
      where rp.user_id = auth.uid()
        and rp.role = 'admin'
        and rp.privacy_erased_at is null
        and u.deleted_at is null
    );
$$;

alter function public.platform_admin_caller_verified() owner to postgres;
revoke all on function public.platform_admin_caller_verified()
  from public, anon, authenticated, service_role;
grant execute on function public.platform_admin_caller_verified()
  to authenticated;

-- 2. Harden register_referral_participant so suspended/erased accounts cannot bypass via referral opt-in
create or replace function public.register_referral_participant(
  p_locale text,
  p_policy_version text,
  p_consent_accepted boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  active_policy_version text;
  participant_role text;
  participant_created boolean := false;
begin
  if actor is null then
    raise exception using
      errcode = '42501',
      message = 'An authenticated user is required.';
  end if;

  if not public.platform_account_is_active() then
    raise exception using
      errcode = '42501',
      message = 'This account is suspended or closed.';
  end if;

  if p_locale is null
    or p_locale not in ('en', 'tr', 'fr', 'sw')
    or p_policy_version is null
    or length(trim(p_policy_version)) not between 1 and 80
    or p_consent_accepted is distinct from true
  then
    raise exception using
      errcode = '22023',
      message = 'A valid registration and explicit consent are required.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('participant-registration:' || actor::text, 0)
  );

  select policy.policy_version
  into active_policy_version
  from public.referral_submission_policies policy
  where policy.locale = p_locale and policy.is_active
  for share;

  if active_policy_version is null
    or active_policy_version is distinct from p_policy_version
  then
    raise exception using
      errcode = 'P1202',
      message = 'The registration policy changed or is unavailable.';
  end if;

  select participant.role::text
  into participant_role
  from public.referral_participants participant
  where participant.user_id = actor;

  if participant_role is not null and participant_role <> 'participant' then
    raise exception using
      errcode = '42501',
      message = 'This account cannot register as a participant.';
  end if;

  insert into public.referral_participants (user_id)
  values (actor)
  on conflict (user_id) do nothing
  returning true into participant_created;

  if participant_created then
    perform public.write_referral_audit_event(
      actor,
      'participant.account_bootstrapped',
      'participant',
      actor::text,
      jsonb_build_object('role', 'participant')
    );
  end if;

  if not exists (
    select 1
    from public.participant_consents consent
    where consent.participant_id = actor
      and consent.consent_type = 'privacy_notice'
      and consent.policy_version = active_policy_version
      and consent.locale = p_locale
      and consent.withdrawn_at is null
  ) then
    insert into public.participant_consents (
      participant_id,
      consent_type,
      policy_version,
      locale
    )
    values (actor, 'privacy_notice', active_policy_version, p_locale);
  end if;

  return true;
end;
$$;

-- 3. Admin Users Management RPCs (no credentials, password hashes, or tokens ever returned)
create function public.admin_list_platform_users(
  p_search text default null,
  p_status text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  full_name text,
  email text,
  phone text,
  nationality text,
  preferred_locale text,
  account_status text,
  email_verified boolean,
  referral_enrolled boolean,
  referral_role text,
  application_count bigint,
  privacy_erased_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_status text := nullif(lower(trim(coalesce(p_status, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if v_status is not null and v_status not in ('active', 'suspended', 'erased') then
    raise exception using
      errcode = '22023',
      message = 'Invalid account status filter.';
  end if;

  return query
  with base as (
    select
      u.id as user_id,
      up.full_name,
      u.email::text as email,
      up.phone,
      up.nationality,
      coalesce(up.preferred_locale, 'en') as preferred_locale,
      case
        when up.privacy_erased_at is not null or rp.privacy_erased_at is not null or u.deleted_at is not null then 'erased'
        else coalesce(up.account_status::text, 'active')
      end as account_status,
      (u.email_confirmed_at is not null) as email_verified,
      (rp.user_id is not null) as referral_enrolled,
      rp.role::text as referral_role,
      (select count(*)::bigint from public.student_applications sa where sa.user_id = u.id) as application_count,
      coalesce(up.privacy_erased_at, rp.privacy_erased_at) as privacy_erased_at,
      coalesce(up.created_at, u.created_at) as created_at,
      coalesce(up.updated_at, u.updated_at, u.created_at) as updated_at
    from auth.users u
    left join public.user_profiles up on up.user_id = u.id
    left join public.referral_participants rp on rp.user_id = u.id
  ),
  filtered as (
    select b.*
    from base b
    where (v_status is null or b.account_status = v_status)
      and (
        v_search is null
        or lower(coalesce(b.full_name, '')) like '%' || v_search || '%'
        or lower(coalesce(b.email, '')) like '%' || v_search || '%'
        or b.user_id::text like '%' || v_search || '%'
      )
  )
  select
    f.user_id,
    f.full_name,
    f.email,
    f.phone,
    f.nationality,
    f.preferred_locale,
    f.account_status,
    f.email_verified,
    f.referral_enrolled,
    f.referral_role,
    f.application_count,
    f.privacy_erased_at,
    f.created_at,
    f.updated_at,
    count(*) over ()::bigint as total_count
  from filtered f
  order by f.created_at desc, f.user_id desc
  limit v_limit
  offset v_offset;
end;
$$;

create function public.admin_get_platform_user_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if p_user_id is null then
    raise exception using
      errcode = '22023',
      message = 'A valid user identifier is required.';
  end if;

  select jsonb_build_object(
    'userId', u.id,
    'fullName', up.full_name,
    'email', u.email,
    'phone', up.phone,
    'nationality', up.nationality,
    'preferredLocale', coalesce(up.preferred_locale, 'en'),
    'accountStatus', case
      when up.privacy_erased_at is not null or rp.privacy_erased_at is not null or u.deleted_at is not null then 'erased'
      else coalesce(up.account_status::text, 'active')
    end,
    'emailVerified', (u.email_confirmed_at is not null),
    'referralEnrolled', (rp.user_id is not null),
    'referralRole', rp.role::text,
    'privacyErasedAt', coalesce(up.privacy_erased_at, rp.privacy_erased_at),
    'createdAt', coalesce(up.created_at, u.created_at),
    'updatedAt', coalesce(up.updated_at, u.updated_at, u.created_at),
    'activeSessionCount', (
      select count(*)::integer
      from auth.sessions s
      where s.user_id = u.id
        and (s.not_after is null or s.not_after > now())
    ),
    'applicationCount', (
      select count(*)::integer
      from public.student_applications sa
      where sa.user_id = u.id
    ),
    'recentApplications', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sa.id,
          'reference', sa.reference,
          'destinationSlug', sa.destination_slug,
          'universityName', sa.university_name,
          'courseTitle', sa.course_title,
          'intake', sa.intake,
          'status', sa.status,
          'createdAt', sa.created_at
        )
        order by sa.created_at desc
      )
      from (
        select *
        from public.student_applications sa2
        where sa2.user_id = u.id
        order by sa2.created_at desc
        limit 10
      ) sa
    ), '[]'::jsonb)
  )
  into v_result
  from auth.users u
  left join public.user_profiles up on up.user_id = u.id
  left join public.referral_participants rp on rp.user_id = u.id
  where u.id = p_user_id;

  return v_result;
end;
$$;

create function public.admin_set_platform_user_status(
  p_user_id uuid,
  p_status public.platform_account_status,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_target_role text;
  v_target_erased_at timestamptz;
  v_target_deleted_at timestamptz;
  v_prev_status text;
  v_revoked_sessions integer := 0;
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if p_user_id is null or p_status is null or length(v_reason) not between 3 and 500 then
    raise exception using
      errcode = '22023',
      message = 'A valid user identifier, status, and reason (3-500 chars) are required.';
  end if;

  if p_user_id = actor then
    raise exception using
      errcode = '42501',
      message = 'Administrators cannot change their own account status.';
  end if;

  select u.deleted_at, rp.role::text, coalesce(up.privacy_erased_at, rp.privacy_erased_at), coalesce(up.account_status::text, 'active')
  into v_target_deleted_at, v_target_role, v_target_erased_at, v_prev_status
  from auth.users u
  left join public.user_profiles up on up.user_id = u.id
  left join public.referral_participants rp on rp.user_id = u.id
  where u.id = p_user_id
  for update of u;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'User account not found.';
  end if;

  if v_target_role = 'admin' then
    raise exception using
      errcode = '42501',
      message = 'Administrator accounts cannot be suspended through this action.';
  end if;

  if v_target_erased_at is not null or v_target_deleted_at is not null then
    raise exception using
      errcode = 'P1401',
      message = 'Privacy-erased accounts cannot be reactivated or modified.';
  end if;

  insert into public.user_profiles (user_id, account_status, updated_at)
  values (p_user_id, p_status, now())
  on conflict on constraint user_profiles_pkey do update
    set account_status = excluded.account_status,
        updated_at = now();

  if p_status = 'suspended' then
    delete from auth.sessions where user_id = p_user_id;
    get diagnostics v_revoked_sessions = row_count;
  end if;

  perform public.write_referral_audit_event(
    actor,
    case when p_status = 'suspended' then 'user.suspended' else 'user.reactivated' end,
    'participant',
    p_user_id::text,
    jsonb_build_object(
      'previous_status', v_prev_status,
      'new_status', p_status::text,
      'reason', v_reason,
      'revoked_sessions', v_revoked_sessions
    )
  );

  return jsonb_build_object(
    'userId', p_user_id,
    'accountStatus', p_status::text,
    'revokedSessions', v_revoked_sessions
  );
end;
$$;

-- 4. Admin Applications Management RPCs
create function public.admin_list_student_applications(
  p_status text default null,
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  reference text,
  user_id uuid,
  destination_slug text,
  university_slug text,
  course_slug text,
  university_name text,
  course_title text,
  study_level text,
  intake text,
  applicant_name text,
  applicant_email text,
  status public.student_application_status,
  advisor_note text,
  locale text,
  created_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status text := nullif(lower(trim(coalesce(p_status, ''))), '');
  v_search text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if v_status is not null and v_status not in (
    'submitted', 'under_review', 'documents_requested', 'submitted_to_university',
    'offer_received', 'enrolled', 'not_eligible', 'withdrawn'
  ) then
    raise exception using
      errcode = '22023',
      message = 'Invalid application status filter.';
  end if;

  return query
  with filtered as (
    select sa.*
    from public.student_applications sa
    where (v_status is null or sa.status::text = v_status)
      and (
        v_search is null
        or lower(sa.reference) like '%' || v_search || '%'
        or lower(sa.applicant_name) like '%' || v_search || '%'
        or lower(sa.applicant_email) like '%' || v_search || '%'
        or lower(coalesce(sa.university_name, '')) like '%' || v_search || '%'
        or lower(coalesce(sa.course_title, '')) like '%' || v_search || '%'
        or lower(sa.destination_slug) like '%' || v_search || '%'
      )
  )
  select
    f.id,
    f.reference,
    f.user_id,
    f.destination_slug,
    f.university_slug,
    f.course_slug,
    f.university_name,
    f.course_title,
    f.study_level,
    f.intake,
    f.applicant_name,
    f.applicant_email,
    f.status,
    f.advisor_note,
    f.locale,
    f.created_at,
    f.updated_at,
    count(*) over ()::bigint as total_count
  from filtered f
  order by f.created_at desc, f.id desc
  limit v_limit
  offset v_offset;
end;
$$;

create function public.admin_get_student_application_detail(p_application_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if p_application_id is null then
    raise exception using
      errcode = '22023',
      message = 'A valid application identifier is required.';
  end if;

  select jsonb_build_object(
    'id', sa.id,
    'reference', sa.reference,
    'userId', sa.user_id,
    'destinationSlug', sa.destination_slug,
    'universitySlug', sa.university_slug,
    'courseSlug', sa.course_slug,
    'universityName', sa.university_name,
    'courseTitle', sa.course_title,
    'studyLevel', sa.study_level,
    'intake', sa.intake,
    'applicantName', sa.applicant_name,
    'applicantEmail', sa.applicant_email,
    'applicantPhone', sa.applicant_phone,
    'applicantNationality', sa.applicant_nationality,
    'documentChecklist', sa.document_checklist,
    'applicantNotes', sa.applicant_notes,
    'advisorNote', sa.advisor_note,
    'status', sa.status,
    'locale', sa.locale,
    'createdAt', sa.created_at,
    'updatedAt', sa.updated_at,
    'statusHistory', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', h.id,
          'fromStatus', h.from_status,
          'toStatus', h.to_status,
          'actorUserId', h.actor_user_id,
          'actorRole', h.actor_role,
          'visibleNote', h.visible_note,
          'createdAt', h.created_at
        )
        order by h.created_at asc, h.id asc
      )
      from public.student_application_status_history h
      where h.application_id = sa.id
    ), '[]'::jsonb)
  )
  into v_result
  from public.student_applications sa
  where sa.id = p_application_id;

  return v_result;
end;
$$;

create function public.admin_update_student_application_status(
  p_application_id uuid,
  p_new_status public.student_application_status,
  p_visible_note text default null,
  p_advisor_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  v_app public.student_applications%rowtype;
  v_visible_note text := nullif(trim(coalesce(p_visible_note, '')), '');
  v_advisor_note text := nullif(trim(coalesce(p_advisor_note, '')), '');
  v_updated_at timestamptz := now();
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if p_application_id is null
    or p_new_status is null
    or (v_visible_note is not null and length(v_visible_note) > 1000)
    or (v_advisor_note is not null and length(v_advisor_note) > 2000)
  then
    raise exception using
      errcode = '22023',
      message = 'Invalid application status update details.';
  end if;

  select * into v_app
  from public.student_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'Application not found.';
  end if;

  if v_app.user_id = actor then
    raise exception using
      errcode = '42501',
      message = 'Administrators cannot review or update their own application.';
  end if;

  if not public.is_valid_student_application_transition(v_app.status, p_new_status) then
    raise exception using
      errcode = 'P1402',
      message = 'Invalid application status transition.';
  end if;

  update public.student_applications
  set status = p_new_status,
      advisor_note = coalesce(v_advisor_note, advisor_note),
      updated_at = v_updated_at
  where id = p_application_id;

  insert into public.student_application_status_history (
    application_id,
    from_status,
    to_status,
    actor_user_id,
    actor_role,
    visible_note
  )
  values (
    p_application_id,
    v_app.status,
    p_new_status,
    actor,
    'admin',
    v_visible_note
  );

  perform public.write_referral_audit_event(
    actor,
    'application.status_updated',
    'student_application',
    p_application_id::text,
    jsonb_build_object(
      'reference', v_app.reference,
      'from_status', v_app.status::text,
      'to_status', p_new_status::text,
      'has_visible_note', (v_visible_note is not null),
      'has_advisor_note', (v_advisor_note is not null)
    )
  );

  return jsonb_build_object(
    'id', p_application_id,
    'reference', v_app.reference,
    'fromStatus', v_app.status::text,
    'toStatus', p_new_status::text,
    'updatedAt', v_updated_at
  );
end;
$$;

-- 5. Admin Session Management RPCs (no raw IPs or session tokens exposed)
create function public.admin_list_auth_sessions(
  p_user_id uuid default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  session_id uuid,
  user_id uuid,
  user_email text,
  user_full_name text,
  created_at timestamptz,
  updated_at timestamptz,
  not_after timestamptz,
  user_agent text,
  is_own_session boolean,
  total_count bigint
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
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if raw_session_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    current_session_id := raw_session_id::uuid;
  end if;

  return query
  with filtered as (
    select
      s.id as session_id,
      s.user_id,
      u.email::text as user_email,
      up.full_name as user_full_name,
      s.created_at,
      s.updated_at,
      s.not_after,
      nullif(left(trim(coalesce(s.user_agent, '')), 200), '') as user_agent,
      (current_session_id is not null and s.id = current_session_id and s.user_id = actor) as is_own_session
    from auth.sessions s
    join auth.users u on u.id = s.user_id
    left join public.user_profiles up on up.user_id = s.user_id
    where (s.not_after is null or s.not_after > now())
      and (p_user_id is null or s.user_id = p_user_id)
  )
  select
    f.session_id,
    f.user_id,
    f.user_email,
    f.user_full_name,
    f.created_at,
    f.updated_at,
    f.not_after,
    f.user_agent,
    f.is_own_session,
    count(*) over ()::bigint as total_count
  from filtered f
  order by coalesce(f.updated_at, f.created_at) desc, f.session_id desc
  limit v_limit
  offset v_offset;
end;
$$;

create function public.admin_revoke_auth_session(
  p_session_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_target_user_id uuid;
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if p_session_id is null or length(v_reason) not between 3 and 500 then
    raise exception using
      errcode = '22023',
      message = 'A valid session identifier and reason (3-500 chars) are required.';
  end if;

  delete from auth.sessions s
  where s.id = p_session_id
  returning s.user_id into v_target_user_id;

  if v_target_user_id is null then
    raise exception using
      errcode = 'P0002',
      message = 'Active session not found.';
  end if;

  perform public.write_referral_audit_event(
    actor,
    'admin.session_revoked',
    'auth_session',
    p_session_id::text,
    jsonb_build_object(
      'target_user_id', v_target_user_id,
      'reason', v_reason
    )
  );

  return jsonb_build_object(
    'sessionId', p_session_id,
    'targetUserId', v_target_user_id,
    'revoked', true
  );
end;
$$;

-- 6. Admin Platform Activity RPC (direct read over immutable referral_audit_events)
create function public.admin_list_platform_activity(
  p_event_type text default null,
  p_actor_user_id uuid default null,
  p_entity_type text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id bigint,
  event_type text,
  entity_type text,
  entity_id text,
  actor_user_id uuid,
  metadata jsonb,
  occurred_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event_type text := nullif(trim(coalesce(p_event_type, '')), '');
  v_entity_type text := nullif(trim(coalesce(p_entity_type, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  return query
  with filtered as (
    select e.*
    from public.referral_audit_events e
    where (v_event_type is null or e.event_type = v_event_type)
      and (p_actor_user_id is null or e.actor_user_id = p_actor_user_id)
      and (v_entity_type is null or e.entity_type = v_entity_type)
      and (p_from is null or e.occurred_at >= p_from)
      and (p_to is null or e.occurred_at <= p_to)
  )
  select
    f.id,
    f.event_type,
    f.entity_type,
    f.entity_id,
    f.actor_user_id,
    f.changes as metadata,
    f.occurred_at,
    count(*) over ()::bigint as total_count
  from filtered f
  order by f.occurred_at desc, f.id desc
  limit v_limit
  offset v_offset;
end;
$$;

-- 7. Extend referral_privacy_erase_participant to cover Phase 1-2 platform data atomically
create or replace function public.referral_privacy_erase_participant(
  p_case_number bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.referral_privacy_requests%rowtype;
  action_id bigint;
  erased_at timestamptz := clock_timestamp();
  v_changed_fields text[] := array[
    'auth.users.email', 'auth.users.phone', 'auth.users.raw_user_meta_data',
    'auth.users.encrypted_password', 'auth.users.email_change', 'auth.users.phone_change',
    'auth.users.confirmation_token', 'auth.users.recovery_token',
    'auth.users.email_change_token_new', 'auth.users.email_change_token_current',
    'auth.users.phone_change_token', 'auth.users.reauthentication_token',
    'auth.identities', 'auth.sessions', 'auth.mfa_factors', 'auth.one_time_tokens'
  ];
  v_has_participant boolean := false;
  v_has_profile boolean := false;
  v_apps_redacted integer := 0;
  v_history_redacted integer := 0;
  v_consents_withdrawn integer := 0;
begin
  perform public.referral_privacy_require_role('technical_admin');
  select * into request
  from public.referral_privacy_requests
  where case_number = p_case_number
  for update;
  if not found or request.request_type <> 'erasure'
    or request.status <> 'in_progress'
    or request.identity_verified_at is null
    or request.verified_subject_type <> 'participant'
  then
    raise exception using errcode = '42501', message = 'Privacy erasure is unavailable.';
  end if;

  -- Lock target auth.users row (must not already be erased)
  perform 1
  from auth.users account
  where account.id = request.verified_subject_id
    and account.deleted_at is null
  for update of account;
  if not found then
    raise exception using errcode = 'P1201', message = 'Participant data changed or is unavailable.';
  end if;

  -- Lock optional referral_participants row (if present, must not already be erased)
  perform 1
  from public.referral_participants participant
  where participant.user_id = request.verified_subject_id
  for update of participant;
  if found then
    perform 1
    from public.referral_participants participant
    where participant.user_id = request.verified_subject_id
      and participant.privacy_erased_at is null;
    if not found then
      raise exception using errcode = 'P1201', message = 'Participant data changed or is unavailable.';
    end if;
    v_has_participant := true;
  end if;

  -- Lock optional user_profiles row (if present, must not already be erased)
  perform 1
  from public.user_profiles profile
  where profile.user_id = request.verified_subject_id
  for update of profile;
  if found then
    perform 1
    from public.user_profiles profile
    where profile.user_id = request.verified_subject_id
      and profile.privacy_erased_at is null;
    if not found then
      raise exception using errcode = 'P1201', message = 'Participant data changed or is unavailable.';
    end if;
    v_has_profile := true;
  end if;

  if not v_has_participant and not v_has_profile then
    raise exception using errcode = 'P1201', message = 'Participant data changed or is unavailable.';
  end if;

  -- 1. Mark referral_participants erased (preserving reward/financial/audit FKs)
  if v_has_participant then
    update public.referral_participants
    set privacy_erased_at = erased_at,
        updated_at = erased_at
    where user_id = request.verified_subject_id;
  end if;

  -- 2. Redact user_profiles PII while preserving FK & distinguishing erasure from suspension
  if v_has_profile then
    update public.user_profiles
    set full_name = null,
        phone = null,
        nationality = null,
        privacy_erased_at = erased_at,
        updated_at = erased_at
    where user_id = request.verified_subject_id;
    v_changed_fields := v_changed_fields || array[
      'user_profiles.full_name',
      'user_profiles.phone',
      'user_profiles.nationality',
      'user_profiles.privacy_erased_at'
    ];
  end if;

  -- 3. Redact student_applications PII in place (preserving ON DELETE RESTRICT & structural history)
  update public.student_applications
  set applicant_name = '[REDACTED]',
      applicant_email = 'redacted@erased.invalid',
      applicant_phone = '000',
      applicant_nationality = 'REDACTED',
      applicant_notes = null,
      updated_at = erased_at
  where user_id = request.verified_subject_id;
  get diagnostics v_apps_redacted = row_count;
  if v_apps_redacted > 0 then
    v_changed_fields := v_changed_fields || array[
      'student_applications.applicant_name',
      'student_applications.applicant_email',
      'student_applications.applicant_phone',
      'student_applications.applicant_nationality',
      'student_applications.applicant_notes'
    ];
  end if;

  -- 4. Redact applicant-authored notes in status history (preserving transition auditability)
  update public.student_application_status_history h
  set visible_note = null
  from public.student_applications sa
  where h.application_id = sa.id
    and sa.user_id = request.verified_subject_id
    and h.actor_role = 'student'
    and h.visible_note is not null;
  get diagnostics v_history_redacted = row_count;
  if v_history_redacted > 0 then
    v_changed_fields := v_changed_fields || array['student_application_status_history.visible_note'];
  end if;

  -- 5. Mark active platform consents withdrawn (retaining lawful consent ledger timestamps)
  update public.platform_account_consents
  set withdrawn_at = erased_at
  where user_id = request.verified_subject_id
    and withdrawn_at is null;
  get diagnostics v_consents_withdrawn = row_count;
  if v_consents_withdrawn > 0 then
    v_changed_fields := v_changed_fields || array['platform_account_consents.withdrawn_at'];
  end if;

  -- 6. Clean up transient idempotency and rate-limit records
  delete from public.student_application_idempotency where user_id = request.verified_subject_id;
  delete from public.student_application_rate_limits where user_id = request.verified_subject_id;

  -- 7. Anonymize auth.users and revoke all sessions, identities, MFA factors, and one-time tokens
  update auth.users
  set email = null,
      phone = null,
      raw_user_meta_data = '{}'::jsonb,
      encrypted_password = '',
      email_change = '',
      phone_change = '',
      confirmation_token = '',
      recovery_token = '',
      email_change_token_new = '',
      email_change_token_current = '',
      phone_change_token = '',
      reauthentication_token = '',
      deleted_at = erased_at,
      updated_at = erased_at
  where id = request.verified_subject_id;

  delete from auth.identities where user_id = request.verified_subject_id;
  delete from auth.sessions where user_id = request.verified_subject_id;
  delete from auth.mfa_factors where user_id = request.verified_subject_id;
  delete from auth.one_time_tokens where user_id = request.verified_subject_id;

  insert into public.referral_privacy_data_actions (
    case_number, subject_type, action_type, changed_fields, actor_user_id, occurred_at
  ) values (
    p_case_number,
    'participant',
    'personal_data_anonymized',
    v_changed_fields,
    auth.uid(),
    erased_at
  ) returning id into action_id;

  update public.referral_privacy_requests
  set revision = revision + 1,
      updated_at = erased_at
  where case_number = p_case_number;

  insert into public.referral_privacy_request_history (
    case_number, event_type, previous_status, new_status,
    previous_assigned_admin_id, new_assigned_admin_id, actor_user_id, occurred_at
  ) values (
    p_case_number, 'personal_data_erased', request.status, request.status,
    request.assigned_admin_id, request.assigned_admin_id, auth.uid(), erased_at
  );

  perform public.write_referral_audit_event(
    auth.uid(),
    'privacy.participant_personal_data_anonymized',
    'privacy_data_action',
    action_id::text,
    jsonb_build_object(
      'case_number', p_case_number,
      'target_type', 'participant',
      'changed_fields', v_changed_fields
    )
  );

  return jsonb_build_object(
    'actionId', action_id::text,
    'subjectType', 'participant',
    'changedFields', v_changed_fields,
    'occurredAt', to_char(erased_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
end;
$$;

-- 8. Explicit least-privilege grants for all Phase 4 admin RPCs
alter function public.admin_list_platform_users(text, text, integer, integer) owner to postgres;
alter function public.admin_get_platform_user_detail(uuid) owner to postgres;
alter function public.admin_set_platform_user_status(uuid, public.platform_account_status, text) owner to postgres;
alter function public.admin_list_student_applications(text, text, integer, integer) owner to postgres;
alter function public.admin_get_student_application_detail(uuid) owner to postgres;
alter function public.admin_update_student_application_status(uuid, public.student_application_status, text, text) owner to postgres;
alter function public.admin_list_auth_sessions(uuid, integer, integer) owner to postgres;
alter function public.admin_revoke_auth_session(uuid, text) owner to postgres;
alter function public.admin_list_platform_activity(text, uuid, text, timestamptz, timestamptz, integer, integer) owner to postgres;

revoke all on function public.admin_list_platform_users(text, text, integer, integer) from public, anon, authenticated, service_role;
revoke all on function public.admin_get_platform_user_detail(uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_set_platform_user_status(uuid, public.platform_account_status, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_list_student_applications(text, text, integer, integer) from public, anon, authenticated, service_role;
revoke all on function public.admin_get_student_application_detail(uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_update_student_application_status(uuid, public.student_application_status, text, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_list_auth_sessions(uuid, integer, integer) from public, anon, authenticated, service_role;
revoke all on function public.admin_revoke_auth_session(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_list_platform_activity(text, uuid, text, timestamptz, timestamptz, integer, integer) from public, anon, authenticated, service_role;

grant execute on function public.admin_list_platform_users(text, text, integer, integer) to authenticated;
grant execute on function public.admin_get_platform_user_detail(uuid) to authenticated;
grant execute on function public.admin_set_platform_user_status(uuid, public.platform_account_status, text) to authenticated;
grant execute on function public.admin_list_student_applications(text, text, integer, integer) to authenticated;
grant execute on function public.admin_get_student_application_detail(uuid) to authenticated;
grant execute on function public.admin_update_student_application_status(uuid, public.student_application_status, text, text) to authenticated;
grant execute on function public.admin_list_auth_sessions(uuid, integer, integer) to authenticated;
grant execute on function public.admin_revoke_auth_session(uuid, text) to authenticated;
grant execute on function public.admin_list_platform_activity(text, uuid, text, timestamptz, timestamptz, integer, integer) to authenticated;

commit;
