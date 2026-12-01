begin;

create function public.referral_admin_record_payment(
  p_referral_id uuid,
  p_paid_at timestamptz,
  p_internal_reference text default null
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  referral public.referrals%rowtype;
  qualification public.referral_reward_qualifications%rowtype;
begin
  if session_user <> 'referral_admin_reward_api' or not public.referral_admin_read_allowed()
    or auth.uid() is null
  then
    raise exception using errcode = '42501', message = 'Reward payment unavailable.';
  end if;

  if p_paid_at is null or p_paid_at > now() + interval '5 minutes' then
    raise exception using errcode = '22023', message = 'Invalid payment timestamp.';
  end if;

  if p_internal_reference is not null and length(btrim(p_internal_reference)) > 120 then
    raise exception using errcode = '22023', message = 'Invalid internal reference.';
  end if;

  select * into referral from public.referrals where id = p_referral_id for update;
  if not found or referral.referrer_id = auth.uid() then
    raise exception using errcode = '42501', message = 'Reward payment unavailable.';
  end if;

  if referral.registration_confirmation_status <> 'confirmed' then
    raise exception using errcode = 'P1201', message = 'Successful registration must be confirmed.';
  end if;

  select * into qualification from public.referral_reward_qualifications
    where referral_id = p_referral_id for update;
  if not found or qualification.decision <> 'qualified' or qualification.approval_status <> 'approved' then
    raise exception using errcode = 'P1201', message = 'Reward must be approved before payment.';
  end if;

  if exists (select 1 from public.referral_reward_payments p where p.qualification_id = qualification.id) then
    raise exception using errcode = 'P1201', message = 'Reward payment already recorded.';
  end if;

  insert into public.referral_reward_payments (
    qualification_id, paid_at, recorded_by, internal_reference
  ) values (
    qualification.id,
    p_paid_at,
    auth.uid(),
    nullif(btrim(p_internal_reference), '')
  );
end;
$$;
alter function public.referral_admin_record_payment(uuid, timestamptz, text) owner to postgres;
revoke all on function public.referral_admin_record_payment(uuid, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_record_payment(uuid, timestamptz, text)
  to referral_admin_reward_api;

commit;
