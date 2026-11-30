begin;

create role referral_admin_read nologin noinherit nocreatedb nocreaterole
  noreplication nobypassrls;

grant usage on schema public to referral_admin_read;

grant select (id, reference, admission_status, created_at)
  on public.referrals to referral_admin_read;
grant select (id, referral_id, candidate_referral_id, review_status, flagged_at)
  on public.referral_duplicate_review_flags to referral_admin_read;
grant select (id, referral_id, decision, reward_amount, currency, created_at)
  on public.referral_reward_qualifications to referral_admin_read;
grant select (id, actor_user_id, event_type, entity_type, entity_id, occurred_at)
  on public.referral_audit_events to referral_admin_read;

create function public.referral_admin_read_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.referral_current_session_exists()
    and exists (
      select 1
      from public.referral_participants p
      where p.user_id = auth.uid() and p.role = 'admin'
    );
$$;

alter function public.referral_admin_read_allowed() owner to postgres;
revoke all on function public.referral_admin_read_allowed()
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_read_allowed() to referral_admin_read;

create policy referrals_admin_read
  on public.referrals for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

create policy referral_duplicate_flags_admin_read
  on public.referral_duplicate_review_flags for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

create policy referral_reward_qualifications_admin_read
  on public.referral_reward_qualifications for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

create policy referral_audit_events_admin_read
  on public.referral_audit_events for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

commit;
