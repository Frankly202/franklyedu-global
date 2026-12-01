begin;

drop policy referral_audit_events_admin_read on public.referral_audit_events;
drop policy referral_reward_qualifications_admin_read on public.referral_reward_qualifications;
drop policy referral_duplicate_flags_admin_read on public.referral_duplicate_review_flags;
drop policy referrals_admin_read on public.referrals;
drop function public.referral_admin_read_allowed();

revoke select (id, reference, admission_status, created_at)
  on public.referrals from referral_admin_read;
revoke select (id, referral_id, candidate_referral_id, review_status, flagged_at)
  on public.referral_duplicate_review_flags from referral_admin_read;
revoke select (id, referral_id, decision, reward_amount, currency, created_at)
  on public.referral_reward_qualifications from referral_admin_read;
revoke select (id, actor_user_id, event_type, entity_type, entity_id, occurred_at)
  on public.referral_audit_events from referral_admin_read;

revoke usage on schema public from referral_admin_read;
drop role referral_admin_read;

commit;
