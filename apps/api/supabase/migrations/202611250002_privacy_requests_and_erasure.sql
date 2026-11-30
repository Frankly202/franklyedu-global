-- Restricted privacy case handling and target minimization.
begin;

create table public.referral_privacy_admin_assignments (
  user_id uuid not null references auth.users (id) on delete restrict,
  access_role text not null check (access_role in ('management', 'technical_admin')),
  assigned_at timestamptz not null default now(),
  primary key (user_id, access_role)
);

alter table public.referral_privacy_admin_assignments enable row level security;
revoke all on public.referral_privacy_admin_assignments
  from public, anon, authenticated, service_role;

create function public.validate_referral_privacy_admin_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.referral_participants participant
    join auth.users account on account.id = participant.user_id
    where participant.user_id = new.user_id
      and participant.role = 'admin'
      and participant.privacy_erased_at is null
      and account.deleted_at is null
  ) then
    raise exception using
      errcode = '23514',
      message = 'Privacy access must be assigned to an active administrator.';
  end if;
  return new;
end;
$$;

alter function public.validate_referral_privacy_admin_assignment() owner to postgres;
revoke all on function public.validate_referral_privacy_admin_assignment()
  from public, anon, authenticated, service_role;
create trigger referral_privacy_admin_assignment_guard
  before insert or update on public.referral_privacy_admin_assignments
  for each row execute function public.validate_referral_privacy_admin_assignment();

alter table public.referral_participants
  add column privacy_erased_at timestamptz;

alter table public.referrals
  add column personal_data_erased_at timestamptz;

create table public.referral_privacy_requests (
  case_number bigint generated always as identity primary key,
  reference text generated always as (
    'PR-' || lpad(case_number::text, 8, '0')
  ) stored unique,
  request_type text not null check (
    request_type in ('access', 'correction', 'withdrawal', 'account_closure', 'erasure')
  ),
  status text not null default 'received' check (
    status in ('received', 'in_progress', 'resolved', 'archived')
  ),
  received_at timestamptz not null default now(),
  assigned_admin_id uuid references auth.users (id) on delete restrict,
  resolution_code text check (
    resolution_code is null or resolution_code in (
      'fulfilled', 'partially_fulfilled', 'withdrawn_by_requester', 'unable_to_complete'
    )
  ),
  identity_verified_by uuid references auth.users (id) on delete restrict,
  identity_verified_at timestamptz,
  verified_subject_type text check (
    verified_subject_type is null or verified_subject_type in ('participant', 'referral')
  ),
  verified_subject_id uuid,
  revision bigint not null default 0 check (revision >= 0),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((identity_verified_by is null) = (identity_verified_at is null)),
  check ((verified_subject_type is null) = (verified_subject_id is null)),
  check (
    (identity_verified_at is null and verified_subject_id is null)
    or (
      identity_verified_at is not null
      and (
        verified_subject_id is not null
        or (status = 'archived' and verified_subject_type is null)
      )
    )
  ),
  check (
    (status in ('received', 'in_progress') and resolution_code is null)
    or (status in ('resolved', 'archived') and resolution_code is not null)
  )
);

create index referral_privacy_requests_received_idx
  on public.referral_privacy_requests (received_at desc, case_number desc);
create index referral_privacy_requests_assigned_idx
  on public.referral_privacy_requests (assigned_admin_id, received_at desc);

create table public.referral_privacy_request_history (
  id bigint generated always as identity primary key,
  case_number bigint not null
    references public.referral_privacy_requests (case_number) on delete restrict,
  event_type text not null check (event_type in (
    'created',
    'identity_verified',
    'updated',
    'archived',
    'personal_data_erased'
  )),
  previous_status text,
  new_status text not null,
  previous_assigned_admin_id uuid references auth.users (id) on delete restrict,
  new_assigned_admin_id uuid references auth.users (id) on delete restrict,
  resolution_code text,
  actor_user_id uuid not null references auth.users (id) on delete restrict,
  occurred_at timestamptz not null default now()
);

create index referral_privacy_request_history_case_idx
  on public.referral_privacy_request_history (case_number, id);

create table public.referral_privacy_data_actions (
  id bigint generated always as identity primary key,
  case_number bigint not null
    references public.referral_privacy_requests (case_number) on delete restrict,
  subject_type text not null check (subject_type in ('participant', 'referral')),
  action_type text not null check (action_type = 'personal_data_anonymized'),
  changed_fields text[] not null check (cardinality(changed_fields) > 0),
  actor_user_id uuid not null references auth.users (id) on delete restrict,
  occurred_at timestamptz not null default now(),
  unique (case_number, subject_type)
);

create index referral_privacy_data_actions_case_idx
  on public.referral_privacy_data_actions (case_number, id);

alter table public.referral_privacy_requests enable row level security;
alter table public.referral_privacy_request_history enable row level security;
alter table public.referral_privacy_data_actions enable row level security;
revoke all on public.referral_privacy_requests
  from public, anon, authenticated, service_role;
revoke all on public.referral_privacy_request_history
  from public, anon, authenticated, service_role;
revoke all on public.referral_privacy_data_actions
  from public, anon, authenticated, service_role;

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
      'privacy_data_action'
    )
  );

create function public.referral_privacy_current_roles()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(assignment.access_role order by assignment.access_role), '{}'::text[])
  from public.referral_privacy_admin_assignments assignment
  join public.referral_participants participant
    on participant.user_id = assignment.user_id
  join auth.users account
    on account.id = assignment.user_id
  where assignment.user_id = auth.uid()
    and participant.role = 'admin'
    and participant.privacy_erased_at is null
    and account.deleted_at is null
    and public.referral_current_session_exists();
$$;

alter function public.referral_privacy_current_roles() owner to postgres;
revoke all on function public.referral_privacy_current_roles()
  from public, anon, service_role;
grant execute on function public.referral_privacy_current_roles()
  to authenticated;

create function public.referral_privacy_require_role(p_role text default null)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  roles text[] := public.referral_privacy_current_roles();
begin
  if (p_role is not null and not (p_role = any(roles)))
    or (p_role is null and cardinality(roles) = 0)
  then
    raise exception using
      errcode = '42501',
      message = 'Privacy request access is unavailable.';
  end if;
end;
$$;

alter function public.referral_privacy_require_role(text) owner to postgres;
revoke all on function public.referral_privacy_require_role(text)
  from public, anon, authenticated, service_role;

create function public.reject_referral_privacy_history_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception using
    errcode = '42501',
    message = 'Privacy request history is append-only.';
end;
$$;

alter function public.reject_referral_privacy_history_mutation() owner to postgres;
revoke all on function public.reject_referral_privacy_history_mutation()
  from public, anon, authenticated, service_role;
create trigger referral_privacy_request_history_immutable
  before update or delete on public.referral_privacy_request_history
  for each row execute function public.reject_referral_privacy_history_mutation();
create trigger referral_privacy_request_history_truncate_immutable
  before truncate on public.referral_privacy_request_history
  for each statement execute function public.reject_referral_privacy_history_mutation();
create trigger referral_privacy_data_actions_immutable
  before update or delete on public.referral_privacy_data_actions
  for each row execute function public.reject_referral_privacy_history_mutation();
create trigger referral_privacy_data_actions_truncate_immutable
  before truncate on public.referral_privacy_data_actions
  for each statement execute function public.reject_referral_privacy_history_mutation();

create function public.referral_privacy_request_create(p_request_type text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.referral_privacy_requests%rowtype;
begin
  perform public.referral_privacy_require_role('management');
  if p_request_type is null or p_request_type not in (
    'access', 'correction', 'withdrawal', 'account_closure', 'erasure'
  ) then
    raise exception using errcode = '22023', message = 'Invalid privacy request.';
  end if;

  insert into public.referral_privacy_requests (request_type, created_by)
  values (p_request_type, auth.uid())
  returning * into request;

  insert into public.referral_privacy_request_history (
    case_number, event_type, new_status, actor_user_id
  ) values (request.case_number, 'created', request.status, auth.uid());

  perform public.write_referral_audit_event(
    auth.uid(),
    'privacy.request_created',
    'privacy_request',
    request.case_number::text,
    jsonb_build_object('request_type', request.request_type, 'status', request.status)
  );

  return jsonb_build_object(
    'caseNumber', request.case_number::text,
    'reference', request.reference,
    'status', request.status,
    'revision', request.revision::text
  );
end;
$$;

create function public.referral_privacy_request_list(
  p_before_case_number bigint,
  p_limit integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  items jsonb;
begin
  perform public.referral_privacy_require_role();
  if p_limit is null or p_limit not between 1 and 100
    or (p_before_case_number is not null and p_before_case_number < 1)
  then
    raise exception using errcode = '22023', message = 'Invalid privacy request query.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'caseNumber', request.case_number::text,
    'reference', request.reference,
    'requestType', request.request_type,
    'status', request.status,
    'receivedAt', to_char(request.received_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'assignedAdminId', request.assigned_admin_id::text,
    'resolutionCode', request.resolution_code,
    'identityVerified', request.identity_verified_at is not null,
    'verifiedSubjectType', request.verified_subject_type,
    'verifiedSubjectId', request.verified_subject_id::text,
    'revision', request.revision::text
  ) order by request.case_number desc), '[]'::jsonb)
  into items
  from (
    select *
    from public.referral_privacy_requests request
    where p_before_case_number is null
      or request.case_number < p_before_case_number
    order by request.case_number desc
    limit p_limit + 1
  ) request;

  return jsonb_build_object('items', items);
end;
$$;

create function public.referral_privacy_request_history(p_case_number bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  request public.referral_privacy_requests%rowtype;
  events jsonb;
  actions jsonb;
begin
  perform public.referral_privacy_require_role();
  select * into request
  from public.referral_privacy_requests
  where case_number = p_case_number;
  if not found then
    raise exception using errcode = '42501', message = 'Privacy request is unavailable.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', event.id::text,
    'eventType', event.event_type,
    'previousStatus', event.previous_status,
    'status', event.new_status,
    'previousAssignedAdminId', event.previous_assigned_admin_id::text,
    'assignedAdminId', event.new_assigned_admin_id::text,
    'resolutionCode', event.resolution_code,
    'actorId', event.actor_user_id::text,
    'occurredAt', to_char(event.occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  ) order by event.id), '[]'::jsonb)
  into events
  from public.referral_privacy_request_history event
  where event.case_number = p_case_number;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', action.id::text,
    'subjectType', action.subject_type,
    'actionType', action.action_type,
    'changedFields', action.changed_fields,
    'actorId', action.actor_user_id::text,
    'occurredAt', to_char(action.occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  ) order by action.id), '[]'::jsonb)
  into actions
  from public.referral_privacy_data_actions action
  where action.case_number = p_case_number;

  return jsonb_build_object(
    'request', jsonb_build_object(
      'caseNumber', request.case_number::text,
      'reference', request.reference,
      'requestType', request.request_type,
      'status', request.status,
      'receivedAt', to_char(request.received_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'assignedAdminId', request.assigned_admin_id::text,
      'resolutionCode', request.resolution_code,
      'identityVerified', request.identity_verified_at is not null,
      'verifiedSubjectType', request.verified_subject_type,
      'verifiedSubjectId', request.verified_subject_id::text,
      'revision', request.revision::text
    ),
    'items', events,
    'dataActions', actions
  );
end;
$$;

create function public.referral_privacy_request_verify_identity(
  p_case_number bigint,
  p_subject_type text,
  p_subject_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.referral_privacy_requests%rowtype;
begin
  perform public.referral_privacy_require_role('management');
  if p_subject_type is null
    or p_subject_type not in ('participant', 'referral')
    or p_subject_id is null
  then
    raise exception using errcode = '22023', message = 'Invalid verified subject.';
  end if;
  select * into request
  from public.referral_privacy_requests
  where case_number = p_case_number
  for update;
  if not found or request.status <> 'received'
    or request.identity_verified_at is not null
  then
    raise exception using errcode = 'P1201', message = 'Privacy request changed.';
  end if;
  if (
    p_subject_type = 'participant'
    and not exists (
      select 1
      from public.referral_participants participant
      join auth.users account on account.id = participant.user_id
      where participant.user_id = p_subject_id
        and participant.privacy_erased_at is null
        and account.deleted_at is null
    )
  ) or (
    p_subject_type = 'referral'
    and not exists (
      select 1
      from public.referrals referral
      where referral.id = p_subject_id
        and referral.personal_data_erased_at is null
    )
  ) then
    raise exception using errcode = '22023', message = 'Invalid verified subject.';
  end if;

  update public.referral_privacy_requests
  set identity_verified_by = auth.uid(),
      identity_verified_at = clock_timestamp(),
      verified_subject_type = p_subject_type,
      verified_subject_id = p_subject_id,
      revision = revision + 1,
      updated_at = clock_timestamp()
  where case_number = p_case_number;

  insert into public.referral_privacy_request_history (
    case_number, event_type, previous_status, new_status,
    previous_assigned_admin_id, new_assigned_admin_id, actor_user_id
  ) values (
    p_case_number, 'identity_verified', request.status, request.status,
    request.assigned_admin_id, request.assigned_admin_id, auth.uid()
  );

  perform public.write_referral_audit_event(
    auth.uid(),
    'privacy.identity_verified',
    'privacy_request',
    p_case_number::text,
    jsonb_build_object('status', request.status)
  );
end;
$$;

create function public.referral_privacy_request_update(
  p_case_number bigint,
  p_expected_revision bigint,
  p_next_status text,
  p_assigned_admin_id uuid,
  p_resolution_code text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.referral_privacy_requests%rowtype;
  event_type text := 'updated';
begin
  perform public.referral_privacy_require_role('management');
  if p_case_number is null or p_case_number < 1
    or p_expected_revision is null or p_expected_revision < 0
    or p_next_status is null
    or p_next_status not in ('received', 'in_progress', 'resolved', 'archived')
    or (p_resolution_code is not null and p_resolution_code not in (
      'fulfilled', 'partially_fulfilled', 'withdrawn_by_requester', 'unable_to_complete'
    ))
  then
    raise exception using errcode = '22023', message = 'Invalid privacy request update.';
  end if;

  select * into request
  from public.referral_privacy_requests
  where case_number = p_case_number
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Privacy request is unavailable.';
  end if;
  if request.revision <> p_expected_revision then
    raise exception using errcode = 'P1201', message = 'Privacy request changed.';
  end if;
  if request.status = 'archived' then
    raise exception using errcode = 'P1201', message = 'Archived privacy requests are immutable.';
  end if;
  if p_assigned_admin_id is not null and not exists (
    select 1
    from public.referral_privacy_admin_assignments assignment
    join public.referral_participants participant
      on participant.user_id = assignment.user_id
    join auth.users account on account.id = assignment.user_id
    where assignment.user_id = p_assigned_admin_id
      and participant.role = 'admin'
      and participant.privacy_erased_at is null
      and account.deleted_at is null
  ) then
    raise exception using errcode = '22023', message = 'Invalid privacy request assignee.';
  end if;

  if p_next_status = request.status then
    if p_assigned_admin_id is not distinct from request.assigned_admin_id
      or p_resolution_code is distinct from request.resolution_code
      or p_next_status = 'resolved'
    then
      raise exception using errcode = '22023', message = 'Privacy request update has no change.';
    end if;
  elsif not (
    (request.status = 'received' and p_next_status = 'in_progress')
    or (request.status = 'in_progress' and p_next_status = 'resolved')
    or (request.status = 'resolved' and p_next_status = 'archived')
  ) then
    raise exception using errcode = '22023', message = 'Invalid privacy request transition.';
  end if;

  if p_next_status = 'in_progress' and (
    request.identity_verified_at is null or p_assigned_admin_id is null
  ) then
    raise exception using errcode = '22023', message = 'Identity verification and assignment are required.';
  end if;
  if p_next_status in ('received', 'in_progress') and p_resolution_code is not null then
    raise exception using errcode = '22023', message = 'Resolution is only valid for a resolved request.';
  end if;
  if p_next_status in ('resolved', 'archived') and p_resolution_code is null then
    raise exception using errcode = '22023', message = 'A resolution code is required.';
  end if;
  if request.request_type = 'erasure'
    and p_next_status = 'resolved'
    and p_resolution_code in ('fulfilled', 'partially_fulfilled')
    and not exists (
      select 1 from public.referral_privacy_data_actions action
      where action.case_number = p_case_number
    )
  then
    raise exception using errcode = '22023', message = 'Erasure action is not recorded.';
  end if;

  if p_next_status = 'archived' then
    event_type := 'archived';
  end if;
  update public.referral_privacy_requests
  set status = p_next_status,
      assigned_admin_id = p_assigned_admin_id,
      resolution_code = p_resolution_code,
      verified_subject_type = case when p_next_status = 'archived' then null else verified_subject_type end,
      verified_subject_id = case when p_next_status = 'archived' then null else verified_subject_id end,
      revision = revision + 1,
      updated_at = clock_timestamp()
  where case_number = p_case_number;

  insert into public.referral_privacy_request_history (
    case_number, event_type, previous_status, new_status,
    previous_assigned_admin_id, new_assigned_admin_id, resolution_code,
    actor_user_id
  ) values (
    p_case_number, event_type, request.status, p_next_status,
    request.assigned_admin_id, p_assigned_admin_id, p_resolution_code, auth.uid()
  );

  perform public.write_referral_audit_event(
    auth.uid(),
    'privacy.request_' || event_type,
    'privacy_request',
    p_case_number::text,
    jsonb_build_object(
      'previous_status', request.status,
      'new_status', p_next_status,
      'previous_assigned_admin_id', request.assigned_admin_id,
      'new_assigned_admin_id', p_assigned_admin_id,
      'resolution_code', p_resolution_code
    )
  );
end;
$$;

create function public.referral_privacy_erase_referral(
  p_case_number bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.referral_privacy_requests%rowtype;
  referral public.referrals%rowtype;
  action_id bigint;
  erased_at timestamptz := clock_timestamp();
begin
  perform public.referral_privacy_require_role('technical_admin');
  select * into request
  from public.referral_privacy_requests
  where case_number = p_case_number
  for update;
  if not found or request.request_type <> 'erasure'
    or request.status <> 'in_progress'
    or request.identity_verified_at is null
    or request.verified_subject_type <> 'referral'
  then
    raise exception using errcode = '42501', message = 'Privacy erasure is unavailable.';
  end if;

  select * into referral
  from public.referrals
  where id = request.verified_subject_id
  for update;
  if not found or referral.personal_data_erased_at is not null then
    raise exception using errcode = 'P1201', message = 'Referral data changed or is unavailable.';
  end if;

  update public.referrals
  set referred_student_name = 'Erased on privacy request',
      referred_student_email = 'erased-' || referral.id::text || '@invalid.invalid',
      referred_student_phone = null,
      personal_data_erased_at = erased_at,
      updated_at = erased_at
  where id = request.verified_subject_id;

  insert into public.referral_privacy_data_actions (
    case_number, subject_type, action_type, changed_fields, actor_user_id, occurred_at
  ) values (
    p_case_number,
    'referral',
    'personal_data_anonymized',
    array['referred_student_name', 'referred_student_email', 'referred_student_phone'],
    auth.uid(),
    erased_at
  ) returning id into action_id;

  update public.referral_privacy_requests
  set revision = revision + 1,
      updated_at = erased_at
  where case_number = p_case_number;

  insert into public.referral_privacy_request_history (
    case_number, event_type, previous_status, new_status,
    previous_assigned_admin_id, new_assigned_admin_id, actor_user_id, occurred_at
  ) values (
    p_case_number, 'personal_data_erased', request.status, request.status,
    request.assigned_admin_id, request.assigned_admin_id, auth.uid(), erased_at
  );

  perform public.write_referral_audit_event(
    auth.uid(),
    'privacy.referral_personal_data_anonymized',
    'privacy_data_action',
    action_id::text,
    jsonb_build_object(
      'case_number', p_case_number,
      'target_type', 'referral',
      'changed_fields', array['referred_student_name', 'referred_student_email', 'referred_student_phone']
    )
  );

  return jsonb_build_object(
    'actionId', action_id::text,
    'subjectType', 'referral',
    'changedFields', array['referred_student_name', 'referred_student_email', 'referred_student_phone'],
    'occurredAt', to_char(erased_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
end;
$$;

create function public.referral_privacy_erase_participant(
  p_case_number bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.referral_privacy_requests%rowtype;
  action_id bigint;
  erased_at timestamptz := clock_timestamp();
begin
  perform public.referral_privacy_require_role('technical_admin');
  select * into request
  from public.referral_privacy_requests
  where case_number = p_case_number
  for update;
  if not found or request.request_type <> 'erasure'
    or request.status <> 'in_progress'
    or request.identity_verified_at is null
    or request.verified_subject_type <> 'participant'
  then
    raise exception using errcode = '42501', message = 'Privacy erasure is unavailable.';
  end if;

  perform 1
  from public.referral_participants participant
  join auth.users account on account.id = participant.user_id
  where participant.user_id = request.verified_subject_id
    and participant.privacy_erased_at is null
    and account.deleted_at is null
  for update of participant, account;
  if not found then
    raise exception using errcode = 'P1201', message = 'Participant data changed or is unavailable.';
  end if;

  update public.referral_participants
  set privacy_erased_at = erased_at,
      updated_at = erased_at
  where user_id = request.verified_subject_id;

  update auth.users
  set email = null,
      phone = null,
      raw_user_meta_data = '{}'::jsonb,
      encrypted_password = '',
      email_change = '',
      phone_change = '',
      confirmation_token = '',
      recovery_token = '',
      email_change_token_new = '',
      email_change_token_current = '',
      phone_change_token = '',
      reauthentication_token = '',
      deleted_at = erased_at,
      updated_at = erased_at
  where id = request.verified_subject_id;

  delete from auth.identities where user_id = request.verified_subject_id;
  delete from auth.sessions where user_id = request.verified_subject_id;
  delete from auth.mfa_factors where user_id = request.verified_subject_id;
  delete from auth.one_time_tokens where user_id = request.verified_subject_id;

  insert into public.referral_privacy_data_actions (
    case_number, subject_type, action_type, changed_fields, actor_user_id, occurred_at
  ) values (
    p_case_number,
    'participant',
    'personal_data_anonymized',
    array['auth.users.email', 'auth.users.phone', 'auth.users.raw_user_meta_data',
      'auth.users.encrypted_password', 'auth.users.email_change', 'auth.users.phone_change',
      'auth.users.confirmation_token', 'auth.users.recovery_token',
      'auth.users.email_change_token_new', 'auth.users.email_change_token_current',
      'auth.users.phone_change_token', 'auth.users.reauthentication_token',
      'auth.identities', 'auth.sessions', 'auth.mfa_factors', 'auth.one_time_tokens'],
    auth.uid(),
    erased_at
  ) returning id into action_id;

  update public.referral_privacy_requests
  set revision = revision + 1,
      updated_at = erased_at
  where case_number = p_case_number;

  insert into public.referral_privacy_request_history (
    case_number, event_type, previous_status, new_status,
    previous_assigned_admin_id, new_assigned_admin_id, actor_user_id, occurred_at
  ) values (
    p_case_number, 'personal_data_erased', request.status, request.status,
    request.assigned_admin_id, request.assigned_admin_id, auth.uid(), erased_at
  );

  perform public.write_referral_audit_event(
    auth.uid(),
    'privacy.participant_personal_data_anonymized',
    'privacy_data_action',
    action_id::text,
    jsonb_build_object(
      'case_number', p_case_number,
      'target_type', 'participant',
      'changed_fields', array['auth.users.email', 'auth.users.phone',
        'auth.users.raw_user_meta_data', 'auth.users.encrypted_password',
        'auth.users.email_change', 'auth.users.phone_change',
        'auth.users.confirmation_token', 'auth.users.recovery_token',
        'auth.users.email_change_token_new', 'auth.users.email_change_token_current',
        'auth.users.phone_change_token', 'auth.users.reauthentication_token',
        'auth.identities', 'auth.sessions', 'auth.mfa_factors', 'auth.one_time_tokens']
    )
  );

  return jsonb_build_object(
    'actionId', action_id::text,
    'subjectType', 'participant',
    'changedFields', array['auth.users.email', 'auth.users.phone',
      'auth.users.raw_user_meta_data', 'auth.users.encrypted_password',
      'auth.users.email_change', 'auth.users.phone_change',
      'auth.users.confirmation_token', 'auth.users.recovery_token',
      'auth.users.email_change_token_new', 'auth.users.email_change_token_current',
      'auth.users.phone_change_token', 'auth.users.reauthentication_token',
      'auth.identities', 'auth.sessions', 'auth.mfa_factors', 'auth.one_time_tokens'],
    'occurredAt', to_char(erased_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
end;
$$;

alter function public.referral_privacy_request_create(text) owner to postgres;
alter function public.referral_privacy_request_list(bigint, integer) owner to postgres;
alter function public.referral_privacy_request_history(bigint) owner to postgres;
alter function public.referral_privacy_request_verify_identity(bigint, text, uuid) owner to postgres;
alter function public.referral_privacy_request_update(bigint, bigint, text, uuid, text) owner to postgres;
alter function public.referral_privacy_erase_referral(bigint) owner to postgres;
alter function public.referral_privacy_erase_participant(bigint) owner to postgres;

revoke all on function public.referral_privacy_request_create(text)
  from public, anon, authenticated, service_role;
revoke all on function public.referral_privacy_request_list(bigint, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.referral_privacy_request_history(bigint)
  from public, anon, authenticated, service_role;
revoke all on function public.referral_privacy_request_verify_identity(bigint, text, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.referral_privacy_request_update(bigint, bigint, text, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.referral_privacy_erase_referral(bigint)
  from public, anon, authenticated, service_role;
revoke all on function public.referral_privacy_erase_participant(bigint)
  from public, anon, authenticated, service_role;

create role referral_privacy_requests_api nologin noinherit nocreatedb nocreaterole
  noreplication nobypassrls;
alter role referral_privacy_requests_api set statement_timeout = '5s';
alter role referral_privacy_requests_api set idle_in_transaction_session_timeout = '10s';
grant usage on schema public to referral_privacy_requests_api;
grant execute on function public.referral_privacy_request_create(text)
  to referral_privacy_requests_api;
grant execute on function public.referral_privacy_request_list(bigint, integer)
  to referral_privacy_requests_api;
grant execute on function public.referral_privacy_request_history(bigint)
  to referral_privacy_requests_api;
grant execute on function public.referral_privacy_request_verify_identity(bigint, text, uuid)
  to referral_privacy_requests_api;
grant execute on function public.referral_privacy_request_update(bigint, bigint, text, uuid, text)
  to referral_privacy_requests_api;
grant execute on function public.referral_privacy_erase_referral(bigint)
  to referral_privacy_requests_api;
grant execute on function public.referral_privacy_erase_participant(bigint)
  to referral_privacy_requests_api;

create or replace function public.referral_current_participant_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.referral_participants participant
    join auth.users account on account.id = participant.user_id
    where participant.user_id = auth.uid()
      and participant.privacy_erased_at is null
      and account.deleted_at is null
  );
$$;

alter function public.referral_current_participant_active() owner to postgres;
revoke all on function public.referral_current_participant_active()
  from public, anon, service_role;
grant execute on function public.referral_current_participant_active()
  to authenticated;

drop policy referral_participants_select_self on public.referral_participants;
create policy referral_participants_select_self
  on public.referral_participants for select to authenticated
  using (user_id = (select auth.uid()) and privacy_erased_at is null);

drop policy referrals_select_owner on public.referrals;
create policy referrals_select_owner
  on public.referrals for select to authenticated
  using (
    referrer_id = (select auth.uid())
    and (select public.referral_current_participant_active())
  );

drop policy referral_status_history_select_owner on public.referral_status_history;
create policy referral_status_history_select_owner
  on public.referral_status_history for select to authenticated
  using (
    (select public.referral_current_participant_active())
    and exists (
      select 1
      from public.referrals referral
      where referral.id = referral_id and referral.referrer_id = (select auth.uid())
    )
  );

drop policy participant_consents_select_owner on public.participant_consents;
create policy participant_consents_select_owner
  on public.participant_consents for select to authenticated
  using (
    participant_id = (select auth.uid())
    and (select public.referral_current_participant_active())
  );

drop policy referral_consents_select_owner on public.referral_consents;
create policy referral_consents_select_owner
  on public.referral_consents for select to authenticated
  using (
    (select public.referral_current_participant_active())
    and exists (
      select 1
      from public.referrals referral
      where referral.id = referral_id and referral.referrer_id = (select auth.uid())
    )
  );

drop policy referral_reward_qualifications_select_owner on public.referral_reward_qualifications;
create policy referral_reward_qualifications_select_owner
  on public.referral_reward_qualifications for select to authenticated
  using (
    (select public.referral_current_participant_active())
    and exists (
      select 1
      from public.referrals referral
      where referral.id = referral_id and referral.referrer_id = (select auth.uid())
    )
  );

drop policy referral_reward_payments_select_owner on public.referral_reward_payments;
create policy referral_reward_payments_select_owner
  on public.referral_reward_payments for select to authenticated
  using (
    (select public.referral_current_participant_active())
    and exists (
      select 1
      from public.referral_reward_qualifications qualification
      join public.referrals referral on referral.id = qualification.referral_id
      where qualification.id = qualification_id and referral.referrer_id = (select auth.uid())
    )
  );

create or replace function public.get_active_referral_submission_policy(p_locale text)
returns table (policy_version text, notice_text text, consent_text text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_locale not in ('en', 'tr', 'fr', 'sw')
    or not public.referral_current_participant_active()
  then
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
  if auth.uid() is null or auth.uid() is distinct from new.referrer_id
    or not public.referral_current_participant_active()
  then
    raise exception using errcode = '42501', message = 'Referral actor must match the authenticated referrer.';
  end if;
  perform public.write_referral_audit_event(
    auth.uid(), 'referral.created', 'referral', new.id::text,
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
  if auth.uid() is null or auth.uid() is distinct from new.participant_id
    or not public.referral_current_participant_active()
  then
    raise exception using errcode = '42501', message = 'Consent actor must match the authenticated participant.';
  end if;
  if tg_op = 'INSERT' then
    perform public.write_referral_audit_event(
      auth.uid(), 'participant.consent_recorded', 'participant',
      new.participant_id::text,
      jsonb_build_object(
        'consent_type', new.consent_type,
        'policy_version', new.policy_version,
        'locale', new.locale
      )
    );
  else
    if old.withdrawn_at is not null or new.withdrawn_at is null
      or old.participant_id is distinct from new.participant_id
      or old.consent_type is distinct from new.consent_type
      or old.policy_version is distinct from new.policy_version
      or old.locale is distinct from new.locale
      or old.consented_at is distinct from new.consented_at
    then
      raise exception using errcode = '42501',
        message = 'Consent records may only be withdrawn once by their participant.';
    end if;
    perform public.write_referral_audit_event(
      auth.uid(), 'participant.consent_withdrawn', 'participant',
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
  if auth.uid() is null or auth.uid() is distinct from new.consented_by
    or not public.referral_current_participant_active()
  then
    raise exception using errcode = '42501',
      message = 'Consent actor must match the authenticated participant.';
  end if;
  perform public.write_referral_audit_event(
    auth.uid(), 'referral.consent_recorded', 'referral', new.referral_id::text,
    jsonb_build_object(
      'consent_type', new.consent_type,
      'policy_version', new.policy_version,
      'locale', new.locale
    )
  );
  return new;
end;
$$;

commit;
