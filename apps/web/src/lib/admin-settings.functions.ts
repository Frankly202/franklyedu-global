import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import {
  parseSettingUpdate,
  validateProgrammeSetting,
  type SettingKind,
  type SettingUpdate,
} from "../../../api/src/admin-settings";

type SettingsSubmission = { kind: SettingKind; input: SettingUpdate };
type SettingsResult = "saved" | "invalid" | "conflict" | "signed-out" | "unavailable";

function parseSubmission(value: unknown): SettingsSubmission | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).length !== 2 ||
    (record["kind"] !== "student_reward" && record["kind"] !== "partner_commission")
  )
    return null;
  const input = parseSettingUpdate(record["input"], record["kind"]);
  return input ? { kind: record["kind"], input } : null;
}

export const saveAdminSetting = createServerFn({ method: "POST" })
  .validator((value: unknown) => parseSubmission(value))
  .handler(async ({ data }): Promise<SettingsResult> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!data) return "invalid";
    if (
      !import.meta.env.DEV ||
      process.env["NODE_ENV"] === "production" ||
      process.env["ADMIN_READ_LOCAL_ENABLED"] !== "true" ||
      process.env["ADMIN_SETTINGS_LOCAL_ENABLED"] !== "true"
    )
      return "unavailable";
    try {
      const { localAdminReadTransport } = await import("./admin-login.server");
      const connection = await localAdminReadTransport();
      if (!connection) return "signed-out";
      const path = data.kind === "student_reward" ? "student-reward" : "partner-commission";
      const response = await connection.transport(`/admin/v1/settings/${path}`, {
        method: "PUT",
        headers: {
          authorization: `Bearer ${connection.credential}`,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify(data.input),
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (response.status === 401 || response.status === 403) return "signed-out";
      if (response.status === 409) return "conflict";
      if (response.status === 400) return "invalid";
      if (!response.ok) return "unavailable";
      validateProgrammeSetting(await response.json(), data.kind);
      return "saved";
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_settings_save_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return "unavailable";
    }
  });
