import type { Pool, PoolClient } from "pg";
import { parseVerifiedSession } from "./admin-session.js";
import type { AdminAuthorizationContext } from "./admin-auth.js";
import {
  RewardConflict,
  RewardDenied,
  RewardInvalid,
  type AdminRewardOperations,
} from "./admin-reward-decisions.js";

export function createAdminPostgresRewardDecisions(
  pool: Pool,
): AdminRewardOperations {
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
      await client.query("set local role referral_admin_reward_api");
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
            "Reward decision transaction failed.",
          );
        }
      }
      if (error instanceof Error && "code" in error) {
        if (error.code === "42501")
          throw new RewardDenied("Reward decision unavailable.");
        if (error.code === "P1201")
          throw new RewardConflict(
            "Reward decision changed or is unavailable.",
          );
        if (error.code === "22023")
          throw new RewardInvalid("Invalid reward decision.");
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
          "select public.referral_admin_reward_history($1::uuid) as history",
          [referralId],
        );
        if (result.rowCount !== 1)
          throw new Error("Reward history unavailable.");
        return result.rows[0].history;
      }),
    decide: (context, referralId, input) =>
      transaction(context, async (client) => {
        await client.query(
          "select public.referral_admin_reward_decide($1::uuid,$2,$3,$4)",
          [referralId, input.stage, input.outcome, input.rationale],
        );
      }),
    recordPayment: (context, referralId, input) =>
      transaction(context, async (client) => {
        await client.query(
          "select public.referral_admin_record_payment($1::uuid,$2::timestamptz,$3)",
          [referralId, input.paidAt, input.internalReference ?? null],
        );
      }),
  };
}
