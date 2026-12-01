begin;

create table public.referral_programme_settings (
  id uuid primary key,
  kind text not null unique check (kind in ('student_reward', 'partner_commission')),
  amount numeric(6,2),
  currency text,
  revision bigint not null default 1 check (revision > 0),
  check (
    (kind = 'student_reward' and amount is not null and amount > 0 and currency is not null and currency = 'EUR')
    or (kind = 'partner_commission' and (
      (amount is null and currency is null)
      or (amount is not null and amount > 0 and currency is not null and currency in ('EUR', 'GBP'))
    ))
  )
);
alter table public.referral_programme_settings enable row level security;
revoke all on public.referral_programme_settings from public, anon, authenticated, service_role;

insert into public.referral_programme_settings (id, kind, amount, currency) values
  ('00000000-0000-4000-8000-000000000101', 'student_reward', 170.00, 'EUR'),
  ('00000000-0000-4000-8000-000000000102', 'partner_commission', null, null);

alter table public.referral_audit_events drop constraint referral_audit_events_entity_type_check;
alter table public.referral_audit_events add constraint referral_audit_events_entity_type_check
  check (entity_type in ('participant', 'referral', 'duplicate_review', 'reward_qualification',
    'reward_payment', 'programme_setting'));

create role referral_admin_settings_api nologin noinherit nocreatedb nocreaterole
  noreplication nobypassrls;
alter role referral_admin_settings_api set statement_timeout = '5s';
alter role referral_admin_settings_api set idle_in_transaction_session_timeout = '10s';

create function public.referral_admin_setting(p_kind text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'kind', s.kind, 'amount', s.amount::text, 'currency', s.currency,
    'revision', s.revision::text
  )
  from public.referral_programme_settings s
  where s.kind = p_kind and public.referral_admin_read_allowed();
$$;
alter function public.referral_admin_setting(text) owner to postgres;
revoke all on function public.referral_admin_setting(text) from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_setting(text) to referral_admin_read;

create function public.referral_admin_update_setting(
  p_kind text, p_amount numeric, p_currency text, p_revision bigint, p_approval_reference text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  previous public.referral_programme_settings%rowtype;
  updated public.referral_programme_settings%rowtype;
begin
  if session_user <> 'referral_admin_settings_api' or not public.referral_admin_read_allowed() then
    raise exception using errcode = '42501', message = 'Administrator settings access is unavailable.';
  end if;
  if p_kind not in ('student_reward', 'partner_commission')
    or p_kind is null or p_amount is null or p_amount <= 0 or p_amount > 9999.99
    or trunc(p_amount, 2) <> p_amount or p_revision is null or p_revision < 1
    or (p_kind = 'student_reward' and p_currency is distinct from 'EUR')
    or (p_kind = 'partner_commission' and (p_currency is null or p_currency not in ('EUR', 'GBP')))
    or p_approval_reference is null or p_approval_reference !~ '^[A-Za-z0-9._:/-]{1,64}$'
  then
    raise exception using errcode = '22023', message = 'Invalid programme setting.';
  end if;
  select * into previous from public.referral_programme_settings where kind = p_kind for update;
  if not found then
    raise exception using errcode = '55000', message = 'Programme setting is unavailable.';
  end if;
  if previous.revision <> p_revision then
    raise exception using errcode = 'P1201', message = 'Programme setting changed; reload it.';
  end if;
  if previous.amount = p_amount and previous.currency = p_currency then
    raise exception using errcode = '22023', message = 'Programme setting is unchanged.';
  end if;
  update public.referral_programme_settings
  set amount = p_amount, currency = p_currency, revision = revision + 1
  where id = previous.id returning * into updated;
  insert into public.referral_audit_events (actor_user_id, event_type, entity_type, entity_id, changes)
  values (
    auth.uid(), 'programme_setting.changed', 'programme_setting', updated.id::text,
    jsonb_build_object(
      'kind', p_kind,
      'previous', jsonb_build_object('amount', previous.amount::text, 'currency', previous.currency),
      'new', jsonb_build_object('amount', updated.amount::text, 'currency', updated.currency),
      'approval_reference', p_approval_reference
    )
  );
  return jsonb_build_object('kind', updated.kind, 'amount', updated.amount::text,
    'currency', updated.currency, 'revision', updated.revision::text);
end;
$$;
alter function public.referral_admin_update_setting(text, numeric, text, bigint, text) owner to postgres;
revoke all on function public.referral_admin_update_setting(text, numeric, text, bigint, text)
  from public, anon, authenticated, service_role;
grant usage on schema public to referral_admin_settings_api;
grant execute on function public.referral_admin_update_setting(text, numeric, text, bigint, text)
  to referral_admin_settings_api;

alter table public.referral_reward_qualifications
  drop constraint referral_reward_qualifications_reward_amount_check;
alter table public.referral_reward_qualifications
  add constraint referral_reward_qualifications_reward_amount_check check (reward_amount > 0);
alter table public.referral_reward_payments
  drop constraint referral_reward_payments_amount_check;
alter table public.referral_reward_payments
  add constraint referral_reward_payments_amount_check check (amount > 0);

create function public.snapshot_referral_reward_amount()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  select s.amount, s.currency into new.reward_amount, new.currency
  from public.referral_programme_settings s where s.kind = 'student_reward' for share;
  if not found then
    raise exception using errcode = '55000', message = 'Student reward setting is unavailable.';
  end if;
  return new;
end;
$$;
alter function public.snapshot_referral_reward_amount() owner to postgres;
revoke all on function public.snapshot_referral_reward_amount() from public, anon, authenticated, service_role;
create trigger referral_reward_amount_snapshot
  before insert on public.referral_reward_qualifications
  for each row execute function public.snapshot_referral_reward_amount();

create function public.snapshot_referral_payment_amount()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  select q.reward_amount, q.currency into new.amount, new.currency
  from public.referral_reward_qualifications q where q.id = new.qualification_id;
  if not found then
    raise exception using errcode = '23514', message = 'Reward qualification is unavailable.';
  end if;
  return new;
end;
$$;
alter function public.snapshot_referral_payment_amount() owner to postgres;
revoke all on function public.snapshot_referral_payment_amount() from public, anon, authenticated, service_role;
create trigger referral_payment_amount_snapshot
  before insert on public.referral_reward_payments
  for each row execute function public.snapshot_referral_payment_amount();

commit;
