begin;

-- 1. Account status enum for unified platform accounts
create type public.platform_account_status as enum ('active', 'suspended');

-- 2. Unified platform user profile table (decoupled from referral_participants)
create table public.user_profiles (
  user_id uuid primary key references auth.users (id) on delete restrict,
  full_name text check (
    full_name is null or length(trim(full_name)) between 1 and 200
  ),
  phone text check (
    phone is null or length(trim(phone)) between 3 and 40
  ),
  nationality text check (
    nationality is null or length(trim(nationality)) between 2 and 120
  ),
  preferred_locale text not null default 'en' check (
    preferred_locale in ('en', 'tr', 'fr', 'sw')
  ),
  account_status public.platform_account_status not null default 'active',
  privacy_erased_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_profiles_status_created_idx
  on public.user_profiles (account_status, created_at desc);

-- 3. Versioned localized registration privacy policies for platform accounts
create table public.platform_account_policies (
  id bigint generated always as identity primary key,
  policy_version text not null check (length(trim(policy_version)) between 1 and 80),
  locale text not null check (locale in ('en', 'tr', 'fr', 'sw')),
  notice_text text not null check (length(trim(notice_text)) between 20 and 4000),
  consent_text text not null check (length(trim(consent_text)) between 10 and 1000),
  approval_status text not null default 'draft' check (approval_status in ('draft', 'approved')),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (policy_version, locale),
  constraint platform_account_policies_active_requires_approved
    check (not is_active or approval_status = 'approved')
);

create unique index platform_account_policies_active_locale_idx
  on public.platform_account_policies (locale)
  where is_active;

-- Seed approved platform account privacy notices (aligned across EN/TR/FR/SW).
-- Any future draft policy remains blocked from activation by the CHECK constraint above.
insert into public.platform_account_policies (
  policy_version,
  locale,
  notice_text,
  consent_text,
  approval_status,
  is_active
)
values
  (
    'platform-account-v1.0',
    'en',
    'Creating a FranklyEdu Global account lets you manage your student profile, submit and track university application requests, and optionally join the Student Referral Programme later. We process your account and application details to provide study guidance, application support, account security, service operations, and legal or compliance obligations. You may request access to, correction of, or erasure of your personal data at any time.',
    'I have read the FranklyEdu Global privacy notice and consent to creating my student platform account.',
    'approved',
    true
  ),
  (
    'platform-account-v1.0',
    'tr',
    'FranklyEdu Global hesabı oluşturarak öğrenci profilinizi yönetebilir, üniversite başvuru taleplerinizi gönderip takip edebilir ve dilerseniz daha sonra Öğrenci Tavsiye Programına katılabilirsiniz. Hesap ve başvuru bilgilerinizi eğitim danışmanlığı, başvuru desteği, hesap güvenliği, hizmet operasyonları ve yasal veya uyum yükümlülükleri kapsamında işleriz. Kişisel verilerinize erişim, düzeltme veya silme talebinde her zaman bulunabilirsiniz.',
    'FranklyEdu Global gizlilik bildirimini okudum ve öğrenci platformu hesabımın oluşturulmasına onay veriyorum.',
    'approved',
    true
  ),
  (
    'platform-account-v1.0',
    'fr',
    'La création d’un compte FranklyEdu Global vous permet de gérer votre profil étudiant, de soumettre et suivre vos demandes de candidature universitaire, et de rejoindre ultérieurement le Programme de Parrainage Étudiant si vous le souhaitez. Nous traitons les informations de votre compte et de vos candidatures pour fournir un accompagnement aux études, un suivi de candidature, la sécurité du compte, l’exploitation du service ainsi que le respect de nos obligations légales et réglementaires. Vous pouvez demander à tout moment l’accès, la rectification ou l’effacement de vos données personnelles.',
    'J’ai lu la notice de confidentialité de FranklyEdu Global et je consens à la création de mon compte étudiant.',
    'approved',
    true
  ),
  (
    'platform-account-v1.0',
    'sw',
    'Kufungua akaunti ya FranklyEdu Global hukuruhusu kusimamia wasifu wako wa mwanafunzi, kuwasilisha na kufuatilia maombi ya vyuo vikuu, na ukipenda kujiunga na Mpango wa Rufaa wa Wanafunzi baadaye. Tunachakata taarifa za akaunti yako na maombi yako ili kutoa ushauri wa masomo, msaada wa maombi, usalama wa akaunti, uendeshaji wa huduma, na kutimiza wajibu wa kisheria au utiifu. Unaweza kuomba kufikia, kusahihisha, au kufuta data yako binafsi wakati wowote.',
    'Nimesoma taarifa ya faragha ya FranklyEdu Global na ninakubali kufungua akaunti yangu ya mwanafunzi.',
    'approved',
    true
  );

-- 4. Immutable platform account registration consent ledger
create table public.platform_account_consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.user_profiles (user_id) on delete restrict,
  consent_type text not null check (consent_type in ('platform_privacy_notice')),
  policy_version text not null check (length(trim(policy_version)) between 1 and 80),
  locale text not null check (locale in ('en', 'tr', 'fr', 'sw')),
  consented_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create index platform_account_consents_user_idx
  on public.platform_account_consents (user_id, consented_at desc);

-- 5. Least-privilege NOLOGIN role for future admin user-status operations
do $$
begin
  create role platform_admin_users_api nologin noinherit nocreatedb nocreaterole;
exception
  when duplicate_object then null;
end
$$;

-- 6. Helper: fail closed if the authenticated user's platform account is suspended or erased
create function public.platform_account_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() is not null
    and not exists (
      select 1
      from public.user_profiles profile
      where profile.user_id = auth.uid()
        and (profile.account_status <> 'active' or profile.privacy_erased_at is not null)
    );
$$;

alter function public.platform_account_is_active() owner to postgres;
revoke all on function public.platform_account_is_active()
  from public, anon, authenticated, service_role;
grant execute on function public.platform_account_is_active()
  to authenticated;

-- 7. Narrow policy read function (anon + authenticated; no direct table SELECT)
create function public.get_active_platform_account_policy(p_locale text)
returns table (policy_version text, notice_text text, consent_text text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_locale is null or p_locale not in ('en', 'tr', 'fr', 'sw') then
    raise exception using
      errcode = '22023',
      message = 'A supported locale is required.';
  end if;

  return query
  select policy.policy_version, policy.notice_text, policy.consent_text
  from public.platform_account_policies policy
  where policy.locale = p_locale
    and policy.is_active
    and policy.approval_status = 'approved';
end;
$$;

alter function public.get_active_platform_account_policy(text) owner to postgres;
revoke all on function public.get_active_platform_account_policy(text)
  from public, anon, authenticated, service_role;
grant execute on function public.get_active_platform_account_policy(text)
  to anon, authenticated;

-- 8. Atomic platform account registration + consent (does NOT enrol in referral_participants)
create function public.register_platform_account(
  p_locale text,
  p_policy_version text,
  p_consent_accepted boolean,
  p_full_name text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  active_policy_version text;
  existing_status public.platform_account_status;
  existing_erased_at timestamptz;
  trimmed_name text := nullif(trim(coalesce(p_full_name, '')), '');
  profile_created boolean := false;
  consent_inserted boolean := false;
begin
  if actor is null or not public.referral_current_session_exists() then
    raise exception using
      errcode = '42501',
      message = 'An active authenticated session is required.';
  end if;

  if p_locale is null
    or p_locale not in ('en', 'tr', 'fr', 'sw')
    or p_policy_version is null
    or length(trim(p_policy_version)) not between 1 and 80
    or p_consent_accepted is distinct from true
    or (trimmed_name is not null and length(trimmed_name) > 200)
  then
    raise exception using
      errcode = '22023',
      message = 'A valid registration and explicit consent are required.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('platform-account-registration:' || actor::text, 0)
  );

  select policy.policy_version
  into active_policy_version
  from public.platform_account_policies policy
  where policy.locale = p_locale
    and policy.is_active
    and policy.approval_status = 'approved'
  for share;

  if active_policy_version is null
    or active_policy_version is distinct from p_policy_version
  then
    raise exception using
      errcode = 'P1202',
      message = 'The registration policy changed or is unavailable.';
  end if;

  select profile.account_status, profile.privacy_erased_at
  into existing_status, existing_erased_at
  from public.user_profiles profile
  where profile.user_id = actor
  for update;

  if existing_status = 'suspended' or existing_erased_at is not null then
    raise exception using
      errcode = '42501',
      message = 'This account is not permitted to register.';
  end if;

  insert into public.user_profiles (user_id, full_name, preferred_locale)
  values (actor, trimmed_name, p_locale)
  on conflict (user_id) do nothing
  returning true into profile_created;

  if not profile_created and trimmed_name is not null then
    update public.user_profiles
    set full_name = coalesce(full_name, trimmed_name),
        updated_at = now()
    where user_id = actor;
  end if;

  if not exists (
    select 1
    from public.platform_account_consents consent
    where consent.user_id = actor
      and consent.consent_type = 'platform_privacy_notice'
      and consent.policy_version = active_policy_version
      and consent.locale = p_locale
      and consent.withdrawn_at is null
  ) then
    insert into public.platform_account_consents (
      user_id,
      consent_type,
      policy_version,
      locale
    )
    values (
      actor,
      'platform_privacy_notice',
      active_policy_version,
      p_locale
    );
    consent_inserted := true;
  end if;

  if coalesce(profile_created, false) or consent_inserted then
    perform public.write_referral_audit_event(
      actor,
      'platform.account_registered',
      'participant',
      actor::text,
      jsonb_build_object(
        'profile_created', coalesce(profile_created, false),
        'policy_version', active_policy_version,
        'locale', p_locale
      )
    );
  end if;

  return true;
end;
$$;

alter function public.register_platform_account(text, text, boolean, text) owner to postgres;
revoke all on function public.register_platform_account(text, text, boolean, text)
  from public, anon, authenticated, service_role;
grant execute on function public.register_platform_account(text, text, boolean, text)
  to authenticated;

-- 9. Self-service profile upsert (never allows modifying account_status or privacy_erased_at)
create function public.upsert_my_user_profile(
  p_full_name text default null,
  p_phone text default null,
  p_nationality text default null,
  p_preferred_locale text default null
)
returns table (
  user_id uuid,
  full_name text,
  phone text,
  nationality text,
  preferred_locale text,
  account_status public.platform_account_status,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  v_full_name text := nullif(trim(coalesce(p_full_name, '')), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_nationality text := nullif(trim(coalesce(p_nationality, '')), '');
  v_locale text := coalesce(nullif(trim(coalesce(p_preferred_locale, '')), ''), 'en');
  existing_status public.platform_account_status;
  existing_erased_at timestamptz;
begin
  if actor is null or not public.referral_current_session_exists() then
    raise exception using
      errcode = '42501',
      message = 'An active authenticated session is required.';
  end if;

  if v_locale not in ('en', 'tr', 'fr', 'sw')
    or (v_full_name is not null and length(v_full_name) > 200)
    or (v_phone is not null and length(v_phone) not between 3 and 40)
    or (v_nationality is not null and length(v_nationality) not between 2 and 120)
  then
    raise exception using
      errcode = '22023',
      message = 'Invalid profile details.';
  end if;

  select profile.account_status, profile.privacy_erased_at
  into existing_status, existing_erased_at
  from public.user_profiles profile
  where profile.user_id = actor
  for update;

  if existing_status = 'suspended' or existing_erased_at is not null then
    raise exception using
      errcode = '42501',
      message = 'This account is suspended or closed.';
  end if;

  insert into public.user_profiles (
    user_id,
    full_name,
    phone,
    nationality,
    preferred_locale
  )
  values (
    actor,
    v_full_name,
    v_phone,
    v_nationality,
    v_locale
  )
  on conflict on constraint user_profiles_pkey do update
    set full_name = excluded.full_name,
        phone = excluded.phone,
        nationality = excluded.nationality,
        preferred_locale = excluded.preferred_locale,
        updated_at = now();

  perform public.write_referral_audit_event(
    actor,
    'platform.profile_updated',
    'participant',
    actor::text,
    jsonb_build_object('preferred_locale', v_locale)
  );

  return query
  select
    p.user_id,
    p.full_name,
    p.phone,
    p.nationality,
    p.preferred_locale,
    p.account_status,
    p.created_at,
    p.updated_at
  from public.user_profiles p
  where p.user_id = actor;
end;
$$;

alter function public.upsert_my_user_profile(text, text, text, text) owner to postgres;
revoke all on function public.upsert_my_user_profile(text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.upsert_my_user_profile(text, text, text, text)
  to authenticated;

-- 10. Strict RLS and least-privilege table grants
alter table public.user_profiles enable row level security;
alter table public.platform_account_policies enable row level security;
alter table public.platform_account_consents enable row level security;

revoke all on public.user_profiles from public, anon, authenticated;
revoke all on public.platform_account_policies from public, anon, authenticated;
revoke all on public.platform_account_consents from public, anon, authenticated;

grant select on public.user_profiles to authenticated, referral_admin_read;
grant select on public.platform_account_consents to authenticated, referral_admin_read;
grant select on public.platform_account_policies to referral_admin_read;

create policy user_profiles_owner_select
  on public.user_profiles for select to authenticated
  using (
    auth.uid() = user_id
    and public.referral_current_session_exists()
    and account_status = 'active'
    and privacy_erased_at is null
  );

create policy user_profiles_admin_read
  on public.user_profiles for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

create policy platform_account_consents_owner_select
  on public.platform_account_consents for select to authenticated
  using (
    auth.uid() = user_id
    and public.referral_current_session_exists()
  );

create policy platform_account_consents_admin_read
  on public.platform_account_consents for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

create policy platform_account_policies_admin_read
  on public.platform_account_policies for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

-- 11. Safe, idempotent backfill for all existing referral_participants
insert into public.user_profiles (user_id, privacy_erased_at, created_at, updated_at)
select rp.user_id, rp.privacy_erased_at, rp.created_at, rp.updated_at
from public.referral_participants rp
on conflict (user_id) do nothing;

commit;
