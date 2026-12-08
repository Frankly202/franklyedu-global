begin;

-- Drop newly introduced Phase 4 hardening RPC, table, and helper
drop function if exists public.admin_add_student_application_internal_note(uuid, text);
drop table if exists public.student_application_internal_notes;

-- Restore admin_list_platform_users and admin_list_student_applications without escape_like_pattern dependency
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
  v_search text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_status text := nullif(lower(trim(coalesce(p_status, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not public.platform_admin_caller_verified() then
    raise exception using errcode = '42501', message = 'Administrator authorization is required.';
  end if;
  if v_status is not null and v_status not in ('active', 'suspended', 'erased') then
    raise exception using errcode = '22023', message = 'Invalid account status filter.';
  end if;
  return query
  with base as (
    select u.id as user_id, up.full_name, u.email::text as email, up.phone, up.nationality,
      coalesce(up.preferred_locale, 'en') as preferred_locale,
      case when up.privacy_erased_at is not null or rp.privacy_erased_at is not null or u.deleted_at is not null then 'erased'
        else coalesce(up.account_status::text, 'active') end as account_status,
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
    select b.* from base b
    where (v_status is null or b.account_status = v_status)
      and (v_search is null or lower(coalesce(b.full_name, '')) like '%' || v_search || '%'
        or lower(coalesce(b.email, '')) like '%' || v_search || '%'
        or b.user_id::text like '%' || v_search || '%')
  )
  select f.user_id, f.full_name, f.email, f.phone, f.nationality, f.preferred_locale,
    f.account_status, f.email_verified, f.referral_enrolled, f.referral_role,
    f.application_count, f.privacy_erased_at, f.created_at, f.updated_at,
    count(*) over ()::bigint as total_count
  from filtered f order by f.created_at desc, f.user_id desc limit v_limit offset v_offset;
end;
$$;

create or replace function public.admin_list_student_applications(
  p_status text default null,
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid, reference text, user_id uuid, destination_slug text, university_slug text,
  course_slug text, university_name text, course_title text, study_level text, intake text,
  applicant_name text, applicant_email text, status public.student_application_status,
  advisor_note text, locale text, created_at timestamptz, updated_at timestamptz, total_count bigint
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
    raise exception using errcode = '42501', message = 'Administrator authorization is required.';
  end if;
  return query
  with filtered as (
    select sa.* from public.student_applications sa
    where (v_status is null or sa.status::text = v_status)
      and (v_search is null or lower(sa.reference) like '%' || v_search || '%'
        or lower(sa.applicant_name) like '%' || v_search || '%'
        or lower(sa.applicant_email) like '%' || v_search || '%'
        or lower(coalesce(sa.university_name, '')) like '%' || v_search || '%'
        or lower(coalesce(sa.course_title, '')) like '%' || v_search || '%'
        or lower(sa.destination_slug) like '%' || v_search || '%')
  )
  select f.id, f.reference, f.user_id, f.destination_slug, f.university_slug, f.course_slug,
    f.university_name, f.course_title, f.study_level, f.intake, f.applicant_name, f.applicant_email,
    f.status, f.advisor_note, f.locale, f.created_at, f.updated_at, count(*) over ()::bigint as total_count
  from filtered f order by f.created_at desc, f.id desc limit v_limit offset v_offset;
end;
$$;

drop function if exists public.escape_like_pattern(text);

commit;
