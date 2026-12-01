begin;

create type public.referral_manual_confirmation_status as enum (
  'unconfirmed',
  'confirmed'
);

alter table public.referrals
  add column admission_confirmation_status
    public.referral_manual_confirmation_status not null default 'unconfirmed',
  add column registration_confirmation_status
    public.referral_manual_confirmation_status not null default 'unconfirmed';

create table public.referral_manual_verification_history (
  id bigint generated always as identity primary key,
  referral_id uuid not null references public.referrals (id) on delete restrict,
  confirmation_type text not null check (
    confirmation_type in ('admission', 'successful_registration')
  ),
  confirmed_by uuid not null references auth.users (id) on delete restrict,
  confirmed_at timestamptz not null default now(),
  unique (referral_id, confirmation_type)
);

create index referral_manual_verification_history_referral_idx
  on public.referral_manual_verification_history (referral_id, id);

alter table public.referral_manual_verification_history enable row level security;
revoke all on public.referral_manual_verification_history
  from public, anon, authenticated, service_role;
revoke insert, update, delete, truncate on public.referral_manual_verification_history
  from service_role;

create role referral_admin_verification_api nologin noinherit nocreatedb nocreaterole
  noreplication nobypassrls;
alter role referral_admin_verification_api set statement_timeout = '5s';
alter role referral_admin_verification_api set idle_in_transaction_session_timeout = '10s';
grant usage on schema public to referral_admin_verification_api;
grant execute on function public.referral_admin_read_allowed()
  to referral_admin_verification_api;

create function public.reject_referral_manual_verification_history_mutation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  raise exception using
    errcode = '42501',
    message = 'Manual verification history is append-only.';
end;
$$;
alter function public.reject_referral_manual_verification_history_mutation() owner to postgres;
revoke all on function public.reject_referral_manual_verification_history_mutation()
  from public, anon, authenticated, service_role;
create trigger referral_manual_verification_history_row_immutable
  before update or delete on public.referral_manual_verification_history
  for each row execute function public.reject_referral_manual_verification_history_mutation();
create trigger referral_manual_verification_history_truncate_immutable
  before truncate on public.referral_manual_verification_history
  for each statement execute function public.reject_referral_manual_verification_history_mutation();

create function public.guard_referral_manual_confirmation()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  changed_count integer := 0;
begin
  if session_user <> 'referral_admin_verification_api'
    or not public.referral_admin_read_allowed()
    or auth.uid() is null
    or new.referrer_id = auth.uid()
  then
    raise exception using
      errcode = '42501',
      message = 'Manual verification unavailable.';
  end if;

  if old.admission_confirmation_status is distinct from new.admission_confirmation_status then
    changed_count := changed_count + 1;
    if old.admission_confirmation_status <> 'unconfirmed'
      or new.admission_confirmation_status <> 'confirmed'
    then
      raise exception using
        errcode = '42501',
        message = 'Manual verification transition unavailable.';
    end if;
  end if;

  if old.registration_confirmation_status is distinct from new.registration_confirmation_status then
    changed_count := changed_count + 1;
    if old.registration_confirmation_status <> 'unconfirmed'
      or new.registration_confirmation_status <> 'confirmed'
    then
      raise exception using
        errcode = '42501',
        message = 'Manual verification transition unavailable.';
    end if;
  end if;

  if changed_count <> 1 then
    raise exception using
      errcode = '42501',
      message = 'Manual verification transition unavailable.';
  end if;
  return new;
end;
$$;
alter function public.guard_referral_manual_confirmation() owner to postgres;
revoke all on function public.guard_referral_manual_confirmation()
  from public, anon, authenticated, service_role;
create trigger referral_manual_confirmation_guard
  before update of admission_confirmation_status, registration_confirmation_status
  on public.referrals
  for each row execute function public.guard_referral_manual_confirmation();

create function public.guard_referral_manual_verification_history_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if session_user <> 'referral_admin_verification_api'
    or not public.referral_admin_read_allowed()
    or new.confirmed_by is distinct from auth.uid()
    or not exists (
      select 1
      from public.referrals r
      where r.id = new.referral_id
        and r.referrer_id <> auth.uid()
        and (
          (new.confirmation_type = 'admission'
            and r.admission_confirmation_status = 'confirmed')
          or (new.confirmation_type = 'successful_registration'
            and r.registration_confirmation_status = 'confirmed')
        )
    )
  then
    raise exception using
      errcode = '42501',
      message = 'Manual verification history insert unavailable.';
  end if;
  return new;
end;
$$;
alter function public.guard_referral_manual_verification_history_insert() owner to postgres;
revoke all on function public.guard_referral_manual_verification_history_insert()
  from public, anon, authenticated, service_role;
create trigger referral_manual_verification_history_insert_guard
  before insert on public.referral_manual_verification_history
  for each row execute function public.guard_referral_manual_verification_history_insert();

create function public.referral_admin_manual_verification_history(p_referral_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  referral public.referrals%rowtype;
  history jsonb;
  admission_actor uuid;
  admission_time timestamptz;
  registration_actor uuid;
  registration_time timestamptz;
begin
  if session_user <> 'referral_admin_verification_api'
    or not public.referral_admin_read_allowed()
  then
    raise exception using
      errcode = '42501',
      message = 'Manual verification unavailable.';
  end if;
  select * into referral
    from public.referrals
    where id = p_referral_id and referrer_id <> auth.uid();
  if not found then
    raise exception using
      errcode = '42501',
      message = 'Manual verification unavailable.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', h.id::text,
      'type', h.confirmation_type,
      'actorId', h.confirmed_by::text,
      'confirmedAt', to_char(h.confirmed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    ) order by h.id), '[]'::jsonb)
    into history
    from public.referral_manual_verification_history h
    where h.referral_id = p_referral_id;
  select confirmed_by, confirmed_at into admission_actor, admission_time
    from public.referral_manual_verification_history
    where referral_id = p_referral_id and confirmation_type = 'admission';
  select confirmed_by, confirmed_at into registration_actor, registration_time
    from public.referral_manual_verification_history
    where referral_id = p_referral_id
      and confirmation_type = 'successful_registration';
  return jsonb_build_object(
    'admission', jsonb_build_object(
      'status', referral.admission_confirmation_status::text,
      'confirmedBy', admission_actor::text,
      'confirmedAt', case when admission_time is null then null
        else to_char(admission_time at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') end
    ),
    'successfulRegistration', jsonb_build_object(
      'status', referral.registration_confirmation_status::text,
      'confirmedBy', registration_actor::text,
      'confirmedAt', case when registration_time is null then null
        else to_char(registration_time at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') end
    ),
    'items', history
  );
end;
$$;
alter function public.referral_admin_manual_verification_history(uuid) owner to postgres;
revoke all on function public.referral_admin_manual_verification_history(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_manual_verification_history(uuid)
  to referral_admin_verification_api;

create function public.referral_admin_manual_verification_confirm(
  p_referral_id uuid,
  p_confirmation_type text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  referral public.referrals%rowtype;
  confirmation_actor uuid;
  event_id bigint;
  event_type text;
begin
  if session_user <> 'referral_admin_verification_api'
    or not public.referral_admin_read_allowed()
  then
    raise exception using
      errcode = '42501',
      message = 'Manual verification unavailable.';
  end if;
  if p_referral_id is null
    or p_confirmation_type is null
    or p_confirmation_type not in ('admission', 'successful_registration')
  then
    raise exception using
      errcode = '22023',
      message = 'Invalid manual verification.';
  end if;
  select * into referral
    from public.referrals
    where id = p_referral_id
    for update;
  if not found or referral.referrer_id = auth.uid() then
    raise exception using
      errcode = '42501',
      message = 'Manual verification unavailable.';
  end if;

  if p_confirmation_type = 'admission' then
    if referral.admission_confirmation_status = 'confirmed' then
      raise exception using
        errcode = 'P1201',
        message = 'Admission was already confirmed.';
    end if;
    update public.referrals
      set admission_confirmation_status = 'confirmed'
      where id = p_referral_id;
    event_type := 'referral.admission_confirmed';
  else
    if referral.registration_confirmation_status = 'confirmed' then
      raise exception using
        errcode = 'P1201',
        message = 'Successful registration was already confirmed.';
    end if;
    update public.referrals
      set registration_confirmation_status = 'confirmed'
      where id = p_referral_id;
    event_type := 'referral.registration_confirmed';
  end if;

  confirmation_actor := auth.uid();
  insert into public.referral_manual_verification_history (
    referral_id, confirmation_type, confirmed_by, confirmed_at
  ) values (
    p_referral_id, p_confirmation_type, confirmation_actor, now()
  ) returning id into event_id;
  perform public.write_referral_audit_event(
    auth.uid(),
    event_type,
    'referral',
    p_referral_id::text,
    jsonb_build_object(
      'history_id', event_id::text,
      'confirmation_type', p_confirmation_type,
      'status', 'confirmed'
    )
  );
end;
$$;
alter function public.referral_admin_manual_verification_confirm(uuid, text) owner to postgres;
revoke all on function public.referral_admin_manual_verification_confirm(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_manual_verification_confirm(uuid, text)
  to referral_admin_verification_api;

commit;
