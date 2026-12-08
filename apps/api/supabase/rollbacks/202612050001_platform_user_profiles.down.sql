begin;

drop policy if exists platform_account_policies_admin_read on public.platform_account_policies;
drop policy if exists platform_account_consents_admin_read on public.platform_account_consents;
drop policy if exists platform_account_consents_owner_select on public.platform_account_consents;
drop policy if exists user_profiles_admin_read on public.user_profiles;
drop policy if exists user_profiles_owner_select on public.user_profiles;

drop function if exists public.upsert_my_user_profile(text, text, text, text);
drop function if exists public.register_platform_account(text, text, boolean, text);
drop function if exists public.get_active_platform_account_policy(text);
drop function if exists public.platform_account_is_active();

drop table if exists public.platform_account_consents;
drop table if exists public.platform_account_policies;
drop table if exists public.user_profiles;

drop type if exists public.platform_account_status;

drop role if exists platform_admin_users_api;

commit;
