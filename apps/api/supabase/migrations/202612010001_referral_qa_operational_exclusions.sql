begin;

create table if not exists public.referral_qa_exclusions (
  entity_type text not null check (
    entity_type in (
      'participant',
      'referral',
      'duplicate_review',
      'reward_qualification',
      'reward_payment',
      'audit_event'
    )
  ),
  entity_id text not null,
  reason text not null default 'qa_test_data',
  excluded_at timestamptz not null default now(),
  primary key (entity_type, entity_id)
);

alter table public.referral_qa_exclusions enable row level security;

revoke all on public.referral_qa_exclusions
  from public, anon, authenticated;

grant select on public.referral_qa_exclusions
  to referral_admin_read;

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
      join public.referral_reward_qualifications qual
        on qual.id = payment.qualification_id
      where not exists (
        select 1
        from public.referral_qa_exclusions qa
        where (qa.entity_type = 'reward_payment' and qa.entity_id = payment.id::text)
           or (qa.entity_type = 'reward_qualification' and qa.entity_id = payment.qualification_id::text)
           or (qa.entity_type = 'referral' and qa.entity_id = qual.referral_id::text)
      )
      group by payment.currency
    ) totals
  ) else null end;
$$;

alter function public.referral_admin_payment_totals() owner to postgres;
revoke all on function public.referral_admin_payment_totals()
  from public, anon, authenticated, service_role;
grant execute on function public.referral_admin_payment_totals() to referral_admin_read;

commit;
