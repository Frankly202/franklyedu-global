begin;

create role referral_admin_read_api nologin noinherit nocreatedb nocreaterole
  noreplication nobypassrls;
grant referral_admin_read to referral_admin_read_api with inherit false, set true;
alter role referral_admin_read_api set default_transaction_read_only = on;
alter role referral_admin_read_api set statement_timeout = '5s';
alter role referral_admin_read_api set idle_in_transaction_session_timeout = '10s';

create function public.referral_admin_bootstrap_attribution(p_event_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case e.event_type
    when 'administrator.first_bootstrap_authorized' then jsonb_build_object(
      'databaseApprover', e.changes ->> 'database_approver',
      'databaseOperator', e.changes ->> 'database_operator',
      'approvalReference', e.changes ->> 'approval_reference'
    )
    when 'administrator.first_bootstrapped' then jsonb_build_object(
      'databaseOperator', e.changes ->> 'database_operator',
      'approvalReference', e.changes ->> 'approval_reference'
    )
  end
  from public.referral_audit_events e
  where e.id = p_event_id
    and e.entity_type = 'participant'
    and e.actor_user_id is null
    and e.event_type in (
      'administrator.first_bootstrap_authorized',
      'administrator.first_bootstrapped'
    )
    and public.referral_admin_read_allowed();
$$;

alter function public.referral_admin_bootstrap_attribution(bigint) owner to postgres;
revoke all on function public.referral_admin_bootstrap_attribution(bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_bootstrap_attribution(bigint)
  to referral_admin_read;

create function public.prevent_referral_pagination_key_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.id is distinct from new.id
    or (to_jsonb(old) -> tg_argv[0]) is distinct from (to_jsonb(new) -> tg_argv[0])
  then
    raise exception using errcode = '23514', message = 'Pagination keys are immutable.';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_referral_pagination_key_change()
  from public, anon, authenticated, service_role;
create trigger referral_pagination_key_immutable
  before update of id, created_at on public.referrals
  for each row execute function public.prevent_referral_pagination_key_change('created_at');
create trigger referral_duplicate_pagination_key_immutable
  before update of id, flagged_at on public.referral_duplicate_review_flags
  for each row execute function public.prevent_referral_pagination_key_change('flagged_at');
create trigger referral_reward_pagination_key_immutable
  before update of id, created_at on public.referral_reward_qualifications
  for each row execute function public.prevent_referral_pagination_key_change('created_at');
create trigger referral_audit_pagination_key_immutable
  before update of id, occurred_at on public.referral_audit_events
  for each row execute function public.prevent_referral_pagination_key_change('occurred_at');

create index referrals_admin_created_id_idx on public.referrals (created_at desc, id desc);
create index referral_duplicate_admin_flagged_id_idx
  on public.referral_duplicate_review_flags (flagged_at desc, id desc);
create index referral_reward_admin_created_id_idx
  on public.referral_reward_qualifications (created_at desc, id desc);
create index referral_audit_admin_occurred_id_idx
  on public.referral_audit_events (occurred_at desc, id desc);

commit;
