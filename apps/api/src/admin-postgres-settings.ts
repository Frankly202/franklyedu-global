import type { Pool } from "pg";
import { parseVerifiedSession } from "./admin-session.js";
import {
  SettingsConflict,
  SettingsInvalid,
  type AdminSettingsUpdate,
} from "./admin-settings.js";

export function createAdminPostgresSettings(pool: Pool): AdminSettingsUpdate {
  return async (context, kind, input) => {
    const binding = parseVerifiedSession(
      context.userAccessToken,
      context.actorId,
    );
    if (!binding) throw new Error("Administrator identity is unavailable.");
    const client = await pool.connect();
    let transaction = false;
    let released = false;
    try {
      await client.query("begin read write");
      transaction = true;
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
      const result = await client.query(
        `select public.referral_admin_update_setting($1, $2::numeric, $3, $4::bigint, $5) as setting`,
        [
          kind,
          input.amount,
          input.currency,
          input.revision,
          input.approvalReference,
        ],
      );
      if (result.rowCount !== 1)
        throw new Error("Administrator setting is unavailable.");
      await client.query("commit");
      transaction = false;
      return result.rows[0].setting;
    } catch (error) {
      if (transaction) {
        try {
          await client.query("rollback");
        } catch (rollbackError) {
          client.release(true);
          released = true;
          throw new AggregateError(
            [error, rollbackError],
            "Administrator settings transaction failed.",
          );
        }
      }
      if (error instanceof Error && "code" in error && error.code === "P1201")
        throw new SettingsConflict("Programme setting changed.");
      if (error instanceof Error && "code" in error && error.code === "22023")
        throw new SettingsInvalid("Invalid programme setting.");
      throw error;
    } finally {
      if (!released) client.release();
    }
  };
}
