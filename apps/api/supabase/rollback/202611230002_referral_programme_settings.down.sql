begin;

do $$
begin
  if exists (select 1 from public.referral_audit_events where entity_type = 'programme_setting')
    or exists (select 1 from public.referral_reward_qualifications where reward_amount <> 170.00 or currency <> 'EUR')
    or exists (select 1 from public.referral_reward_payments where amount <> 170.00 or currency <> 'EUR')
    or exists (select 1 from public.referral_programme_settings where revision <> 1)
    or (select count(*) from public.referral_programme_settings) <> 2
    or not exists (select 1 from public.referral_programme_settings
      where kind = 'student_reward' and amount = 170.00 and currency = 'EUR')
    or not exists (select 1 from public.referral_programme_settings
      where kind = 'partner_commission' and amount is null and currency is null)
  then
    raise exception 'Rollback refused: settings changes or non-default reward history must be preserved.';
  end if;
end;
$$;

drop trigger referral_payment_amount_snapshot on public.referral_reward_payments;
drop trigger referral_reward_amount_snapshot on public.referral_reward_qualifications;
drop function public.snapshot_referral_payment_amount();
drop function public.snapshot_referral_reward_amount();
alter table public.referral_reward_qualifications drop constraint referral_reward_qualifications_reward_amount_check;
alter table public.referral_reward_qualifications add constraint referral_reward_qualifications_reward_amount_check check (reward_amount = 170.00);
alter table public.referral_reward_payments drop constraint referral_reward_payments_amount_check;
alter table public.referral_reward_payments add constraint referral_reward_payments_amount_check check (amount = 170.00);
drop function public.referral_admin_setting(text);
drop function public.referral_admin_update_setting(text, numeric, text, bigint, text);
revoke usage on schema public from referral_admin_settings_api;
drop role referral_admin_settings_api;
alter table public.referral_audit_events drop constraint referral_audit_events_entity_type_check;
alter table public.referral_audit_events add constraint referral_audit_events_entity_type_check
  check (entity_type in ('participant', 'referral', 'duplicate_review', 'reward_qualification', 'reward_payment'));
drop table public.referral_programme_settings;
commit;
