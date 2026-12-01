begin;

drop policy if exists referral_qa_exclusions_admin_read
  on public.referral_qa_exclusions;

create policy referral_qa_exclusions_admin_read
  on public.referral_qa_exclusions for select to referral_admin_read
  using ((select public.referral_admin_read_allowed()));

commit;
