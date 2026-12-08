begin;

drop function if exists public.admin_list_platform_activity(text, uuid, text, timestamptz, timestamptz, integer, integer);
drop function if exists public.admin_revoke_auth_session(uuid, text);
drop function if exists public.admin_list_auth_sessions(uuid, integer, integer);
drop function if exists public.admin_update_student_application_status(uuid, public.student_application_status, text, text);
drop function if exists public.admin_get_student_application_detail(uuid);
drop function if exists public.admin_list_student_applications(text, text, integer, integer);
drop function if exists public.admin_set_platform_user_status(uuid, public.platform_account_status, text);
drop function if exists public.admin_get_platform_user_detail(uuid);
drop function if exists public.admin_list_platform_users(text, text, integer, integer);
drop function if exists public.platform_admin_caller_verified();

commit;
