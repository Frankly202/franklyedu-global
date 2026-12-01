begin;

do $$
begin
  if exists (
    select 1
    from public.referral_consents
    where policy_version = 'referral-privacy-v1.0'
  ) or exists (
    select 1
    from public.participant_consents
    where policy_version = 'referral-privacy-v1.0'
  ) then
    raise exception 'Cannot remove referral policy version with recorded consent history.';
  end if;
end;
$$;

delete from public.referral_submission_policies
where policy_version = 'referral-privacy-v1.0';

commit;
