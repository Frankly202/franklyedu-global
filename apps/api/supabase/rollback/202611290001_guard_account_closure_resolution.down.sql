-- Rolling back removes the safeguard against falsely fulfilled account closures.
drop trigger referral_privacy_account_closure_guard on public.referral_privacy_requests;
drop function public.guard_account_closure_resolution();
