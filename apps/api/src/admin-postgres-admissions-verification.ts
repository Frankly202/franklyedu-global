import type { Pool, PoolClient } from "pg";
import { parseVerifiedSession } from "./admin-session.js";
import type { AdminAuthorizationContext } from "./admin-auth.js";
import {
  AdmissionVerificationConflict,
  AdmissionVerificationDenied,
  AdmissionVerificationInvalid,
  type AdminAdmissionVerificationOperations,
  type ManualVerificationType,
} from "./admin-admissions-verification.js";

export function createAdminPostgresAdmissionsVerification(
  pool: Pool,
): AdminAdmissionVerificationOperations {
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
      await client.query("set local role referral_admin_verification_api");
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
            "Manual verification transaction failed.",
          );
        }
      }
      if (error instanceof Error && "code" in error) {
        if (error.code === "42501")
          throw new AdmissionVerificationDenied(
            "Manual verification unavailable.",
          );
        if (error.code === "P1201")
          throw new AdmissionVerificationConflict(
            "Manual verification already recorded.",
          );
        if (error.code === "22023")
          throw new AdmissionVerificationInvalid(
            "Invalid manual verification.",
          );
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
          "select public.referral_admin_manual_verification_history($1::uuid) as history",
          [referralId],
        );
        if (result.rowCount !== 1)
          throw new Error("Manual verification history unavailable.");
        return result.rows[0].history;
      }),
    confirm: (context, referralId, type: ManualVerificationType) =>
      transaction(context, async (client) => {
        await client.query(
          "select public.referral_admin_manual_verification_confirm($1::uuid, $2)",
          [referralId, type],
        );
      }),
  };
}
