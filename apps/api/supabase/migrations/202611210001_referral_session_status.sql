begin;

create function public.referral_current_session_exists()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  session_claim text := auth.jwt() ->> 'session_id';
begin
  if actor is null
    or session_claim is null
    or session_claim !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then
    return false;
  end if;

  return exists (
    select 1
    from auth.sessions s
    where s.id = session_claim::uuid
      and s.user_id = actor
  );
end;
$$;

alter function public.referral_current_session_exists() owner to postgres;

revoke all on function public.referral_current_session_exists()
  from public, anon, authenticated, service_role;
grant execute on function public.referral_current_session_exists()
  to authenticated;

commit;
