begin;

create type public.referral_review_status as enum (
  'pending',
  'under_review',
  'approved',
  'rejected'
);

alter table public.referrals
  add column review_status public.referral_review_status not null default 'pending',
  add column review_revision bigint not null default 0 check (review_revision >= 0);

create table public.referral_review_history (
  id bigint generated always as identity primary key,
  referral_id uuid not null references public.referrals (id) on delete restrict,
  previous_status public.referral_review_status not null,
  new_status public.referral_review_status not null,
  rationale text not null check (length(btrim(rationale)) between 1 and 1000),
  changed_by uuid not null references auth.users (id) on delete restrict,
  changed_at timestamptz not null default now(),
  check (previous_status is distinct from new_status)
);
create index referral_review_history_referral_idx
  on public.referral_review_history (referral_id, id desc);
alter table public.referral_review_history enable row level security;
revoke all on public.referral_review_history from public, anon, authenticated, service_role;
revoke insert, update, delete, truncate on public.referral_review_history from service_role;

create role referral_admin_review_api nologin noinherit nocreatedb nocreaterole
  noreplication nobypassrls;
alter role referral_admin_review_api set statement_timeout = '5s';
alter role referral_admin_review_api set idle_in_transaction_session_timeout = '10s';
grant usage on schema public to referral_admin_review_api;
grant select (review_status, review_revision)
  on public.referrals to referral_admin_read;

create function public.reject_referral_review_history_mutation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  raise exception using errcode = '42501', message = 'Referral review history is append-only.';
end;
$$;
alter function public.reject_referral_review_history_mutation() owner to postgres;
revoke all on function public.reject_referral_review_history_mutation() from public, anon, authenticated, service_role;
create trigger referral_review_history_row_immutable
  before update or delete on public.referral_review_history
  for each row execute function public.reject_referral_review_history_mutation();
create trigger referral_review_history_truncate_immutable
  before truncate on public.referral_review_history
  for each statement execute function public.reject_referral_review_history_mutation();

create function public.guard_referral_review_transition()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if session_user <> 'referral_admin_review_api'
    or not public.referral_admin_read_allowed()
    or auth.uid() is null
    or new.review_status is not distinct from old.review_status
    or new.review_revision <> old.review_revision + 1
    or exists (
      select 1 from public.referrals owner_referral
      where owner_referral.id = old.id and owner_referral.referrer_id = auth.uid()
    )
    or not (
      (old.review_status = 'pending' and new.review_status = 'under_review')
      or (old.review_status = 'under_review' and new.review_status in ('approved', 'rejected'))
    )
  then
    raise exception using errcode = '42501', message = 'Referral review transition unavailable.';
  end if;
  return new;
end;
$$;
alter function public.guard_referral_review_transition() owner to postgres;
revoke all on function public.guard_referral_review_transition() from public, anon, authenticated, service_role;
create trigger referral_review_transition_guard
  before update of review_status, review_revision on public.referrals
  for each row execute function public.guard_referral_review_transition();

create function public.referral_admin_review_history(p_referral_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  current_status public.referral_review_status;
  current_revision bigint;
  history jsonb;
begin
  if session_user <> 'referral_admin_review_api' or not public.referral_admin_read_allowed() then
    raise exception using errcode = '42501', message = 'Referral review unavailable.';
  end if;
  select review_status, review_revision
    into current_status, current_revision
    from public.referrals
    where id = p_referral_id and referrer_id <> auth.uid();
  if not found then
    raise exception using errcode = '42501', message = 'Referral review unavailable.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', h.id::text, 'previousStatus', h.previous_status::text,
      'status', h.new_status::text, 'rationale', h.rationale,
      'actorId', h.changed_by::text,
      'changedAt', to_char(h.changed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    ) order by h.id), '[]'::jsonb)
    into history
    from public.referral_review_history h
    where h.referral_id = p_referral_id;
  return jsonb_build_object(
    'status', current_status::text,
    'revision', current_revision::text,
    'items', history
  );
end;
$$;
alter function public.referral_admin_review_history(uuid) owner to postgres;
revoke all on function public.referral_admin_review_history(uuid) from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_review_history(uuid) to referral_admin_review_api;

create function public.referral_admin_review_transition(
  p_referral_id uuid,
  p_expected_status text,
  p_next_status text,
  p_expected_revision bigint,
  p_rationale text
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  referral public.referrals%rowtype;
  history_id bigint;
begin
  if session_user <> 'referral_admin_review_api' or not public.referral_admin_read_allowed() then
    raise exception using errcode = '42501', message = 'Referral review unavailable.';
  end if;
  if p_referral_id is null
    or p_expected_status is null or p_next_status is null
    or p_expected_status not in ('pending', 'under_review', 'approved', 'rejected')
    or p_next_status not in ('pending', 'under_review', 'approved', 'rejected')
    or p_expected_revision is null or p_expected_revision < 0
    or p_rationale is null or length(btrim(p_rationale)) not between 1 and 1000
  then
    raise exception using errcode = '22023', message = 'Invalid referral review transition.';
  end if;
  select * into referral from public.referrals
    where id = p_referral_id for update;
  if not found or referral.referrer_id = auth.uid() then
    raise exception using errcode = '42501', message = 'Referral review unavailable.';
  end if;
  if referral.review_status::text <> p_expected_status
    or referral.review_revision <> p_expected_revision
  then
    raise exception using errcode = 'P1201', message = 'Referral review changed; reload it.';
  end if;
  if not (
    (referral.review_status = 'pending' and p_next_status = 'under_review')
    or (referral.review_status = 'under_review' and p_next_status in ('approved', 'rejected'))
  ) then
    raise exception using errcode = '22023', message = 'Invalid referral review transition.';
  end if;
  update public.referrals
    set review_status = p_next_status::public.referral_review_status,
        review_revision = review_revision + 1
    where id = p_referral_id;
  insert into public.referral_review_history (
    referral_id, previous_status, new_status, rationale, changed_by
  ) values (
    p_referral_id, referral.review_status, p_next_status::public.referral_review_status,
    btrim(p_rationale), auth.uid()
  ) returning id into history_id;
  perform public.write_referral_audit_event(
    auth.uid(), 'referral.review_transition', 'referral', p_referral_id::text,
    jsonb_build_object(
      'history_id', history_id::text,
      'previous_status', referral.review_status::text,
      'new_status', p_next_status,
      'rationale', btrim(p_rationale)
    )
  );
end;
$$;
alter function public.referral_admin_review_transition(uuid, text, text, bigint, text) owner to postgres;
revoke all on function public.referral_admin_review_transition(uuid, text, text, bigint, text)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_review_transition(uuid, text, text, bigint, text)
  to referral_admin_review_api;

commit;
