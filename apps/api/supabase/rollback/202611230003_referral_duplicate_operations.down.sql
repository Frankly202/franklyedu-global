begin;

do $$
begin
  if exists (
    select 1 from public.referral_audit_events
    where entity_type = 'duplicate_review'
      and (event_type in ('duplicate.review_inconclusive', 'duplicate.review_corrected')
        or (event_type = 'duplicate.reviewed' and changes ? 'rationale'))
  ) then
    raise exception 'Rollback refused: duplicate review history must be preserved.';
  end if;
end;
$$;

drop function public.referral_admin_duplicate_decide(bigint, text, text, text, bigint, boolean);
drop function public.referral_admin_duplicate_history(bigint, bigint);
drop trigger referral_duplicate_operation_guard on public.referral_duplicate_review_flags;
drop function public.guard_duplicate_operation();
drop trigger referral_duplicate_initial_pending on public.referral_duplicate_review_flags;
drop function public.guard_duplicate_initial_pending();
create trigger referral_audit_duplicate_flag_review
  after update of review_status, reviewed_by, reviewed_at on public.referral_duplicate_review_flags
  for each row
  when (
    old.review_status is distinct from new.review_status
    or old.reviewed_by is distinct from new.reviewed_by
    or old.reviewed_at is distinct from new.reviewed_at
  )
  execute function public.audit_duplicate_review_flag();
grant update (review_status, reviewed_by, reviewed_at)
  on public.referral_duplicate_review_flags to service_role;
revoke usage on schema public from referral_admin_duplicate_api;
drop role referral_admin_duplicate_api;
commit;
