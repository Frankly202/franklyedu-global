import type { Pool, PoolClient } from "pg";
import { parseVerifiedSession } from "./admin-session.js";
import type { AdminAuthorizationContext } from "./admin-auth.js";
import {
  ReferralReviewConflict,
  ReferralReviewDenied,
  ReferralReviewInvalid,
  type AdminReferralReviewOperations,
} from "./admin-referral-review.js";

export function createAdminPostgresReferralReview(
  pool: Pool,
): AdminReferralReviewOperations {
  async function transaction<T>(
    context: AdminAuthorizationContext,
    action: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const binding = parseVerifiedSession(
      context.userAccessToken,
      context.actorId,
    );
    if (!binding) throw new Error("Administrator identity is unavailable.");
    const client = await pool.connect();
    let active = false;
    let released = false;
    try {
      await client.query("begin");
      active = true;
      await client.query("set local role referral_admin_review_api");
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
      const result = await action(client);
      await client.query("commit");
      active = false;
      return result;
    } catch (error) {
      if (active) {
        try {
          await client.query("rollback");
        } catch (rollbackError) {
          client.release(true);
          released = true;
          throw new AggregateError(
            [error, rollbackError],
            "Referral review transaction failed.",
          );
        }
      }
      if (error instanceof Error && "code" in error) {
        if (error.code === "42501")
          throw new ReferralReviewDenied("Referral review unavailable.");
        if (error.code === "P1201")
          throw new ReferralReviewConflict("Referral review changed.");
        if (error.code === "22023")
          throw new ReferralReviewInvalid("Invalid referral review.");
      }
      throw error;
    } finally {
      if (!released) client.release();
    }
  }

  return {
    history: (context, referralId) =>
      transaction(context, async (client) => {
        const result = await client.query(
          "select public.referral_admin_review_history($1::uuid) as history",
          [referralId],
        );
        if (result.rowCount !== 1)
          throw new Error("Referral review history unavailable.");
        return result.rows[0].history;
      }),
    transition: (context, referralId, input) =>
      transaction(context, async (client) => {
        await client.query(
          "select public.referral_admin_review_transition($1::uuid, $2, $3, $4::bigint, $5)",
          [
            referralId,
            input.expectedStatus,
            input.nextStatus,
            input.revision,
            input.rationale,
          ],
        );
      }),
  };
}
