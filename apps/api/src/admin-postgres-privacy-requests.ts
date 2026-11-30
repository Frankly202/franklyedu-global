import type { Pool, PoolClient } from "pg";
import type { AdminAuthorizationContext } from "./admin-auth.js";
import { parseVerifiedSession } from "./admin-session.js";
import {
  PrivacyRequestConflict,
  PrivacyRequestClosureUnavailable,
  PrivacyRequestDenied,
  PrivacyRequestInvalid,
  type AdminPrivacyRequestOperations,
  type PrivacyRequestType,
  type PrivacyRequestUpdate,
  validatePrivacyRequestHistory,
} from "./admin-privacy-requests.js";

export function createAdminPostgresPrivacyRequests(
  pool: Pool,
): AdminPrivacyRequestOperations {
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
            "Privacy request transaction failed.",
          );
        }
      }
      if (error instanceof Error && "code" in error) {
        if (error.code === "42501")
          throw new PrivacyRequestDenied("Privacy request unavailable.");
        if (error.code === "P1202")
          throw new PrivacyRequestClosureUnavailable(
            "Account closure access deactivation is unavailable.",
          );
        if (error.code === "P1201" || error.code === "23505")
          throw new PrivacyRequestConflict("Privacy request changed.");
        if (error.code === "22023")
          throw new PrivacyRequestInvalid("Invalid privacy request.");
      }
      throw error;
    } finally {
      if (!released) client.release();
    }
  }

  return {
    list: (context, beforeCaseNumber, limit) =>
      transaction(context, async (client) => {
        const result = await client.query(
          "select public.referral_privacy_request_list($1::bigint, $2::integer) as page",
          [beforeCaseNumber, limit],
        );
        if (result.rowCount !== 1)
          throw new Error("Privacy request list unavailable.");
        return result.rows[0].page;
      }),
    history: (context, caseNumber) =>
      transaction(context, async (client) => {
        const result = await client.query(
          "select public.referral_privacy_request_history($1::bigint) as history",
          [caseNumber],
        );
        if (result.rowCount !== 1)
          throw new Error("Privacy request history unavailable.");
        return result.rows[0].history;
      }),
    create: (context, requestType: PrivacyRequestType) =>
      transaction(context, async (client) => {
        const result = await client.query(
          "select public.referral_privacy_request_create($1) as request",
          [requestType],
        );
        if (result.rowCount !== 1)
          throw new Error("Privacy request creation unavailable.");
        return result.rows[0].request;
      }),
    verifyIdentity: (context, caseNumber, subjectType, subjectId) =>
      transaction(context, async (client) => {
        await client.query(
          "select public.referral_privacy_request_verify_identity($1::bigint, $2, $3::uuid)",
          [caseNumber, subjectType, subjectId],
        );
      }),
    update: (context, caseNumber, input: PrivacyRequestUpdate) =>
      transaction(context, async (client) => {
        await client.query(
          "select public.referral_privacy_request_update($1::bigint, $2::bigint, $3, $4::uuid, $5)",
          [
            caseNumber,
            input.expectedRevision,
            input.nextStatus,
            input.assignedAdminId,
            input.resolutionCode,
          ],
        );
      }),
    erase: (context, caseNumber) =>
      transaction(context, async (client) => {
        const historyResult = await client.query(
          "select public.referral_privacy_request_history($1::bigint) as history",
          [caseNumber],
        );
        if (historyResult.rowCount !== 1)
          throw new Error("Privacy erasure request unavailable.");
        const history = validatePrivacyRequestHistory(
          historyResult.rows[0].history,
        );
        if (
          history.request.requestType !== "erasure" ||
          history.request.status !== "in_progress" ||
          !history.request.identityVerified ||
          !history.request.verifiedSubjectType
        )
          throw new PrivacyRequestInvalid("Privacy erasure is unavailable.");
        const functionName =
          history.request.verifiedSubjectType === "participant"
            ? "referral_privacy_erase_participant"
            : "referral_privacy_erase_referral";
        const result = await client.query(
          `select public.${functionName}($1::bigint) as action`,
          [caseNumber],
        );
        if (result.rowCount !== 1)
          throw new Error("Privacy erasure unavailable.");
        return result.rows[0].action;
      }),
  };
}
