import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import {
  isPositiveBigint,
  parseDuplicateDecision,
  parseDuplicateHistoryResponse,
  type DuplicateDecision,
  type DuplicateHistory,
} from "../../../api/src/admin-duplicates";
import { isBigintId } from "../../../api/src/admin-read";

type ReviewResult = "saved" | "invalid" | "conflict" | "denied" | "unavailable";
type HistoryResult =
  { status: "ready"; history: DuplicateHistory } | { status: "invalid" | "denied" | "unavailable" };
async function duplicatesEnabled() {
  const { isAdminFeatureEnabled } = await import("./admin-login.server");
  return isAdminFeatureEnabled(
    "ADMIN_DUPLICATES_LOCAL_ENABLED",
    "ADMIN_STAGING_DUPLICATES_ENABLED",
    "ADMIN_PRODUCTION_DUPLICATES_ENABLED",
  );
}
function parseHistoryRequest(value: unknown): { id: string; before: string | null } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (
    Object.keys(data).length !== 2 ||
    !isBigintId(data["id"]) ||
    (data["before"] !== null && !isPositiveBigint(data["before"]))
  )
    return null;
  return { id: data["id"], before: data["before"] };
}
function parseSubmission(value: unknown): { id: string; input: DuplicateDecision } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const input = parseDuplicateDecision(data["input"]);
  return Object.keys(data).length === 2 && isBigintId(data["id"]) && input
    ? { id: data["id"], input }
    : null;
}

export const getDuplicateHistory = createServerFn({ method: "GET" })
  .validator((value: unknown) => parseHistoryRequest(value))
  .handler(async ({ data }): Promise<HistoryResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return { status: "invalid" };
    if (!(await duplicatesEnabled())) return { status: "unavailable" };
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return { status: "denied" };
      const query = data.before ? `?before=${data.before}` : "";
      const response = await connection.transport(
        `/admin/v1/duplicates/${data.id}/review${query}`,
        {
          method: "GET",
          headers: { authorization: `Bearer ${connection.credential}`, accept: "application/json" },
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(25_000),
        },
      );
      if (response.status === 401 || response.status === 403) return { status: "denied" };
      if (!response.ok) return { status: "unavailable" };
      return { status: "ready", history: parseDuplicateHistoryResponse(await response.json()) };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_duplicate_history_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return { status: "unavailable" };
    }
  });

export const submitDuplicateDecision = createServerFn({ method: "POST" })
  .validator((value: unknown) => parseSubmission(value))
  .handler(async ({ data }): Promise<ReviewResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return "invalid";
    if (!(await duplicatesEnabled())) return "unavailable";
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return "denied";
      const response = await connection.transport(`/admin/v1/duplicates/${data.id}/review`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${connection.credential}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(data.input),
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(25_000),
      });
      if (response.status === 401 || response.status === 403) return "denied";
      if (response.status === 409) return "conflict";
      if (response.status === 400) return "invalid";
      return response.status === 204 ? "saved" : "unavailable";
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_duplicate_decision_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return "unavailable";
    }
  });
