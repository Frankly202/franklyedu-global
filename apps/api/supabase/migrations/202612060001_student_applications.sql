begin;

-- 1. Extend referral_audit_events entity_type constraint to support student_application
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
      'student_application'
    )
  );

-- 2. Eight-state application status enum (BD-1)
create type public.student_application_status as enum (
  'submitted',
  'under_review',
  'documents_requested',
  'submitted_to_university',
  'offer_received',
  'enrolled',
  'not_eligible',
  'withdrawn'
);

-- 3. Persistent student university application records
create table public.student_applications (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique check (
    reference ~ '^FE-APP-[0-9]{8}-[A-Z0-9]{6}$'
  ),
  user_id uuid not null references public.user_profiles (user_id) on delete restrict,
  destination_slug text not null check (length(trim(destination_slug)) between 2 and 80),
  university_slug text check (
    university_slug is null or length(trim(university_slug)) between 1 and 120
  ),
  course_slug text check (
    course_slug is null or length(trim(course_slug)) between 1 and 160
  ),
  university_name text check (
    university_name is null or length(trim(university_name)) between 1 and 200
  ),
  course_title text check (
    course_title is null or length(trim(course_title)) between 1 and 240
  ),
  study_level text not null check (
    study_level in ('bachelors', 'masters', 'phd', 'foundation', 'diploma')
  ),
  intake text not null check (length(trim(intake)) between 2 and 80),
  applicant_name text not null check (length(trim(applicant_name)) between 2 and 200),
  applicant_email text not null check (length(trim(applicant_email)) between 5 and 320),
  applicant_phone text not null check (length(trim(applicant_phone)) between 3 and 40),
  applicant_nationality text not null check (length(trim(applicant_nationality)) between 2 and 120),
  document_checklist jsonb not null default '{}'::jsonb check (
    jsonb_typeof(document_checklist) = 'object'
  ),
  applicant_notes text check (
    applicant_notes is null or length(trim(applicant_notes)) <= 2000
  ),
  advisor_note text check (
    advisor_note is null or length(trim(advisor_note)) <= 2000
  ),
  status public.student_application_status not null default 'submitted',
  locale text not null default 'en' check (locale in ('en', 'tr', 'fr', 'sw')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index student_applications_user_created_idx
  on public.student_applications (user_id, created_at desc);

create index student_applications_status_created_idx
  on public.student_applications (status, created_at desc);

-- BD-2: Prevent identical active duplicates while allowing multiple applications
-- across different university/course/intake combinations or after not_eligible/withdrawn.
create unique index student_applications_active_duplicate_idx
  on public.student_applications (
    user_id,
    lower(trim(destination_slug)),
    lower(coalesce(trim(university_slug), '')),
    lower(coalesce(trim(course_slug), '')),
    lower(trim(intake))
  )
  where status not in ('not_eligible', 'withdrawn');

-- 4. Immutable application status history ledger
create table public.student_application_status_history (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.student_applications (id) on delete cascade,
  from_status public.student_application_status,
  to_status public.student_application_status not null,
  actor_user_id uuid references auth.users (id) on delete set null,
  actor_role text not null check (actor_role in ('student', 'admin', 'system')),
  visible_note text check (
    visible_note is null or length(trim(visible_note)) <= 1000
  ),
  created_at timestamptz not null default now()
);

create index student_application_status_history_app_idx
  on public.student_application_status_history (application_id, created_at asc, id asc);

-- 5. Per-user idempotency key ledger for application submissions
create table public.student_application_idempotency (
  user_id uuid not null references public.user_profiles (user_id) on delete cascade,
  idempotency_key text not null check (length(trim(idempotency_key)) between 8 and 128),
  request_hash text not null check (length(trim(request_hash)) between 16 and 128),
  application_id uuid not null references public.student_applications (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

-- 6. Rolling 24-hour submission rate-limit ledger (BD-2: max 5 per 24h per account)
create table public.student_application_rate_limits (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.user_profiles (user_id) on delete cascade,
  submitted_at timestamptz not null default now()
);

create index student_application_rate_limits_user_submitted_idx
  on public.student_application_rate_limits (user_id, submitted_at desc);

-- 7. Least-privilege NOLOGIN role for future Phase 4 admin application mutations
do $$
begin
  create role platform_admin_applications_api nologin noinherit nocreatedb nocreaterole;
exception
  when duplicate_object then null;
end
$$;

-- 8. Controlled status transition matrix helper (BD-1)
create function public.is_valid_student_application_transition(
  p_from public.student_application_status,
  p_to public.student_application_status
)
returns boolean
language sql
immutable
as $$
  select case p_from
    when 'submitted' then p_to in ('under_review', 'documents_requested', 'not_eligible', 'withdrawn')
    when 'under_review' then p_to in ('documents_requested', 'submitted_to_university', 'not_eligible', 'withdrawn')
    when 'documents_requested' then p_to in ('under_review', 'submitted_to_university', 'not_eligible', 'withdrawn')
    when 'submitted_to_university' then p_to in ('offer_received', 'documents_requested', 'not_eligible', 'withdrawn')
    when 'offer_received' then p_to in ('enrolled', 'withdrawn')
    when 'enrolled' then false
    when 'not_eligible' then false
    when 'withdrawn' then false
    else false
  end;
$$;

alter function public.is_valid_student_application_transition(
  public.student_application_status,
  public.student_application_status
) owner to postgres;
revoke all on function public.is_valid_student_application_transition(
  public.student_application_status,
  public.student_application_status
) from public, anon, authenticated, service_role;
grant execute on function public.is_valid_student_application_transition(
  public.student_application_status,
  public.student_application_status
) to authenticated, referral_admin_read, platform_admin_applications_api;

-- 9. Atomic student application submission RPC (idempotent, rate-limited, duplicate-guarded)
create function public.submit_student_application(
  p_idempotency_key text,
  p_request_hash text,
  p_destination_slug text,
  p_university_slug text,
  p_course_slug text,
  p_university_name text,
  p_course_title text,
  p_study_level text,
  p_intake text,
  p_applicant_name text,
  p_applicant_phone text,
  p_applicant_nationality text,
  p_document_checklist jsonb default '{}'::jsonb,
  p_applicant_notes text default null,
  p_locale text default 'en'
)
returns table (
  id uuid,
  reference text,
  status public.student_application_status,
  created_at timestamptz,
  idempotent_replay boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_idempotency_key text := trim(coalesce(p_idempotency_key, ''));
  v_request_hash text := trim(coalesce(p_request_hash, ''));
  v_destination_slug text := lower(trim(coalesce(p_destination_slug, '')));
  v_university_slug text := nullif(lower(trim(coalesce(p_university_slug, ''))), '');
  v_course_slug text := nullif(lower(trim(coalesce(p_course_slug, ''))), '');
  v_university_name text := nullif(trim(coalesce(p_university_name, '')), '');
  v_course_title text := nullif(trim(coalesce(p_course_title, '')), '');
  v_study_level text := lower(trim(coalesce(p_study_level, '')));
  v_intake text := trim(coalesce(p_intake, ''));
  v_applicant_name text := trim(coalesce(p_applicant_name, ''));
  v_applicant_phone text := trim(coalesce(p_applicant_phone, ''));
  v_applicant_nationality text := trim(coalesce(p_applicant_nationality, ''));
  v_document_checklist jsonb := coalesce(p_document_checklist, '{}'::jsonb);
  v_applicant_notes text := nullif(trim(coalesce(p_applicant_notes, '')), '');
  v_locale text := lower(trim(coalesce(nullif(trim(coalesce(p_locale, '')), ''), 'en')));
  v_existing_idem record;
  v_existing_app record;
  v_recent_count integer;
  v_new_id uuid;
  v_new_reference text;
  v_new_created_at timestamptz;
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

  select lower(trim(u.email)), u.email_confirmed_at
  into v_email, v_email_confirmed_at
  from auth.users u
  where u.id = actor;

  if v_email is null or length(v_email) < 5 then
    raise exception using
      errcode = '42501',
      message = 'Account email is unavailable.';
  end if;

  if v_email_confirmed_at is null then
    raise exception using
      errcode = 'P1304',
      message = 'Verify your email address before submitting an application.';
  end if;

  if length(v_idempotency_key) not between 8 and 128
    or length(v_request_hash) not between 16 and 128
    or length(v_destination_slug) not between 2 and 80
    or (v_university_slug is not null and length(v_university_slug) > 120)
    or (v_course_slug is not null and length(v_course_slug) > 160)
    or (v_university_name is not null and length(v_university_name) > 200)
    or (v_course_title is not null and length(v_course_title) > 240)
    or v_study_level not in ('bachelors', 'masters', 'phd', 'foundation', 'diploma')
    or length(v_intake) not between 2 and 80
    or length(v_applicant_name) not between 2 and 200
    or length(v_applicant_phone) not between 3 and 40
    or length(v_applicant_nationality) not between 2 and 120
    or jsonb_typeof(v_document_checklist) <> 'object'
    or (v_applicant_notes is not null and length(v_applicant_notes) > 2000)
    or v_locale not in ('en', 'tr', 'fr', 'sw')
  then
    raise exception using
      errcode = '22023',
      message = 'Invalid application submission details.';
  end if;

  -- Serialize submissions per user to make idempotency, rate limit, and duplicate checks atomic
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('student-application-submit:' || actor::text, 0)
  );

  -- Ensure a user_profiles row exists and lazily fill any blank profile fields
  insert into public.user_profiles (
    user_id,
    full_name,
    phone,
    nationality,
    preferred_locale
  )
  values (
    actor,
    v_applicant_name,
    v_applicant_phone,
    v_applicant_nationality,
    v_locale
  )
  on conflict on constraint user_profiles_pkey do update
    set full_name = coalesce(public.user_profiles.full_name, excluded.full_name),
        phone = coalesce(public.user_profiles.phone, excluded.phone),
        nationality = coalesce(public.user_profiles.nationality, excluded.nationality),
        updated_at = now()
    where public.user_profiles.full_name is null
       or public.user_profiles.phone is null
       or public.user_profiles.nationality is null;

  -- Idempotency check
  select idem.request_hash, idem.application_id
  into v_existing_idem
  from public.student_application_idempotency idem
  where idem.user_id = actor
    and idem.idempotency_key = v_idempotency_key;

  if found then
    if v_existing_idem.request_hash <> v_request_hash then
      raise exception using
        errcode = 'P1303',
        message = 'This Idempotency-Key was already used with a different application payload.';
    end if;

    select app.id, app.reference, app.status, app.created_at
    into v_existing_app
    from public.student_applications app
    where app.id = v_existing_idem.application_id
      and app.user_id = actor;

    if found then
      return query
      select
        v_existing_app.id,
        v_existing_app.reference,
        v_existing_app.status,
        v_existing_app.created_at,
        true;
      return;
    end if;
  end if;

  -- Rolling 24-hour rate limit: max 5 submissions per 24h per account (BD-2)
  select count(*)::integer
  into v_recent_count
  from public.student_application_rate_limits rl
  where rl.user_id = actor
    and rl.submitted_at >= now() - interval '24 hours';

  if v_recent_count >= 5 then
    raise exception using
      errcode = 'P1302',
      message = 'You have reached the limit of 5 application submissions within 24 hours.';
  end if;

  -- Active duplicate prevention (BD-2)
  if exists (
    select 1
    from public.student_applications app
    where app.user_id = actor
      and lower(trim(app.destination_slug)) = v_destination_slug
      and lower(coalesce(trim(app.university_slug), '')) = coalesce(v_university_slug, '')
      and lower(coalesce(trim(app.course_slug), '')) = coalesce(v_course_slug, '')
      and lower(trim(app.intake)) = lower(v_intake)
      and app.status not in ('not_eligible', 'withdrawn')
  ) then
    raise exception using
      errcode = 'P1301',
      message = 'You already have an active application for this university, programme, and intake.';
  end if;

  -- Generate a human-readable unique reference: FE-APP-YYYYMMDD-XXXXXX
  loop
    v_new_reference :=
      'FE-APP-'
      || to_char(now() at time zone 'utc', 'YYYYMMDD')
      || '-'
      || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6));

    exit when not exists (
      select 1 from public.student_applications app where app.reference = v_new_reference
    );
  end loop;

  insert into public.student_applications (
    reference,
    user_id,
    destination_slug,
    university_slug,
    course_slug,
    university_name,
    course_title,
    study_level,
    intake,
    applicant_name,
    applicant_email,
    applicant_phone,
    applicant_nationality,
    document_checklist,
    applicant_notes,
    status,
    locale
  )
  values (
    v_new_reference,
    actor,
    v_destination_slug,
    v_university_slug,
    v_course_slug,
    v_university_name,
    v_course_title,
    v_study_level,
    v_intake,
    v_applicant_name,
    v_email,
    v_applicant_phone,
    v_applicant_nationality,
    v_document_checklist,
    v_applicant_notes,
    'submitted',
    v_locale
  )
  returning student_applications.id, student_applications.created_at
  into v_new_id, v_new_created_at;

  insert into public.student_application_status_history (
    application_id,
    from_status,
    to_status,
    actor_user_id,
    actor_role,
    visible_note
  )
  values (
    v_new_id,
    null,
    'submitted',
    actor,
    'student',
    'Application request received.'
  );

  insert into public.student_application_idempotency (
    user_id,
    idempotency_key,
    request_hash,
    application_id
  )
  values (
    actor,
    v_idempotency_key,
    v_request_hash,
    v_new_id
  );

  insert into public.student_application_rate_limits (user_id, submitted_at)
  values (actor, now());

  perform public.write_referral_audit_event(
    actor,
    'application.submitted',
    'student_application',
    v_new_id::text,
    jsonb_build_object(
      'reference', v_new_reference,
      'destination_slug', v_destination_slug,
      'university_slug', v_university_slug,
      'course_slug', v_course_slug,
      'study_level', v_study_level,
      'intake', v_intake,
      'locale', v_locale
    )
  );

  return query
  select
    v_new_id,
    v_new_reference,
    'submitted'::public.student_application_status,
    v_new_created_at,
    false;
end;
$$;

alter function public.submit_student_application(
  text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text, text
) owner to postgres;
revoke all on function public.submit_student_application(
  text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text, text
) from public, anon, authenticated, service_role;
grant execute on function public.submit_student_application(
  text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text, text
) to authenticated;

-- 10. Strict RLS and least-privilege table grants
alter table public.student_applications enable row level security;
alter table public.student_application_status_history enable row level security;
alter table public.student_application_idempotency enable row level security;
alter table public.student_application_rate_limits enable row level security;

revoke all on public.student_applications from public, anon, authenticated, service_role;
revoke all on public.student_application_status_history from public, anon, authenticated, service_role;
revoke all on public.student_application_idempotency from public, anon, authenticated, service_role;
revoke all on public.student_application_rate_limits from public, anon, authenticated, service_role;

grant select on public.student_applications to authenticated, referral_admin_read;
grant select on public.student_application_status_history to authenticated, referral_admin_read;

create policy student_applications_owner_select
  on public.student_applications for select to authenticated
  using (
    auth.uid() = user_id
    and public.referral_current_session_exists()
    and public.platform_account_is_active()
  );

create policy student_applications_admin_read
  on public.student_applications for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

create policy student_application_status_history_owner_select
  on public.student_application_status_history for select to authenticated
  using (
    public.referral_current_session_exists()
    and public.platform_account_is_active()
    and exists (
      select 1
      from public.student_applications app
      where app.id = application_id
        and app.user_id = auth.uid()
    )
  );

create policy student_application_status_history_admin_read
  on public.student_application_status_history for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

commit;
