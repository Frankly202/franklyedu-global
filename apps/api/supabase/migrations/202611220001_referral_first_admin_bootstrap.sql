begin;

create schema referral_first_admin authorization postgres;
revoke all on schema referral_first_admin
  from public, anon, authenticated, service_role;

create unique index referral_first_admin_events_once
  on public.referral_audit_events (event_type)
  where event_type in (
    'administrator.first_bootstrap_authorized',
    'administrator.first_bootstrapped'
  );

create function referral_first_admin.authorize(
  p_target uuid,
  p_operator text,
  p_reference text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  approver oid;
  operator_oid oid;
begin
  select r.oid into approver
  from pg_catalog.pg_roles r
  where r.rolname = session_user
    and r.rolcanlogin
    and not r.rolsuper
    and not r.rolcreaterole
    and not r.rolbypassrls
    and not r.rolreplication;

  if approver is null
    or session_user::text !~ '^[A-Za-z_][A-Za-z0-9_]{0,62}$'
    or auth.uid() is not null
    or not exists (
      select 1
      from pg_catalog.pg_proc p,
           pg_catalog.aclexplode(p.proacl) a
      where p.oid = 'referral_first_admin.authorize(uuid,text,text)'::regprocedure
        and a.grantee = approver
        and a.privilege_type = 'EXECUTE'
    )
    or pg_has_role(session_user, 'postgres', 'MEMBER')
    or pg_has_role(session_user, 'service_role', 'MEMBER')
    or pg_has_role(session_user, 'authenticator', 'MEMBER')
    or pg_has_role(session_user, 'authenticated', 'MEMBER')
    or pg_has_role(session_user, 'anon', 'MEMBER')
    or has_table_privilege(approver, 'public.referral_participants', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(approver, 'public.referral_participants', 'INSERT,UPDATE')
    or has_table_privilege(approver, 'public.referral_audit_events', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(approver, 'public.referral_audit_events', 'INSERT,UPDATE')
    or has_table_privilege(approver, 'auth.users', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(approver, 'auth.users', 'INSERT,UPDATE')
  then
    raise exception 'Bootstrap approver is not authorized.' using errcode = '42501';
  end if;

  if p_target is null or p_operator is null or p_reference is null
    or p_operator !~ '^[A-Za-z_][A-Za-z0-9_]{0,62}$'
    or p_reference !~ '^[A-Za-z0-9._:/-]{1,64}$'
  then
    raise exception 'Invalid bootstrap input.' using errcode = '22023';
  end if;

  select r.oid into operator_oid
  from pg_catalog.pg_roles r
  where r.rolname::text = p_operator
    and r.rolcanlogin
    and not r.rolsuper
    and not r.rolcreaterole
    and not r.rolbypassrls
    and not r.rolreplication;

  if operator_oid is null
    or pg_has_role(operator_oid, 'postgres', 'MEMBER')
    or pg_has_role(operator_oid, 'service_role', 'MEMBER')
    or pg_has_role(operator_oid, 'authenticator', 'MEMBER')
    or pg_has_role(operator_oid, 'authenticated', 'MEMBER')
    or pg_has_role(operator_oid, 'anon', 'MEMBER')
    or has_table_privilege(operator_oid, 'public.referral_participants', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(operator_oid, 'public.referral_participants', 'INSERT,UPDATE')
    or has_table_privilege(operator_oid, 'public.referral_audit_events', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(operator_oid, 'public.referral_audit_events', 'INSERT,UPDATE')
    or has_table_privilege(operator_oid, 'auth.users', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(operator_oid, 'auth.users', 'INSERT,UPDATE')
  then
    raise exception 'Bootstrap operator is not eligible.' using errcode = '42501';
  end if;

  lock table public.referral_participants in share row exclusive mode;

  if exists (
    select 1 from public.referral_participants p
    where p.role = 'admin' or p.user_id = p_target
  ) or exists (
    select 1 from public.referral_audit_events e
    where e.event_type in (
      'administrator.first_bootstrap_authorized',
      'administrator.first_bootstrapped'
    ) or (
      e.event_type = 'participant.role_changed'
      and e.changes ->> 'new_role' = 'admin'
    )
  ) then
    raise exception 'First-admin bootstrap is unavailable.' using errcode = '55000';
  end if;

  perform 1 from auth.users u
  where u.id = p_target
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and not u.is_anonymous
    and (u.banned_until is null or u.banned_until <= now())
  for update;
  if not found then
    raise exception 'Target authentication account is not eligible.' using errcode = '22023';
  end if;

  insert into public.referral_audit_events (
    actor_user_id, event_type, entity_type, entity_id, changes
  ) values (
    null,
    'administrator.first_bootstrap_authorized',
    'participant',
    p_target::text,
    jsonb_build_object(
      'database_approver', session_user,
      'database_operator', p_operator,
      'operator_oid', operator_oid::text,
      'approval_reference', p_reference
    )
  );

  execute format('grant usage on schema referral_first_admin to %I', p_operator);
  execute format(
    'grant execute on function referral_first_admin.provision() to %I', p_operator
  );
  execute format(
    'revoke execute on function referral_first_admin.authorize(uuid,text,text) from %I',
    session_user
  );
  if session_user::text <> p_operator then
    execute format('revoke usage on schema referral_first_admin from %I', session_user);
  end if;
end;
$$;

create function referral_first_admin.provision()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  operator_oid oid;
  target_id uuid;
  approved_operator text;
  approved_oid text;
  approval_reference text;
begin
  select r.oid into operator_oid
  from pg_catalog.pg_roles r
  where r.rolname = session_user
    and r.rolcanlogin
    and not r.rolsuper
    and not r.rolcreaterole
    and not r.rolbypassrls
    and not r.rolreplication;

  if operator_oid is null
    or session_user::text !~ '^[A-Za-z_][A-Za-z0-9_]{0,62}$'
    or auth.uid() is not null
    or not exists (
      select 1
      from pg_catalog.pg_proc p,
           pg_catalog.aclexplode(p.proacl) a
      where p.oid = 'referral_first_admin.provision()'::regprocedure
        and a.grantee = operator_oid
        and a.privilege_type = 'EXECUTE'
    )
    or pg_has_role(session_user, 'postgres', 'MEMBER')
    or pg_has_role(session_user, 'service_role', 'MEMBER')
    or pg_has_role(session_user, 'authenticator', 'MEMBER')
    or pg_has_role(session_user, 'authenticated', 'MEMBER')
    or pg_has_role(session_user, 'anon', 'MEMBER')
    or has_table_privilege(operator_oid, 'public.referral_participants', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(operator_oid, 'public.referral_participants', 'INSERT,UPDATE')
    or has_table_privilege(operator_oid, 'public.referral_audit_events', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(operator_oid, 'public.referral_audit_events', 'INSERT,UPDATE')
    or has_table_privilege(operator_oid, 'auth.users', 'INSERT,UPDATE,DELETE,TRUNCATE')
    or has_any_column_privilege(operator_oid, 'auth.users', 'INSERT,UPDATE')
  then
    raise exception 'Bootstrap operator is not authorized.' using errcode = '42501';
  end if;

  lock table public.referral_participants in share row exclusive mode;

  select e.entity_id::uuid, e.changes ->> 'database_operator',
         e.changes ->> 'operator_oid', e.changes ->> 'approval_reference'
  into target_id, approved_operator, approved_oid, approval_reference
  from public.referral_audit_events e
  where e.event_type = 'administrator.first_bootstrap_authorized'
    and e.entity_type = 'participant'
    and e.actor_user_id is null;

  if not found or approved_operator is distinct from session_user::text
    or approved_oid is distinct from operator_oid::text
    or approval_reference is null
  then
    raise exception 'Approved bootstrap request is unavailable.' using errcode = '42501';
  end if;

  if exists (select 1 from public.referral_participants p where p.role = 'admin')
    or exists (
      select 1 from public.referral_audit_events e
      where e.event_type = 'administrator.first_bootstrapped'
         or (
           e.event_type = 'participant.role_changed'
           and e.changes ->> 'new_role' = 'admin'
         )
    )
  then
    raise exception 'First-admin bootstrap is unavailable.' using errcode = '55000';
  end if;

  perform 1 from auth.users u
  where u.id = target_id
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and not u.is_anonymous
    and (u.banned_until is null or u.banned_until <= now())
  for update;
  if not found then
    raise exception 'Target authentication account is not eligible.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.referral_participants p where p.user_id = target_id
  ) then
    raise exception 'Target already has a participant account.' using errcode = '55000';
  end if;

  insert into public.referral_participants (user_id, role)
  values (target_id, 'admin');

  insert into public.referral_audit_events (
    actor_user_id, event_type, entity_type, entity_id, changes
  ) values (
    null,
    'administrator.first_bootstrapped',
    'participant',
    target_id::text,
    jsonb_build_object(
      'database_operator', session_user,
      'approval_reference', approval_reference,
      'created_participant_row', true
    )
  );

  execute format('revoke execute on function referral_first_admin.provision() from %I', session_user);
  execute format('revoke usage on schema referral_first_admin from %I', session_user);
end;
$$;

alter function referral_first_admin.authorize(uuid, text, text) owner to postgres;
alter function referral_first_admin.provision() owner to postgres;
revoke all on function referral_first_admin.authorize(uuid, text, text)
  from public, anon, authenticated, service_role;
revoke all on function referral_first_admin.provision()
  from public, anon, authenticated, service_role;

commit;
