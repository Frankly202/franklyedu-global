begin;

-- Drop RLS policies
drop policy if exists student_application_status_history_admin_read on public.student_application_status_history;
drop policy if exists student_application_status_history_owner_select on public.student_application_status_history;
drop policy if exists student_applications_admin_read on public.student_applications;
drop policy if exists student_applications_owner_select on public.student_applications;

-- Drop RPCs and helper functions
drop function if exists public.submit_student_application(
  text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text, text
);
drop function if exists public.is_valid_student_application_transition(
  public.student_application_status,
  public.student_application_status
);

-- Drop tables in dependency order
drop table if exists public.student_application_rate_limits;
drop table if exists public.student_application_idempotency;
drop table if exists public.student_application_status_history;
drop table if exists public.student_applications;

-- Drop enum type
drop type if exists public.student_application_status;

-- Drop NOLOGIN role if present
do $$
begin
  drop role if exists platform_admin_applications_api;
end
$$;

-- Restore prior referral_audit_events entity_type constraint
delete from public.referral_audit_events where entity_type = 'student_application';

alter table public.referral_audit_events
  drop constraint referral_audit_events_entity_type_check;

alter table public.referral_audit_events
  add constraint referral_audit_events_entity_type_check check (
    entity_type in (
      'participant',
      'referral',
      'duplicate_review',
      'reward_qualification',
      'reward_payment',
      'privacy_request',
      'privacy_data_action'
    )
  );

commit;
