import type { Pool, PoolClient, QueryResultRow } from "pg";

import { parseVerifiedSession } from "./admin-session.js";
import type { AdminAuthorizationContext } from "./admin-auth.js";
import {
  type AdminOverview,
  type AdminReadQuery,
  type AdminReadService,
  type AdminReadServices,
} from "./admin-read.js";
function rewardStatement(includeRewardStates: boolean): string {
  return `
    select q.id::text as "id",
      to_char(q.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "createdAt",
      r.reference as "referralReference", q.decision::text as "decision",
      q.reward_amount::float8 as "amount", q.currency as "currency"
      ${includeRewardStates ? ', q.approval_status as "approvalStatus", public.referral_admin_reward_paid(q.id) as "paid"' : ""}
    from public.referral_reward_qualifications q
    join public.referrals r on r.id = q.referral_id
    where ($1::text is null or q.decision::text = $1)
      and ($2::timestamptz is null or (q.created_at, q.id) < ($2::timestamptz, $3::uuid))
      and not exists (
        select 1 from public.referral_qa_exclusions qa
        where (qa.entity_type = 'reward_qualification' and qa.entity_id = q.id::text)
           or (qa.entity_type = 'referral' and qa.entity_id = q.referral_id::text)
      )
    order by q.created_at desc, q.id desc limit $4::integer`;
}
const statements = {
  referrals: `
    select r.id::text as "id",
      to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "createdAt",
      r.reference as "reference", r.admission_status::text as "status",
      r.review_status::text as "reviewStatus", r.review_revision::text as "reviewRevision"
    from public.referrals r
    where ($1::text is null or r.admission_status::text = $1)
      and ($2::timestamptz is null or (r.created_at, r.id) < ($2::timestamptz, $3::uuid))
      and not exists (
        select 1 from public.referral_qa_exclusions qa
        where qa.entity_type = 'referral' and qa.entity_id = r.id::text
      )
    order by r.created_at desc, r.id desc limit $4::integer`,
  duplicates: `
    select d.id::text as "id",
      to_char(d.flagged_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "createdAt",
      r.reference as "referralReference", candidate.reference as "matchedReferralReference",
      case when (r.created_at, r.id) <= (candidate.created_at, candidate.id)
        then r.reference else candidate.reference end as "earlierSubmissionReference",
      to_char(
        case when (r.created_at, r.id) <= (candidate.created_at, candidate.id)
          then r.created_at else candidate.created_at end at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
      ) as "earlierSubmissionAt",
      d.review_status::text as "status"
    from public.referral_duplicate_review_flags d
    join public.referrals r on r.id = d.referral_id
    join public.referrals candidate on candidate.id = d.candidate_referral_id
    where ($1::text is null or d.review_status::text = $1)
      and ($2::timestamptz is null or (d.flagged_at, d.id) < ($2::timestamptz, $3::bigint))
      and not exists (
        select 1 from public.referral_qa_exclusions qa
        where (qa.entity_type = 'duplicate_review' and qa.entity_id = d.id::text)
           or (qa.entity_type = 'referral' and qa.entity_id in (d.referral_id::text, d.candidate_referral_id::text))
      )
    order by d.flagged_at desc, d.id desc limit $4::integer`,
  rewards: rewardStatement(false),
  audit: `
    select e.id::text as "id",
      to_char(e.occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "occurredAt",
      e.event_type as "eventType", e.entity_type as "entityType",
      e.entity_id as "entityId", e.actor_user_id::text as "actorId",
      case when e.event_type in ('administrator.first_bootstrap_authorized', 'administrator.first_bootstrapped')
        then public.referral_admin_bootstrap_attribution(e.id) end as "attribution"
    from public.referral_audit_events e
    where ($1::text is null or e.entity_type = $1)
      and ($2::timestamptz is null or (e.occurred_at, e.id) < ($2::timestamptz, $3::bigint))
      and not exists (
        select 1 from public.referral_qa_exclusions qa
        where qa.entity_type = 'audit_event' and qa.entity_id = e.id::text
      )
    order by e.occurred_at desc, e.id desc limit $4::integer`,
} as const;

interface AuthorizationRow extends QueryResultRow {
  sessionUser: unknown;
  currentUser: unknown;
  allowed: unknown;
}

interface ReadRow extends QueryResultRow {
  eventType?: unknown;
  attribution?: unknown;
}

export function createAdminPostgresReadServices(
  pool: Pool,
  includeRewardStates = false,
): AdminReadServices {
  async function authorizedRead<T>(
    context: AdminAuthorizationContext,
    read: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const binding = parseVerifiedSession(
      context.userAccessToken,
      context.actorId,
    );
    if (!binding) throw new Error("Administrator identity is unavailable.");
    const client = await pool.connect();
    let transaction = false;
    let released = false;
    try {
      await client.query("begin isolation level repeatable read read only");
      transaction = true;
      await client.query("set local role referral_admin_read");
      await client.query(
        "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
        [
          binding.userId,
          JSON.stringify({
            sub: binding.userId,
            session_id: binding.sessionId,
          }),
        ],
      );
      const authorization = await client.query<AuthorizationRow>(
        `select session_user::text as "sessionUser", current_user::text as "currentUser",
            public.referral_admin_read_allowed() as "allowed"`,
      );
      const row = authorization.rows[0];
      if (
        authorization.rowCount !== 1 ||
        row?.sessionUser !== "referral_admin_read_api" ||
        row.currentUser !== "referral_admin_read" ||
        row.allowed !== true
      )
        throw new Error("Administrator database access is unavailable.");

      const result = await read(client);
      await client.query("commit");
      transaction = false;
      return result;
    } catch (error) {
      if (transaction) {
        try {
          await client.query("rollback");
        } catch (rollbackError) {
          client.release(true);
          released = true;
          throw new AggregateError(
            [error, rollbackError],
            "Administrator database transaction failed.",
          );
        }
      }
      throw error;
    } finally {
      if (!released) client.release();
    }
  }
  function service<F extends string>(
    resource: keyof typeof statements,
  ): AdminReadService<F> {
    return (context, query: AdminReadQuery<F>) =>
      authorizedRead(context, async (client) => {
        const statement =
          resource === "rewards" && includeRewardStates
            ? rewardStatement(true)
            : statements[resource];
        const result = await client.query<ReadRow>(statement, [
          query.filter,
          query.after?.timestamp ?? null,
          query.after?.id ?? null,
          query.limit + 1,
        ]);
        return {
          items:
            resource === "audit"
              ? result.rows.map(({ attribution, ...item }) =>
                  item.eventType ===
                    "administrator.first_bootstrap_authorized" ||
                  item.eventType === "administrator.first_bootstrapped"
                    ? { ...item, attribution }
                    : item,
                )
              : result.rows,
        };
      });
  }
  return {
    referrals: service("referrals"),
    duplicates: service("duplicates"),
    rewards: service("rewards"),
    audit: service("audit"),
    studentRewardPolicy: (context) =>
      authorizedRead(context, async (client) => {
        const result = await client.query(
          "select public.referral_admin_setting($1) as setting",
          ["student_reward"],
        );
        return result.rows[0]?.setting;
      }),
    partnerCommissionPolicy: (context) =>
      authorizedRead(context, async (client) => {
        const result = await client.query(
          "select public.referral_admin_setting($1) as setting",
          ["partner_commission"],
        );
        return result.rows[0]?.setting;
      }),
    overview: (context) =>
      authorizedRead(context, async (client) => {
        const result = await client.query(
          'select public.referral_admin_payment_totals() as "paidTotals"',
        );
        if (result.rowCount !== 1)
          throw new Error("Administrator payment totals are unavailable.");
        const overview: AdminOverview = { paidTotals: result.rows[0].paidTotals };
        try {
          const counts = await client.query<{
            participantAccounts: number | null;
            submittedReferrals: number | null;
            referralsAwaitingReview: number | null;
            confirmedRegistrations: number | null;
            approvedUnpaidRewards: number | null;
          }>(`
            select
              (select count(*)::integer from public.referrals r
                where not exists (select 1 from public.referral_qa_exclusions qa where qa.entity_type = 'referral' and qa.entity_id = r.id::text)) as "submittedReferrals",
              (select count(*)::integer from public.referrals r
                where r.review_status = 'pending'
                  and not exists (select 1 from public.referral_qa_exclusions qa where qa.entity_type = 'referral' and qa.entity_id = r.id::text)) as "referralsAwaitingReview",
              (select count(*)::integer from public.referral_reward_qualifications q
                where q.decision = 'qualified' and q.approval_status = 'approved'
                  and not public.referral_admin_reward_paid(q.id)
                  and not exists (select 1 from public.referral_qa_exclusions qa where (qa.entity_type = 'reward_qualification' and qa.entity_id = q.id::text) or (qa.entity_type = 'referral' and qa.entity_id = q.referral_id::text))) as "approvedUnpaidRewards",
              (select count(distinct e.entity_id)::integer from public.referral_audit_events e
                where e.event_type = 'referral.registration_confirmed'
                  and not exists (select 1 from public.referral_qa_exclusions qa where (qa.entity_type = 'audit_event' and qa.entity_id = e.id::text) or (qa.entity_type = 'referral' and qa.entity_id = e.entity_id))) as "confirmedRegistrations",
              (select count(distinct e.actor_user_id)::integer from public.referral_audit_events e
                where e.event_type = 'participant.account_bootstrapped'
                  and not exists (select 1 from public.referral_qa_exclusions qa where (qa.entity_type = 'audit_event' and qa.entity_id = e.id::text) or (qa.entity_type = 'participant' and qa.entity_id = e.actor_user_id::text))) as "participantAccounts"
          `);
          if (counts.rowCount === 1) {
            const row = counts.rows[0];
            if (typeof row?.participantAccounts === "number")
              overview.participantAccounts = row.participantAccounts;
            if (typeof row?.submittedReferrals === "number")
              overview.submittedReferrals = row.submittedReferrals;
            if (typeof row?.referralsAwaitingReview === "number")
              overview.referralsAwaitingReview = row.referralsAwaitingReview;
            if (typeof row?.confirmedRegistrations === "number")
              overview.confirmedRegistrations = row.confirmedRegistrations;
            if (typeof row?.approvedUnpaidRewards === "number")
              overview.approvedUnpaidRewards = row.approvedUnpaidRewards;
          }
        } catch {
          // If schema columns or functions are unavailable, return the base payment totals.
        }
        return overview;
      }),
  };
}
