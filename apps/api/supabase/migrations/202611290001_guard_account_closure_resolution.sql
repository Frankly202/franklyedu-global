begin;

create function public.guard_account_closure_resolution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.request_type = 'account_closure'
    and new.status = 'resolved'
    and new.resolution_code = 'fulfilled'
    and (
      tg_op = 'INSERT'
      or old.status is distinct from 'resolved'
      or old.resolution_code is distinct from 'fulfilled'
    )
  then
    raise exception using
      errcode = 'P1202',
      message = 'Account closure cannot be fulfilled until access deactivation is implemented.';
  end if;
  return new;
end;
$$;

alter function public.guard_account_closure_resolution() owner to postgres;
revoke all on function public.guard_account_closure_resolution()
  from public, anon, authenticated, service_role;

create trigger referral_privacy_account_closure_guard
  before insert or update on public.referral_privacy_requests
  for each row execute function public.guard_account_closure_resolution();

commit;
