-- Guarded rollback for the local privacy-request migration.
begin;

do $$
begin
  if exists (select 1 from public.referral_privacy_requests)
    or exists (select 1 from public.referral_privacy_admin_assignments)
    or exists (
      select 1
      from public.referral_audit_events
      where event_type like 'privacy.%'
        or entity_type in ('privacy_request', 'privacy_data_action')
    )
  then
    raise exception 'Cannot roll back privacy request or erasure history.';
  end if;
end;
$$;

drop trigger referral_privacy_admin_assignment_guard
  on public.referral_privacy_admin_assignments;
drop trigger referral_privacy_request_history_immutable
  on public.referral_privacy_request_history;
drop trigger referral_privacy_request_history_truncate_immutable
  on public.referral_privacy_request_history;
drop trigger referral_privacy_data_actions_immutable
  on public.referral_privacy_data_actions;
drop trigger referral_privacy_data_actions_truncate_immutable
  on public.referral_privacy_data_actions;

drop function public.referral_privacy_erase_participant(bigint);
drop function public.referral_privacy_erase_referral(bigint);
drop function public.referral_privacy_request_update(bigint, bigint, text, uuid, text);
drop function public.referral_privacy_request_verify_identity(bigint, text, uuid);
drop function public.referral_privacy_request_history(bigint);
drop function public.referral_privacy_request_list(bigint, integer);
drop function public.referral_privacy_request_create(text);
drop function public.referral_privacy_require_role(text);
drop function public.referral_privacy_current_roles();

drop policy referral_reward_payments_select_owner on public.referral_reward_payments;
create policy referral_reward_payments_select_owner
  on public.referral_reward_payments for select to authenticated
  using (
    exists (
      select 1
      from public.referral_reward_qualifications qualification
      join public.referrals referral on referral.id = qualification.referral_id
      where qualification.id = qualification_id and referral.referrer_id = (select auth.uid())
    )
  );

drop policy referral_reward_qualifications_select_owner on public.referral_reward_qualifications;
create policy referral_reward_qualifications_select_owner
  on public.referral_reward_qualifications for select to authenticated
  using (
    exists (
      select 1
      from public.referrals referral
      where referral.id = referral_id and referral.referrer_id = (select auth.uid())
    )
  );

drop policy referral_consents_select_owner on public.referral_consents;
create policy referral_consents_select_owner
  on public.referral_consents for select to authenticated
  using (
    exists (
      select 1
      from public.referrals referral
      where referral.id = referral_id and referral.referrer_id = (select auth.uid())
    )
  );

drop policy participant_consents_select_owner on public.participant_consents;
create policy participant_consents_select_owner
  on public.participant_consents for select to authenticated
  using (participant_id = (select auth.uid()));

drop policy referral_status_history_select_owner on public.referral_status_history;
create policy referral_status_history_select_owner
  on public.referral_status_history for select to authenticated
  using (
    exists (
      select 1
      from public.referrals referral
      where referral.id = referral_id and referral.referrer_id = (select auth.uid())
    )
  );

drop policy referrals_select_owner on public.referrals;
create policy referrals_select_owner
  on public.referrals for select to authenticated
  using (referrer_id = (select auth.uid()));

drop policy referral_participants_select_self on public.referral_participants;
create policy referral_participants_select_self
  on public.referral_participants for select to authenticated
  using (user_id = (select auth.uid()));

drop function public.referral_current_participant_active();
drop function public.validate_referral_privacy_admin_assignment();
drop function public.reject_referral_privacy_history_mutation();

create or replace function public.get_active_referral_submission_policy(p_locale text)
returns table (policy_version text, notice_text text, consent_text text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or p_locale not in ('en', 'tr', 'fr', 'sw') then
    raise exception using
      errcode = '42501',
      message = 'An authenticated participant is required.';
  end if;
  if not exists (
    select 1
    from public.referral_participants participant
    where participant.user_id = actor
  ) then
    raise exception using
      errcode = '42501',
      message = 'An authenticated participant is required.';
  end if;
  return query
  select policy.policy_version, policy.notice_text, policy.consent_text
  from public.referral_submission_policies policy
  where policy.locale = p_locale and policy.is_active;
end;
$$;

create or replace function public.audit_referral_creation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from new.referrer_id then
    raise exception using
      errcode = '42501',
      message = 'Referral actor must match the authenticated referrer.';
  end if;
  perform public.write_referral_audit_event(
    auth.uid(),
    'referral.created',
    'referral',
    new.id::text,
    jsonb_build_object('admission_status', new.admission_status)
  );
  return new;
end;
$$;

create or replace function public.audit_participant_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from new.participant_id then
    raise exception using
      errcode = '42501',
      message = 'Consent actor must match the authenticated participant.';
  end if;
  if tg_op = 'INSERT' then
    perform public.write_referral_audit_event(
      auth.uid(),
      'participant.consent_recorded',
      'participant',
      new.participant_id::text,
      jsonb_build_object(
        'consent_type', new.consent_type,
        'policy_version', new.policy_version,
        'locale', new.locale
      )
    );
  else
    if old.withdrawn_at is not null
      or new.withdrawn_at is null
      or old.participant_id is distinct from new.participant_id
      or old.consent_type is distinct from new.consent_type
      or old.policy_version is distinct from new.policy_version
      or old.locale is distinct from new.locale
      or old.consented_at is distinct from new.consented_at
    then
      raise exception using
        errcode = '42501',
        message = 'Consent records may only be withdrawn once by their participant.';
    end if;
    perform public.write_referral_audit_event(
      auth.uid(),
      'participant.consent_withdrawn',
      'participant',
      new.participant_id::text,
      jsonb_build_object('consent_type', new.consent_type, 'withdrawn_at', new.withdrawn_at)
    );
  end if;
  return new;
end;
$$;

create or replace function public.audit_referral_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from new.consented_by then
    raise exception using
      errcode = '42501',
      message = 'Consent actor must match the authenticated participant.';
  end if;
  perform public.write_referral_audit_event(
    auth.uid(),
    'referral.consent_recorded',
    'referral',
    new.referral_id::text,
    jsonb_build_object(
      'consent_type', new.consent_type,
      'policy_version', new.policy_version,
      'locale', new.locale
    )
  );
  return new;
end;
$$;

alter table public.referral_audit_events
  drop constraint referral_audit_events_entity_type_check;
alter table public.referral_audit_events
  add constraint referral_audit_events_entity_type_check check (
    entity_type in (
      'participant',
      'referral',
      'duplicate_review',
      'reward_qualification',
      'reward_payment'
    )
  );

drop table public.referral_privacy_data_actions;
drop table public.referral_privacy_request_history;
drop table public.referral_privacy_requests;
drop table public.referral_privacy_admin_assignments;
alter table public.referrals drop column personal_data_erased_at;
alter table public.referral_participants drop column privacy_erased_at;
revoke usage on schema public from referral_privacy_requests_api;
drop role referral_privacy_requests_api;

commit;
