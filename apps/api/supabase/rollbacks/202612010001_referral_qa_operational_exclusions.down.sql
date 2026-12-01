begin;

create or replace function public.referral_admin_payment_totals()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.referral_admin_read_allowed() then (
    select coalesce(
      jsonb_agg(jsonb_build_object('currency', totals.currency, 'amount', totals.amount)
        order by totals.currency),
      '[]'::jsonb
    )
    from (
      select payment.currency, sum(payment.amount)::text as amount
      from public.referral_reward_payments payment
      group by payment.currency
    ) totals
  ) else null end;
$$;

alter function public.referral_admin_payment_totals() owner to postgres;
revoke all on function public.referral_admin_payment_totals()
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_payment_totals() to referral_admin_read;

drop table if exists public.referral_qa_exclusions;

commit;
