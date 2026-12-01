create function public.get_active_referral_registration_policy(p_locale text)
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
  from public.referral_submission_policies policy
  where policy.locale = p_locale and policy.is_active;
end;
$$;

alter function public.get_active_referral_registration_policy(text) owner to postgres;
revoke all on function public.get_active_referral_registration_policy(text)
  from public, authenticated, service_role;
grant execute on function public.get_active_referral_registration_policy(text)
  to anon;

create function public.register_referral_participant(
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

alter function public.register_referral_participant(text, text, boolean)
  owner to postgres;
revoke all on function public.register_referral_participant(text, text, boolean)
  from public, anon, service_role;
grant execute on function public.register_referral_participant(text, text, boolean)
  to authenticated;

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

alter function public.bootstrap_referral_participant() owner to postgres;
revoke all on function public.bootstrap_referral_participant()
  from public, anon, service_role;
grant execute on function public.bootstrap_referral_participant() to authenticated;
