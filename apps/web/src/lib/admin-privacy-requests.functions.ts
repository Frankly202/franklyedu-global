import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import {
  parsePrivacyIdentityVerification,
  parsePrivacyRequestCreate,
  parsePrivacyRequestUpdate,
  validatePrivacyDataActionResult,
  validatePrivacyRequestCreateResult,
  validatePrivacyRequestHistory,
  validatePrivacyRequestPage,
  type PrivacyRequestType,
} from "../../../api/src/admin-privacy-requests";

export type PrivacyOperation =
  | { kind: "list"; before: string | null }
  | { kind: "history"; caseNumber: string }
  | { kind: "create"; requestType: PrivacyRequestType }
  | {
      kind: "verify";
      caseNumber: string;
      subjectType: "participant" | "referral";
      subjectId: string;
    }
  | {
      kind: "update";
      caseNumber: string;
      expectedRevision: string;
      nextStatus: "received" | "in_progress" | "resolved" | "archived";
      assignedAdminId: string | null;
      resolutionCode:
        | "fulfilled"
        | "partially_fulfilled"
        | "withdrawn_by_requester"
        | "unable_to_complete"
        | null;
    }
  | { kind: "erase"; caseNumber: string };

type PrivacyPayload =
  | ReturnType<typeof validatePrivacyRequestPage>
  | ReturnType<typeof validatePrivacyRequestHistory>
  | ReturnType<typeof validatePrivacyRequestCreateResult>
  | ReturnType<typeof validatePrivacyDataActionResult>;

type PrivacyResult =
  | { status: "success"; data?: PrivacyPayload }
  | { status: "forbidden" | "conflict" | "invalid" | "unavailable" | "closure-unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseOperation(value: unknown): PrivacyOperation | null {
  if (!isRecord(value) || typeof value["kind"] !== "string") return null;
  switch (value["kind"]) {
    case "list":
      return Object.keys(value).length === 2 &&
        (value["before"] === null ||
          (typeof value["before"] === "string" &&
            /^[1-9]\d{0,18}$/.test(value["before"]) &&
            BigInt(value["before"]) <= 9223372036854775807n))
        ? { kind: "list", before: value["before"] as string | null }
        : null;
    case "history":
      return Object.keys(value).length === 2 &&
        typeof value["caseNumber"] === "string" &&
        /^[1-9]\d{0,18}$/.test(value["caseNumber"])
        ? { kind: "history", caseNumber: value["caseNumber"] }
        : null;
    case "create": {
      const requestType = parsePrivacyRequestCreate({ requestType: value["requestType"] });
      return Object.keys(value).length === 2 && requestType
        ? { kind: "create", requestType }
        : null;
    }
    case "verify": {
      const subject = parsePrivacyIdentityVerification({
        subjectType: value["subjectType"],
        subjectId: value["subjectId"],
      });
      return Object.keys(value).length === 4 &&
        typeof value["caseNumber"] === "string" &&
        /^[1-9]\d{0,18}$/.test(value["caseNumber"]) &&
        subject
        ? { kind: "verify", caseNumber: value["caseNumber"], ...subject }
        : null;
    }
    case "update": {
      const input = parsePrivacyRequestUpdate({
        expectedRevision: value["expectedRevision"],
        nextStatus: value["nextStatus"],
        assignedAdminId: value["assignedAdminId"],
        resolutionCode: value["resolutionCode"],
      });
      return Object.keys(value).length === 6 &&
        typeof value["caseNumber"] === "string" &&
        /^[1-9]\d{0,18}$/.test(value["caseNumber"]) &&
        input
        ? { kind: "update", caseNumber: value["caseNumber"], ...input }
        : null;
    }
    case "erase":
      return Object.keys(value).length === 2 &&
        typeof value["caseNumber"] === "string" &&
        /^[1-9]\d{0,18}$/.test(value["caseNumber"])
        ? { kind: "erase", caseNumber: value["caseNumber"] }
        : null;
    default:
      return null;
  }
}

function privacyResult(status: number): PrivacyResult {
  if (status === 401 || status === 403) return { status: "forbidden" };
  if (status === 409) return { status: "conflict" };
  if (status === 400) return { status: "invalid" };
  return { status: "unavailable" };
}

export const runPrivacyRequestOperation = createServerFn({ method: "POST" })
  .validator((value: unknown) => parseOperation(value))
  .handler(async ({ data }): Promise<PrivacyResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return { status: "unavailable" };
    const { isAdminFeatureEnabled, localAdminReadTransport } = await import("./admin-login.server");
    if (
      !isAdminFeatureEnabled(
        "ADMIN_PRIVACY_REQUESTS_LOCAL_ENABLED",
        "ADMIN_STAGING_PRIVACY_REQUESTS_ENABLED",
        "ADMIN_PRODUCTION_PRIVACY_REQUESTS_ENABLED",
      )
    )
      return { status: "unavailable" };
    try {
      const connection = await localAdminReadTransport();
      if (!connection) return { status: "forbidden" };
      const base = "/admin/v1/privacy-requests";
      const headers = {
        authorization: `Bearer ${connection.credential}`,
        "content-type": "application/json",
        accept: "application/json",
      };
      const send = async (path: string, method: "GET" | "POST", body?: unknown) =>
        connection.transport(`${base}${path}`, {
          method,
          headers,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(25_000),
        });

      if (data.kind === "list") {
        const query = new URLSearchParams({ limit: "50" });
        if (data.before) query.set("before", data.before);
        const response = await send(`?${query}`, "GET");
        if (!response.ok) return privacyResult(response.status);
        return {
          status: "success",
          data: validatePrivacyRequestPage(await response.json(), 50),
        };
      }
      if (data.kind === "history") {
        const response = await send(`/${data.caseNumber}/history`, "GET");
        if (!response.ok) return privacyResult(response.status);
        return {
          status: "success",
          data: validatePrivacyRequestHistory(await response.json()),
        };
      }
      if (data.kind === "create") {
        const response = await send("", "POST", { requestType: data.requestType });
        if (!response.ok) return privacyResult(response.status);
        return {
          status: "success",
          data: validatePrivacyRequestCreateResult(await response.json()),
        };
      }
      if (data.kind === "verify") {
        const response = await send(`/${data.caseNumber}/verify-identity`, "POST", {
          subjectType: data.subjectType,
          subjectId: data.subjectId,
        });
        return response.ok ? { status: "success" } : privacyResult(response.status);
      }
      if (data.kind === "update") {
        const response = await send(`/${data.caseNumber}/update`, "POST", {
          expectedRevision: data.expectedRevision,
          nextStatus: data.nextStatus,
          assignedAdminId: data.assignedAdminId,
          resolutionCode: data.resolutionCode,
        });
        if (response.status === 409) {
          const result: unknown = await response.json();
          if (isRecord(result) && result["code"] === "account_closure_unavailable")
            return { status: "closure-unavailable" };
        }
        return response.ok ? { status: "success" } : privacyResult(response.status);
      }

      const response = await send(`/${data.caseNumber}/erase`, "POST", {});
      if (!response.ok) return privacyResult(response.status);
      return {
        status: "success",
        data: validatePrivacyDataActionResult(await response.json()),
      };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_privacy_request_ui_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return { status: "unavailable" };
    }
  });
