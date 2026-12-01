begin;

do $$
begin
  if exists (select 1 from public.referral_review_history)
    or exists (select 1 from public.referral_audit_events where event_type = 'referral.review_transition')
    or exists (select 1 from public.referrals where review_status <> 'pending' or review_revision <> 0)
  then
    raise exception 'Rollback refused: referral review history must be preserved.';
  end if;
end;
$$;

drop function public.referral_admin_review_transition(uuid, text, text, bigint, text);
drop function public.referral_admin_review_history(uuid);
drop trigger referral_review_transition_guard on public.referrals;
drop function public.guard_referral_review_transition();
drop trigger referral_review_history_truncate_immutable on public.referral_review_history;
drop trigger referral_review_history_row_immutable on public.referral_review_history;
drop function public.reject_referral_review_history_mutation();
drop table public.referral_review_history;
revoke select (review_status, review_revision) on public.referrals from referral_admin_read;
alter table public.referrals
  drop column review_revision,
  drop column review_status;
drop type public.referral_review_status;
revoke usage on schema public from referral_admin_review_api;
drop role referral_admin_review_api;
commit;
