begin;

drop function if exists public.revoke_my_other_auth_sessions();
drop function if exists public.revoke_my_auth_session(uuid);
drop function if exists public.list_my_auth_sessions();

delete from public.referral_audit_events where entity_type = 'auth_session';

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
      'privacy_data_action',
      'student_application'
    )
  );

commit;
