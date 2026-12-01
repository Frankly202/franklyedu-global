import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import {
  parseManualVerificationConfirmation,
  validateManualVerificationHistory,
} from "../../../api/src/admin-admissions-verification";

type VerificationResult =
  | {
      status: "ready";
      history: ReturnType<typeof validateManualVerificationHistory>;
    }
  | { status: "invalid" | "denied" | "conflict" | "unavailable" };
type VerificationSaveResult = "saved" | "invalid" | "denied" | "conflict" | "unavailable";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function admissionsEnabled() {
  const { isAdminFeatureEnabled } = await import("./admin-login.server");
  return isAdminFeatureEnabled(
    "ADMIN_ADMISSIONS_LOCAL_ENABLED",
    "ADMIN_STAGING_ADMISSIONS_ENABLED",
    "ADMIN_PRODUCTION_ADMISSIONS_ENABLED",
  );
}

function parseReferralRequest(value: unknown): { id: string } | null {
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

function parseConfirmationRequest(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const type = parseManualVerificationConfirmation(data["input"]);
  return Object.keys(data).length === 2 &&
    typeof data["id"] === "string" &&
    uuid.test(data["id"]) &&
    type
    ? { id: data["id"], type }
    : null;
}

export const getAdmissionVerificationHistory = createServerFn({
  method: "GET",
})
  .validator((value: unknown) => parseReferralRequest(value))
  .handler(async ({ data }): Promise<VerificationResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return { status: "invalid" };
    if (!(await admissionsEnabled())) return { status: "unavailable" };
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return { status: "denied" };
      const response = await connection.transport(
        `/admin/v1/referrals/${data.id}/admission-verification`,
        {
          method: "GET",
          headers: {
            authorization: `Bearer ${connection.credential}`,
            accept: "application/json",
          },
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(25_000),
        },
      );
      if (response.status === 401 || response.status === 403) return { status: "denied" };
      if (!response.ok) return { status: "unavailable" };
      return {
        status: "ready",
        history: validateManualVerificationHistory(await response.json()),
      };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_admission_verification_history_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return { status: "unavailable" };
    }
  });

export const recordAdmissionVerificationConfirmation = createServerFn({
  method: "POST",
})
  .validator((value: unknown) => parseConfirmationRequest(value))
  .handler(async ({ data }): Promise<VerificationSaveResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return "invalid";
    if (!(await admissionsEnabled())) return "unavailable";
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return "denied";
      const response = await connection.transport(
        `/admin/v1/referrals/${data.id}/admission-verification`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${connection.credential}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ type: data.type }),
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
          event: "admin_admission_verification_confirm_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return "unavailable";
    }
  });
