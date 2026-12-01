import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import {
  parseOfflinePaymentInput,
  parseRewardDecision,
  validateRewardHistory,
  type OfflinePaymentInput,
  type RewardHistory,
} from "../../../api/src/admin-reward-decisions";

type HistoryResult =
  { status: "ready"; history: RewardHistory } | { status: "invalid" | "denied" | "unavailable" };
type SaveResult = "saved" | "invalid" | "denied" | "conflict" | "unavailable";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function rewardsEnabled() {
  const { isAdminFeatureEnabled } = await import("./admin-login.server");
  return isAdminFeatureEnabled(
    "ADMIN_REWARDS_LOCAL_ENABLED",
    "ADMIN_STAGING_REWARDS_ENABLED",
    "ADMIN_PRODUCTION_REWARDS_ENABLED",
  );
}

function parseId(value: unknown): { id: string } | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1
  )
    return null;
  const id = (value as Record<string, unknown>)["id"];
  return typeof id === "string" && uuid.test(id) ? { id } : null;
}

function parseSubmission(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const input = parseRewardDecision(row["input"]);
  return Object.keys(row).length === 2 &&
    typeof row["id"] === "string" &&
    uuid.test(row["id"]) &&
    input
    ? { id: row["id"], input }
    : null;
}

function parsePaymentSubmission(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const input = parseOfflinePaymentInput(row["input"]);
  return Object.keys(row).length === 2 &&
    typeof row["id"] === "string" &&
    uuid.test(row["id"]) &&
    input
    ? { id: row["id"], input }
    : null;
}

export const getRewardDecisionHistory = createServerFn({ method: "GET" })
  .validator((value: unknown) => parseId(value))
  .handler(async ({ data }): Promise<HistoryResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return { status: "invalid" };
    if (!(await rewardsEnabled())) return { status: "unavailable" };
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return { status: "denied" };
      const response = await connection.transport(
        `/admin/v1/referrals/${data.id}/reward-decision`,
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
      return { status: "ready", history: validateRewardHistory(await response.json()) };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_reward_history_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return { status: "unavailable" };
    }
  });

export const submitRewardDecision = createServerFn({ method: "POST" })
  .validator((value: unknown) => parseSubmission(value))
  .handler(async ({ data }): Promise<SaveResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return "invalid";
    if (!(await rewardsEnabled())) return "unavailable";
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return "denied";
      const response = await connection.transport(
        `/admin/v1/referrals/${data.id}/reward-decision`,
        {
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
        },
      );
      if (response.status === 401 || response.status === 403) return "denied";
      if (response.status === 409) return "conflict";
      if (response.status === 400) return "invalid";
      return response.status === 204 ? "saved" : "unavailable";
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_reward_decision_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return "unavailable";
    }
  });

export const submitRewardPayment = createServerFn({ method: "POST" })
  .validator((value: unknown) => parsePaymentSubmission(value))
  .handler(async ({ data }): Promise<SaveResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return "invalid";
    if (!(await rewardsEnabled())) return "unavailable";
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return "denied";
      const response = await connection.transport(`/admin/v1/referrals/${data.id}/reward-payment`, {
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
          event: "admin_reward_payment_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return "unavailable";
    }
  });
