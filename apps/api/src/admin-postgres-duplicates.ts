import type { Pool, PoolClient } from "pg";
import { parseVerifiedSession } from "./admin-session.js";
import {
  DuplicateConflict,
  DuplicateDenied,
  DuplicateInvalid,
  type AdminDuplicateOperations,
} from "./admin-duplicates.js";
import type { AdminAuthorizationContext } from "./admin-auth.js";

export function createAdminPostgresDuplicates(
  pool: Pool,
): AdminDuplicateOperations {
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
            "Duplicate review transaction failed.",
          );
        }
      }
      if (error instanceof Error && "code" in error) {
        if (error.code === "42501")
          throw new DuplicateDenied("Duplicate review unavailable.");
        if (error.code === "P1201" || error.code === "23505")
          throw new DuplicateConflict("Duplicate review changed.");
        if (error.code === "22023")
          throw new DuplicateInvalid("Invalid duplicate review.");
      }
      throw error;
    } finally {
      if (!released) client.release();
    }
  }
  return {
    history: (context, id, before) =>
      transaction(context, async (client) => {
        const result = await client.query(
          "select public.referral_admin_duplicate_history($1::bigint, $2::bigint) as history",
          [id, before],
        );
        if (result.rowCount !== 1)
          throw new Error("Duplicate history unavailable.");
        return result.rows[0].history;
      }),
    decide: (context, id, input) =>
      transaction(context, async (client) => {
        // Check owner isolation before reaching the mutation; the function checks it again under lock.
        await client.query(
          "select public.referral_admin_duplicate_history($1::bigint, null)",
          [id],
        );
        await client.query(
          "select public.referral_admin_duplicate_decide($1::bigint, $2, $3, $4, $5::bigint, $6)",
          [
            id,
            input.outcome,
            input.rationale,
            input.reference,
            input.revision,
            input.reviewedEvidence,
          ],
        );
      }),
  };
}
