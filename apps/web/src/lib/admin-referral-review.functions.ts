import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import {
  parseReferralReviewTransition,
  validateReferralReviewHistory,
} from "../../../api/src/admin-referral-review";

type ReferralReviewResult =
  | { status: "ready"; history: ReturnType<typeof validateReferralReviewHistory> }
  | { status: "invalid" | "denied" | "conflict" | "unavailable" };
type ReferralReviewSaveResult = "saved" | "invalid" | "denied" | "conflict" | "unavailable";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function referralReviewEnabled() {
  const { isAdminFeatureEnabled } = await import("./admin-login.server");
  return isAdminFeatureEnabled(
    "ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED",
    "ADMIN_STAGING_REFERRAL_REVIEW_ENABLED",
    "ADMIN_PRODUCTION_REFERRAL_REVIEW_ENABLED",
  );
}

function parseHistoryRequest(value: unknown): { id: string } | null {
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
  const data = value as Record<string, unknown>;
  const input = parseReferralReviewTransition(data["input"]);
  return Object.keys(data).length === 2 &&
    typeof data["id"] === "string" &&
    uuid.test(data["id"]) &&
    input
    ? { id: data["id"], input }
    : null;
}

export const getReferralReviewHistory = createServerFn({ method: "GET" })
  .validator((value: unknown) => parseHistoryRequest(value))
  .handler(async ({ data }): Promise<ReferralReviewResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return { status: "invalid" };
    if (!(await referralReviewEnabled())) return { status: "unavailable" };
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return { status: "denied" };
      const response = await connection.transport(`/admin/v1/referrals/${data.id}/review`, {
        method: "GET",
        headers: {
          authorization: `Bearer ${connection.credential}`,
          accept: "application/json",
        },
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(25_000),
      });
      if (response.status === 401 || response.status === 403) return { status: "denied" };
      if (!response.ok) return { status: "unavailable" };
      return {
        status: "ready",
        history: validateReferralReviewHistory(await response.json()),
      };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_referral_review_history_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return { status: "unavailable" };
    }
  });

export const submitReferralReviewTransition = createServerFn({ method: "POST" })
  .validator((value: unknown) => parseSubmission(value))
  .handler(async ({ data }): Promise<ReferralReviewSaveResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return "invalid";
    if (!(await referralReviewEnabled())) return "unavailable";
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return "denied";
      const response = await connection.transport(`/admin/v1/referrals/${data.id}/review`, {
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
          event: "admin_referral_review_transition_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return "unavailable";
    }
  });
