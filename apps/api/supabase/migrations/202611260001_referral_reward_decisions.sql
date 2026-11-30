begin;

alter table public.referral_reward_qualifications
  add column approval_status text not null default 'pending'
  check (approval_status in ('pending', 'approved', 'rejected', 'legacy_unknown'));

create table public.referral_reward_decision_history (
  id bigint generated always as identity primary key,
  qualification_id uuid not null references public.referral_reward_qualifications (id) on delete restrict,
  stage text not null check (stage in ('eligibility', 'approval')),
  outcome text not null,
  rationale text not null check (length(btrim(rationale)) between 1 and 1000),
  actor_id uuid not null references auth.users (id) on delete restrict,
  decided_at timestamptz not null default now(),
  unique (qualification_id, stage),
  check ((stage = 'eligibility' and outcome in ('qualified', 'ineligible'))
    or (stage = 'approval' and outcome in ('approved', 'rejected')))
);
alter table public.referral_reward_decision_history enable row level security;
revoke all on public.referral_reward_decision_history from public, anon, authenticated, service_role;

create role referral_admin_reward_api nologin noinherit nocreatedb nocreaterole
  noreplication nobypassrls;
alter role referral_admin_reward_api set statement_timeout = '5s';
alter role referral_admin_reward_api set idle_in_transaction_session_timeout = '10s';
grant usage on schema public to referral_admin_reward_api;
grant execute on function public.referral_admin_read_allowed() to referral_admin_reward_api;

create function public.reject_reward_decision_history_mutation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  raise exception using errcode = '42501', message = 'Reward decision history is append-only.';
end;
$$;
alter function public.reject_reward_decision_history_mutation() owner to postgres;
revoke all on function public.reject_reward_decision_history_mutation()
  from public, anon, authenticated, service_role;
create trigger reward_decision_history_immutable
  before update or delete on public.referral_reward_decision_history
  for each row execute function public.reject_reward_decision_history_mutation();
create trigger reward_decision_history_no_truncate
  before truncate on public.referral_reward_decision_history
  for each statement execute function public.reject_reward_decision_history_mutation();

-- Preserve the prior trigger implementation for a guarded local rollback.
alter function public.enforce_reward_qualification() rename to enforce_reward_qualification_legacy;
drop trigger referral_reward_qualification_guard on public.referral_reward_qualifications;

update public.referral_reward_qualifications set approval_status = 'legacy_unknown'
  where decision <> 'pending'
    or exists (
      select 1 from public.referral_reward_payments p
      where p.qualification_id = referral_reward_qualifications.id
    );

create function public.enforce_reward_qualification()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.referral_id is distinct from new.referral_id
      or old.reward_amount is distinct from new.reward_amount
      or old.currency is distinct from new.currency
      or old.created_at is distinct from new.created_at
      or (old.decision is not distinct from new.decision
        and (old.reviewed_by is distinct from new.reviewed_by
          or old.reviewed_at is distinct from new.reviewed_at))
      or (old.decision <> 'pending' and old.decision is distinct from new.decision)
      or (old.approval_status <> 'pending'
        and old.approval_status is distinct from new.approval_status)
    then
      raise exception using errcode = '42501', message = 'Reward decision history cannot be rewritten.';
    end if;
  end if;

  if (tg_op = 'INSERT' and (new.decision <> 'pending' or new.approval_status <> 'pending'))
    or (tg_op = 'UPDATE' and (old.decision is distinct from new.decision
      or old.approval_status is distinct from new.approval_status))
  then
    if session_user <> 'referral_admin_reward_api'
      or not public.referral_admin_read_allowed()
      or auth.uid() is null
      or not exists (
        select 1 from public.referrals r
        where r.id = new.referral_id
          and r.referrer_id <> auth.uid()
          and r.registration_confirmation_status = 'confirmed'
      )
    then
      raise exception using errcode = '42501', message = 'Reward decision unavailable.';
    end if;
    if new.decision <> 'pending'
      and (new.reviewed_by is distinct from auth.uid() or new.reviewed_at is null)
      and (tg_op = 'INSERT' or old.decision is distinct from new.decision)
    then
      raise exception using errcode = '42501', message = 'Reward decision unavailable.';
    end if;
    if new.approval_status <> 'pending' and new.decision <> 'qualified' then
      raise exception using errcode = '22023', message = 'Reward is not eligible for approval.';
    end if;
  end if;
  return new;
end;
$$;
alter function public.enforce_reward_qualification() owner to postgres;
revoke all on function public.enforce_reward_qualification() from public, anon, authenticated, service_role;
create trigger referral_reward_qualification_guard
  before insert or update on public.referral_reward_qualifications
  for each row execute function public.enforce_reward_qualification();

create function public.guard_reward_payment_approval()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.referral_reward_qualifications q
    where q.id = new.qualification_id and q.decision = 'qualified'
      and q.approval_status = 'approved'
  ) then
    raise exception using errcode = '23514', message = 'Reward approval is required before payment.';
  end if;
  return new;
end;
$$;
alter function public.guard_reward_payment_approval() owner to postgres;
revoke all on function public.guard_reward_payment_approval() from public, anon, authenticated, service_role;
create trigger referral_reward_payment_approval_guard
  before insert on public.referral_reward_payments
  for each row execute function public.guard_reward_payment_approval();

create function public.referral_admin_reward_history(p_referral_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  referral public.referrals%rowtype;
  qualification public.referral_reward_qualifications%rowtype;
  history jsonb;
begin
  if session_user <> 'referral_admin_reward_api' or not public.referral_admin_read_allowed()
    or auth.uid() is null
  then
    raise exception using errcode = '42501', message = 'Reward decision unavailable.';
  end if;
  select * into referral from public.referrals
    where id = p_referral_id and referrer_id <> auth.uid();
  if not found then
    raise exception using errcode = '42501', message = 'Reward decision unavailable.';
  end if;
  select * into qualification from public.referral_reward_qualifications
    where referral_id = p_referral_id;
  if qualification.id is null then
    return jsonb_build_object('registrationConfirmed',
      referral.registration_confirmation_status = 'confirmed', 'qualification', null, 'items', '[]'::jsonb);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', h.id::text, 'stage', h.stage, 'outcome', h.outcome,
      'rationale', h.rationale, 'actorId', h.actor_id::text,
      'decidedAt', to_char(h.decided_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    ) order by h.id), '[]'::jsonb) into history
    from public.referral_reward_decision_history h where h.qualification_id = qualification.id;
  return jsonb_build_object(
    'registrationConfirmed', referral.registration_confirmation_status = 'confirmed',
    'qualification', jsonb_build_object('id', qualification.id::text,
      'decision', qualification.decision::text,
      'approvalStatus', qualification.approval_status,
      'amount', qualification.reward_amount::text, 'currency', qualification.currency,
      'paid', exists (select 1 from public.referral_reward_payments p
        where p.qualification_id = qualification.id)),
    'items', history
  );
end;
$$;
alter function public.referral_admin_reward_history(uuid) owner to postgres;
revoke all on function public.referral_admin_reward_history(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_reward_history(uuid) to referral_admin_reward_api;

create function public.referral_admin_reward_decide(
  p_referral_id uuid, p_stage text, p_outcome text, p_rationale text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  referral public.referrals%rowtype;
  qualification public.referral_reward_qualifications%rowtype;
begin
  if session_user <> 'referral_admin_reward_api' or not public.referral_admin_read_allowed()
    or auth.uid() is null
  then
    raise exception using errcode = '42501', message = 'Reward decision unavailable.';
  end if;
  if p_stage is null or p_outcome is null or p_rationale is null
    or length(btrim(p_rationale)) not between 1 and 1000
    or not ((p_stage = 'eligibility' and p_outcome in ('qualified', 'ineligible'))
      or (p_stage = 'approval' and p_outcome in ('approved', 'rejected')))
  then
    raise exception using errcode = '22023', message = 'Invalid reward decision.';
  end if;
  select * into referral from public.referrals where id = p_referral_id for update;
  if not found or referral.referrer_id = auth.uid() then
    raise exception using errcode = '42501', message = 'Reward decision unavailable.';
  end if;
  if referral.registration_confirmation_status <> 'confirmed' then
    raise exception using errcode = 'P1201', message = 'Successful registration must be confirmed.';
  end if;
  select * into qualification from public.referral_reward_qualifications
    where referral_id = p_referral_id for update;
  if p_stage = 'eligibility' then
    if found and qualification.decision <> 'pending' then
      raise exception using errcode = 'P1201', message = 'Reward eligibility already decided.';
    end if;
    if qualification.id is null then
      insert into public.referral_reward_qualifications
        (referral_id, decision, reviewed_by, reviewed_at)
      values (p_referral_id, p_outcome::public.referral_reward_decision, auth.uid(), now())
      returning * into qualification;
    else
      update public.referral_reward_qualifications
        set decision = p_outcome::public.referral_reward_decision,
          reviewed_by = auth.uid(), reviewed_at = now()
        where id = qualification.id returning * into qualification;
    end if;
  else
    if qualification.id is null or qualification.decision <> 'qualified'
      or qualification.approval_status <> 'pending'
    then
      raise exception using errcode = 'P1201', message = 'Reward approval is unavailable or already decided.';
    end if;
    update public.referral_reward_qualifications set approval_status = p_outcome
      where id = qualification.id returning * into qualification;
  end if;
  insert into public.referral_reward_decision_history
    (qualification_id, stage, outcome, rationale, actor_id)
    values (qualification.id, p_stage, p_outcome, btrim(p_rationale), auth.uid());
  insert into public.referral_audit_events (actor_user_id, event_type, entity_type, entity_id, changes)
    values (auth.uid(), 'reward.' || p_stage || '_recorded', 'reward_qualification',
      qualification.id::text, jsonb_build_object('outcome', p_outcome));
end;
$$;
alter function public.referral_admin_reward_decide(uuid, text, text, text) owner to postgres;
revoke all on function public.referral_admin_reward_decide(uuid, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_reward_decide(uuid, text, text, text)
  to referral_admin_reward_api;

commit;
