begin;

drop function public.referral_admin_reward_paid(uuid);
revoke select (approval_status) on public.referral_reward_qualifications from referral_admin_read;

commit;
