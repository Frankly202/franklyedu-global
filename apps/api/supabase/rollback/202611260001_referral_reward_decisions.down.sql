begin;

do $$
begin
  if to_regprocedure('public.referral_admin_reward_paid(uuid)') is not null then
    raise exception 'Rollback refused: remove the dependent reward read migration first.';
  end if;
  if exists (select 1 from public.referral_reward_decision_history)
    or exists (
      select 1 from public.referral_reward_qualifications
      where approval_status not in ('pending', 'legacy_unknown')
    )
    or exists (
      select 1 from public.referral_audit_events
      where event_type in ('reward.eligibility_recorded', 'reward.approval_recorded')
    )
  then
    raise exception 'Rollback refused: reward decision history must be preserved.';
  end if;
end;
$$;

drop function public.referral_admin_reward_decide(uuid, text, text, text);
drop function public.referral_admin_reward_history(uuid);
drop trigger referral_reward_payment_approval_guard on public.referral_reward_payments;
drop function public.guard_reward_payment_approval();
drop trigger referral_reward_qualification_guard on public.referral_reward_qualifications;
drop function public.enforce_reward_qualification();
alter function public.enforce_reward_qualification_legacy() rename to enforce_reward_qualification;
create trigger referral_reward_qualification_guard
  before insert or update on public.referral_reward_qualifications
  for each row execute function public.enforce_reward_qualification();
drop trigger reward_decision_history_no_truncate on public.referral_reward_decision_history;
drop trigger reward_decision_history_immutable on public.referral_reward_decision_history;
drop function public.reject_reward_decision_history_mutation();
drop table public.referral_reward_decision_history;
alter table public.referral_reward_qualifications drop column approval_status;
revoke execute on function public.referral_admin_read_allowed() from referral_admin_reward_api;
revoke usage on schema public from referral_admin_reward_api;
drop role referral_admin_reward_api;

commit;
