begin;

drop policy if exists referral_qa_exclusions_admin_read
  on public.referral_qa_exclusions;

commit;
