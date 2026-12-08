begin;

-- 1. Safe LIKE pattern escaping helper for admin search filters (Low #4)
create function public.escape_like_pattern(p_input text)
returns text
language sql
immutable
as $$
  select replace(replace(replace(coalesce(p_input, ''), '\', '\\'), '%', '\%'), '_', '\_');
$$;

alter function public.escape_like_pattern(text) owner to postgres;
revoke all on function public.escape_like_pattern(text)
  from public, anon, authenticated, service_role;

-- 2. Admin-only internal advisor notes table (High #2: zero student/public access)
create table public.student_application_internal_notes (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.student_applications (id) on delete cascade,
  author_user_id uuid references auth.users (id) on delete set null,
  note text not null check (length(trim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index student_application_internal_notes_app_idx
  on public.student_application_internal_notes (application_id, created_at desc, id desc);

alter table public.student_application_internal_notes enable row level security;
revoke all on public.student_application_internal_notes
  from public, anon, authenticated, service_role;

-- 3. Admin RPC to add an internal-only advisor note (never exposed to students)
create function public.admin_add_student_application_internal_note(
  p_application_id uuid,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  v_app public.student_applications%rowtype;
  v_note text := trim(coalesce(p_note, ''));
  v_note_id bigint;
  v_created_at timestamptz;
begin
  if not public.platform_admin_caller_verified() then
    raise exception using
      errcode = '42501',
      message = 'Administrator authorization is required.';
  end if;

  if p_application_id is null or length(v_note) not between 1 and 2000 then
    raise exception using
      errcode = '22023',
      message = 'A valid application identifier and internal note (1-2000 chars) are required.';
  end if;

  select * into v_app
  from public.student_applications
  where id = p_application_id;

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

  insert into public.student_application_internal_notes (
    application_id,
    author_user_id,
    note
  )
  values (
    p_application_id,
    actor,
    v_note
  )
  returning id, created_at into v_note_id, v_created_at;

  perform public.write_referral_audit_event(
    actor,
    'application.internal_note_added',
    'student_application',
    p_application_id::text,
    jsonb_build_object(
      'reference', v_app.reference,
      'note_id', v_note_id
    )
  );

  return jsonb_build_object(
    'id', v_note_id,
    'applicationId', p_application_id,
    'authorUserId', actor,
    'note', v_note,
    'createdAt', v_created_at
  );
end;
$$;

alter function public.admin_add_student_application_internal_note(uuid, text) owner to postgres;
revoke all on function public.admin_add_student_application_internal_note(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_add_student_application_internal_note(uuid, text)
  to authenticated;

-- 4. Update admin_get_student_application_detail to include admin-only internalNotes
create or replace function public.admin_get_student_application_detail(p_application_id uuid)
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
    ), '[]'::jsonb),
    'internalNotes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', n.id,
          'authorUserId', n.author_user_id,
          'note', n.note,
          'createdAt', n.created_at
        )
        order by n.created_at desc, n.id desc
      )
      from public.student_application_internal_notes n
      where n.application_id = sa.id
    ), '[]'::jsonb)
  )
  into v_result
  from public.student_applications sa
  where sa.id = p_application_id;

  return v_result;
end;
$$;

-- 5. Escape LIKE wildcards in admin_list_platform_users and admin_list_student_applications (Low #4)
create or replace function public.admin_list_platform_users(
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
  v_search_raw text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_search text := case when v_search_raw is not null then public.escape_like_pattern(v_search_raw) else null end;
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
        or lower(coalesce(b.full_name, '')) like '%' || v_search || '%' escape '\'
        or lower(coalesce(b.email, '')) like '%' || v_search || '%' escape '\'
        or b.user_id::text like '%' || v_search || '%' escape '\'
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

create or replace function public.admin_list_student_applications(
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
  v_search_raw text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_search text := case when v_search_raw is not null then public.escape_like_pattern(v_search_raw) else null end;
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
        or lower(sa.reference) like '%' || v_search || '%' escape '\'
        or lower(sa.applicant_name) like '%' || v_search || '%' escape '\'
        or lower(sa.applicant_email) like '%' || v_search || '%' escape '\'
        or lower(coalesce(sa.university_name, '')) like '%' || v_search || '%' escape '\'
        or lower(coalesce(sa.course_title, '')) like '%' || v_search || '%' escape '\'
        or lower(sa.destination_slug) like '%' || v_search || '%' escape '\'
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

-- 6. High #1: Allow referral_privacy_request_verify_identity to verify ordinary platform users (user_profiles) OR referral_participants
create or replace function public.referral_privacy_request_verify_identity(
  p_case_number bigint,
  p_subject_type text,
  p_subject_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.referral_privacy_requests%rowtype;
begin
  perform public.referral_privacy_require_role('management');
  if p_subject_type is null
    or p_subject_type not in ('participant', 'referral')
    or p_subject_id is null
  then
    raise exception using errcode = '22023', message = 'Invalid verified subject.';
  end if;
  select * into request
  from public.referral_privacy_requests
  where case_number = p_case_number
  for update;
  if not found or request.status <> 'received'
    or request.identity_verified_at is not null
  then
    raise exception using errcode = 'P1201', message = 'Privacy request changed.';
  end if;
  if (
    p_subject_type = 'participant'
    and not (
      exists (
        select 1
        from public.referral_participants participant
        join auth.users account on account.id = participant.user_id
        where participant.user_id = p_subject_id
          and participant.privacy_erased_at is null
          and account.deleted_at is null
      )
      or exists (
        select 1
        from public.user_profiles profile
        join auth.users account on account.id = profile.user_id
        where profile.user_id = p_subject_id
          and profile.privacy_erased_at is null
          and account.deleted_at is null
      )
    )
  ) or (
    p_subject_type = 'referral'
    and not exists (
      select 1
      from public.referrals referral
      where referral.id = p_subject_id
        and referral.personal_data_erased_at is null
    )
  ) then
    raise exception using errcode = '22023', message = 'Invalid verified subject.';
  end if;

  update public.referral_privacy_requests
  set identity_verified_by = auth.uid(),
      identity_verified_at = clock_timestamp(),
      verified_subject_type = p_subject_type,
      verified_subject_id = p_subject_id,
      revision = revision + 1,
      updated_at = clock_timestamp()
  where case_number = p_case_number;

  insert into public.referral_privacy_request_history (
    case_number, event_type, previous_status, new_status,
    previous_assigned_admin_id, new_assigned_admin_id, actor_user_id
  ) values (
    p_case_number, 'identity_verified', request.status, request.status,
    request.assigned_admin_id, request.assigned_admin_id, auth.uid()
  );

  perform public.write_referral_audit_event(
    auth.uid(),
    'privacy.identity_verified',
    'privacy_request',
    p_case_number::text,
    jsonb_build_object(
      'case_number', p_case_number,
      'subject_type', p_subject_type
    )
  );
end;
$$;

-- 7. High #2: Extend referral_privacy_erase_participant to also redact advisor_note, admin visible_note, and delete internal_notes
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
  v_internal_notes_deleted integer := 0;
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

  perform 1
  from auth.users account
  where account.id = request.verified_subject_id
    and account.deleted_at is null
  for update of account;
  if not found then
    raise exception using errcode = 'P1201', message = 'Participant data changed or is unavailable.';
  end if;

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

  if v_has_participant then
    update public.referral_participants
    set privacy_erased_at = erased_at,
        updated_at = erased_at
    where user_id = request.verified_subject_id;
  end if;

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

  -- Redact all applicant PII AND advisor_note in student_applications while preserving structural history
  update public.student_applications
  set applicant_name = '[REDACTED]',
      applicant_email = 'redacted@erased.invalid',
      applicant_phone = '000',
      applicant_nationality = 'REDACTED',
      applicant_notes = null,
      advisor_note = null,
      updated_at = erased_at
  where user_id = request.verified_subject_id;
  get diagnostics v_apps_redacted = row_count;
  if v_apps_redacted > 0 then
    v_changed_fields := v_changed_fields || array[
      'student_applications.applicant_name',
      'student_applications.applicant_email',
      'student_applications.applicant_phone',
      'student_applications.applicant_nationality',
      'student_applications.applicant_notes',
      'student_applications.advisor_note'
    ];
  end if;

  -- Redact ALL visible_note entries (student and admin authored) while preserving status transitions
  update public.student_application_status_history h
  set visible_note = null
  from public.student_applications sa
  where h.application_id = sa.id
    and sa.user_id = request.verified_subject_id
    and h.visible_note is not null;
  get diagnostics v_history_redacted = row_count;
  if v_history_redacted > 0 then
    v_changed_fields := v_changed_fields || array['student_application_status_history.visible_note'];
  end if;

  -- Delete admin-only internal notes for the erased user's applications
  delete from public.student_application_internal_notes n
  using public.student_applications sa
  where n.application_id = sa.id
    and sa.user_id = request.verified_subject_id;
  get diagnostics v_internal_notes_deleted = row_count;
  if v_internal_notes_deleted > 0 then
    v_changed_fields := v_changed_fields || array['student_application_internal_notes'];
  end if;

  update public.platform_account_consents
  set withdrawn_at = erased_at
  where user_id = request.verified_subject_id
    and withdrawn_at is null;
  get diagnostics v_consents_withdrawn = row_count;
  if v_consents_withdrawn > 0 then
    v_changed_fields := v_changed_fields || array['platform_account_consents.withdrawn_at'];
  end if;

  delete from public.student_application_idempotency where user_id = request.verified_subject_id;
  delete from public.student_application_rate_limits where user_id = request.verified_subject_id;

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

-- 8. Medium #3: Enforce platform_account_is_active() across ALL legacy referral RLS policies & RPCs
create or replace function public.referral_current_participant_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() is not null
    and public.platform_account_is_active()
    and exists (
      select 1
      from public.referral_participants participant
      join auth.users account on account.id = participant.user_id
      where participant.user_id = auth.uid()
        and participant.privacy_erased_at is null
        and account.deleted_at is null
    );
$$;

drop policy if exists referral_participants_select_self on public.referral_participants;
create policy referral_participants_select_self
  on public.referral_participants for select to authenticated
  using (
    user_id = (select auth.uid())
    and privacy_erased_at is null
    and (select public.platform_account_is_active())
  );

create or replace function public.bootstrap_referral_participant()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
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

  if not exists (
    select 1
    from public.referral_participants participant
    where participant.user_id = actor
  ) then
    raise exception using
      errcode = 'P1201',
      message = 'Participant registration consent is required.';
  end if;

  return false;
end;
$$;

create or replace function public.enforce_referral_submission_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  attempt_count integer;
begin
  if actor is null then
    return new;
  end if;

  if not public.platform_account_is_active() then
    raise exception using
      errcode = '42501',
      message = 'This account is suspended or closed.';
  end if;

  if new.referrer_id is distinct from actor then
    raise exception using
      errcode = '42501',
      message = 'Referral attribution does not match the authenticated participant.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('referral-submission-rate:' || actor::text, 0)
  );

  insert into public.referral_submission_rate_limits as current_limit (
    participant_id,
    window_started_at,
    submission_count
  )
  values (actor, now(), 1)
  on conflict (participant_id) do update
  set window_started_at = case
        when current_limit.window_started_at <= now() - interval '15 minutes'
          then now()
        else current_limit.window_started_at
      end,
      submission_count = case
        when current_limit.window_started_at <= now() - interval '15 minutes'
          then 1
        else least(current_limit.submission_count + 1, 6)
      end
  returning submission_count into attempt_count;

  if attempt_count > 5 then
    raise exception using
      errcode = 'P1104',
      message = 'Participant referral submission rate limit exceeded.';
  end if;

  return new;
end;
$$;

commit;
