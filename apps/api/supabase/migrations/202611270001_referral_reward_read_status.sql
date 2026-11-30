begin;

grant select (approval_status) on public.referral_reward_qualifications to referral_admin_read;

create function public.referral_admin_reward_paid(p_qualification_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case when session_user = 'referral_admin_read_api'
    and public.referral_admin_read_allowed()
    then exists (
      select 1 from public.referral_reward_payments p
      where p.qualification_id = p_qualification_id
    )
    else null end;
$$;
alter function public.referral_admin_reward_paid(uuid) owner to postgres;
revoke all on function public.referral_admin_reward_paid(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_reward_paid(uuid) to referral_admin_read;

commit;
