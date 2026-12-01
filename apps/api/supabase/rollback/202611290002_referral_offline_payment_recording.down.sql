begin;

revoke execute on function public.referral_admin_record_payment(uuid, timestamptz, text)
  from referral_admin_reward_api;
drop function if exists public.referral_admin_record_payment(uuid, timestamptz, text);

commit;
