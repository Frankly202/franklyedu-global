begin;

do $$
begin
  if to_regprocedure('public.referral_admin_reward_decide(uuid,text,text,text)') is not null then
    raise exception 'Rollback refused: remove the dependent reward decision migration first.';
  end if;
  if exists (select 1 from public.referral_manual_verification_history)
    or exists (
      select 1 from public.referral_audit_events
      where event_type in (
        'referral.admission_confirmed',
        'referral.registration_confirmed'
      )
    )
    or exists (
      select 1 from public.referrals
      where admission_confirmation_status <> 'unconfirmed'
        or registration_confirmation_status <> 'unconfirmed'
    )
  then
    raise exception 'Rollback refused: manual verification history must be preserved.';
  end if;
end;
$$;

drop function public.referral_admin_manual_verification_confirm(uuid, text);
drop function public.referral_admin_manual_verification_history(uuid);
drop trigger referral_manual_verification_history_insert_guard
  on public.referral_manual_verification_history;
drop function public.guard_referral_manual_verification_history_insert();
drop trigger referral_manual_confirmation_guard on public.referrals;
drop function public.guard_referral_manual_confirmation();
drop trigger referral_manual_verification_history_truncate_immutable
  on public.referral_manual_verification_history;
drop trigger referral_manual_verification_history_row_immutable
  on public.referral_manual_verification_history;
drop function public.reject_referral_manual_verification_history_mutation();
drop table public.referral_manual_verification_history;
alter table public.referrals
  drop column registration_confirmation_status,
  drop column admission_confirmation_status;
drop type public.referral_manual_confirmation_status;
revoke execute on function public.referral_admin_read_allowed()
  from referral_admin_verification_api;
revoke usage on schema public from referral_admin_verification_api;
drop role referral_admin_verification_api;

commit;
