begin;

create role referral_admin_duplicate_api nologin noinherit nocreatedb nocreaterole
  noreplication nobypassrls;
alter role referral_admin_duplicate_api set statement_timeout = '5s';
alter role referral_admin_duplicate_api set idle_in_transaction_session_timeout = '10s';
grant usage on schema public to referral_admin_duplicate_api;

create function public.guard_duplicate_initial_pending()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.review_status <> 'pending' or new.reviewed_by is not null or new.reviewed_at is not null then
    raise exception using errcode = '42501', message = 'Duplicate flags must start pending.';
  end if;
  return new;
end;
$$;
alter function public.guard_duplicate_initial_pending() owner to postgres;
revoke all on function public.guard_duplicate_initial_pending() from public, anon, authenticated, service_role;
create trigger referral_duplicate_initial_pending
  before insert on public.referral_duplicate_review_flags
  for each row execute function public.guard_duplicate_initial_pending();

-- Only the restricted function may change review fields; the original insert audit remains.
revoke update (review_status, reviewed_by, reviewed_at)
  on public.referral_duplicate_review_flags from service_role;
drop trigger referral_audit_duplicate_flag_review on public.referral_duplicate_review_flags;

create function public.guard_duplicate_operation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if session_user <> 'referral_admin_duplicate_api'
    or not public.referral_admin_read_allowed()
    or (new.review_status = 'pending' and (new.reviewed_by is not null or new.reviewed_at is not null))
    or (new.review_status <> 'pending' and new.reviewed_by is distinct from auth.uid())
    or exists (
      select 1 from public.referrals r
      where r.id in (old.referral_id, old.candidate_referral_id)
        and r.referrer_id = auth.uid()
    )
    or old.referral_id is distinct from new.referral_id
    or old.candidate_referral_id is distinct from new.candidate_referral_id
    or old.flag_source is distinct from new.flag_source
    or old.flagged_at is distinct from new.flagged_at
  then
    raise exception using errcode = '42501', message = 'Duplicate review unavailable.';
  end if;
  return new;
end;
$$;
alter function public.guard_duplicate_operation() owner to postgres;
revoke all on function public.guard_duplicate_operation() from public, anon, authenticated, service_role;
create trigger referral_duplicate_operation_guard
  before update of review_status, reviewed_by, reviewed_at on public.referral_duplicate_review_flags
  for each row execute function public.guard_duplicate_operation();

create function public.referral_admin_duplicate_history(p_id bigint, p_before bigint)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  flag public.referral_duplicate_review_flags%rowtype;
  revision bigint;
  result jsonb;
begin
  if session_user <> 'referral_admin_duplicate_api' or not public.referral_admin_read_allowed() then
    raise exception using errcode = '42501', message = 'Duplicate review unavailable.';
  end if;
  select * into flag from public.referral_duplicate_review_flags where id = p_id;
  if not found or exists (
    select 1 from public.referrals r
    where r.id in (flag.referral_id, flag.candidate_referral_id) and r.referrer_id = auth.uid()
  ) then
    raise exception using errcode = '42501', message = 'Duplicate review unavailable.';
  end if;
  select max(id) into revision from public.referral_audit_events
    where entity_type = 'duplicate_review' and entity_id = p_id::text
      and event_type in ('duplicate.reviewed', 'duplicate.review_inconclusive', 'duplicate.review_corrected');
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id::text, 'actorId', e.actor_user_id::text,
      'occurredAt', to_char(e.occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'eventType', e.event_type, 'changes', e.changes
    ) order by e.id desc), '[]'::jsonb) into result
  from (
    select id, actor_user_id, occurred_at, event_type, changes
    from public.referral_audit_events
    where entity_type = 'duplicate_review' and entity_id = p_id::text
      and event_type in ('duplicate.reviewed', 'duplicate.review_inconclusive', 'duplicate.review_corrected')
      and (p_before is null or id < p_before)
    order by id desc limit 26
  ) e;
  return jsonb_build_object('status', flag.review_status::text,
    'revision', revision::text, 'items', result);
end;
$$;
alter function public.referral_admin_duplicate_history(bigint, bigint) owner to postgres;
revoke all on function public.referral_admin_duplicate_history(bigint, bigint) from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_duplicate_history(bigint, bigint) to referral_admin_duplicate_api;

create function public.referral_admin_duplicate_decide(
  p_id bigint, p_outcome text, p_rationale text, p_reference text,
  p_revision bigint, p_reviewed_evidence boolean
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  flag public.referral_duplicate_review_flags%rowtype;
  revision bigint;
  previous_decision bigint;
  event text;
begin
  if session_user <> 'referral_admin_duplicate_api' or not public.referral_admin_read_allowed() then
    raise exception using errcode = '42501', message = 'Duplicate review unavailable.';
  end if;
  if p_id is null or p_outcome is null
    or p_outcome not in ('pending', 'confirmed_duplicate', 'not_duplicate')
    or (p_outcome <> 'pending' and p_reviewed_evidence is distinct from true)
    or p_rationale is null or length(btrim(p_rationale)) not between 1 and 1000
    or (p_reference is not null and p_reference !~ '^[A-Za-z0-9._:/-]{1,64}$')
  then
    raise exception using errcode = '22023', message = 'Invalid duplicate review.';
  end if;
  select * into flag from public.referral_duplicate_review_flags where id = p_id for update;
  if not found then
    raise exception using errcode = '42501', message = 'Duplicate review unavailable.';
  end if;
  perform r.id from public.referrals r
    where r.id in (flag.referral_id, flag.candidate_referral_id)
    order by r.id for share;
  if exists (
    select 1 from public.referrals r
    where r.id in (flag.referral_id, flag.candidate_referral_id) and r.referrer_id = auth.uid()
  ) then
    raise exception using errcode = '42501', message = 'Duplicate review unavailable.';
  end if;
  select max(id) into revision from public.referral_audit_events
    where entity_type = 'duplicate_review' and entity_id = p_id::text
      and event_type in ('duplicate.reviewed', 'duplicate.review_inconclusive', 'duplicate.review_corrected');
  if revision is distinct from p_revision then
    raise exception using errcode = 'P1201', message = 'Duplicate review changed; reload it.';
  end if;
  if flag.review_status <> 'pending' then
    if p_reviewed_evidence is distinct from true or flag.review_status::text = p_outcome then
      raise exception using errcode = '22023', message = 'Invalid correction.';
    end if;
    event := 'duplicate.review_corrected';
  elsif p_outcome = 'pending' then
    event := 'duplicate.review_inconclusive';
  else
    event := 'duplicate.reviewed';
  end if;
  select max(id) into previous_decision from public.referral_audit_events
    where entity_type = 'duplicate_review' and entity_id = p_id::text
      and event_type in ('duplicate.reviewed', 'duplicate.review_corrected');
  if p_outcome <> flag.review_status::text then
    update public.referral_duplicate_review_flags
      set review_status = p_outcome::public.referral_duplicate_review_status,
          reviewed_by = case when p_outcome = 'pending' then null else auth.uid() end,
          reviewed_at = case when p_outcome = 'pending' then null else now() end
      where id = p_id;
  end if;
  insert into public.referral_audit_events (actor_user_id, event_type, entity_type, entity_id, changes)
  values (auth.uid(), event, 'duplicate_review', p_id::text,
    jsonb_build_object('previous_status', flag.review_status::text, 'new_status', p_outcome,
      'rationale', btrim(p_rationale), 'evidence_reference', p_reference,
      'previous_event_id', revision::text, 'previous_decision_id', previous_decision::text,
      'original_evidence_reviewed',
        case when event = 'duplicate.review_corrected' or (p_outcome <> 'pending' and previous_decision is not null)
          then true else null end));
end;
$$;
alter function public.referral_admin_duplicate_decide(bigint, text, text, text, bigint, boolean) owner to postgres;
revoke all on function public.referral_admin_duplicate_decide(bigint, text, text, text, bigint, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_duplicate_decide(bigint, text, text, text, bigint, boolean)
  to referral_admin_duplicate_api;

commit;
