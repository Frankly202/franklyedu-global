import type { AdminAuthorizationContext } from "./admin-auth.js";

export type SettingKind = "student_reward" | "partner_commission";
export type ProgrammeSetting =
  | {
      kind: "student_reward";
      amount: string;
      currency: "EUR";
      revision: string;
    }
  | {
      kind: "partner_commission";
      amount: null;
      currency: null;
      revision: string;
    }
  | {
      kind: "partner_commission";
      amount: string;
      currency: "EUR" | "GBP";
      revision: string;
    };

export interface SettingUpdate {
  amount: string;
  currency: "EUR" | "GBP";
  revision: string;
  approvalReference: string;
}

export type AdminSettingsUpdate = (
  context: AdminAuthorizationContext,
  kind: SettingKind,
  input: SettingUpdate,
) => Promise<unknown>;

export class SettingsConflict extends Error {}
export class SettingsInvalid extends Error {}

function isAmount(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(?:0|[1-9]\d{0,3})\.\d{2}$/.test(value) &&
    value !== "0.00"
  );
}

function isRevision(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[1-9]\d{0,18}$/.test(value) &&
    BigInt(value) <= 9223372036854775807n
  );
}

export function parseSettingUpdate(
  value: unknown,
  kind: SettingKind,
): SettingUpdate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).length !== 4 ||
    !isAmount(record["amount"]) ||
    (record["currency"] !== "EUR" &&
      (kind !== "partner_commission" || record["currency"] !== "GBP")) ||
    !isRevision(record["revision"]) ||
    typeof record["approvalReference"] !== "string" ||
    !/^[A-Za-z0-9._:/-]{1,64}$/.test(record["approvalReference"])
  )
    return null;
  return {
    amount: record["amount"],
    currency: record["currency"] === "GBP" ? "GBP" : "EUR",
    revision: record["revision"],
    approvalReference: record["approvalReference"],
  };
}

export function validateProgrammeSetting(
  value: unknown,
  kind: "student_reward",
): Extract<ProgrammeSetting, { kind: "student_reward" }>;
export function validateProgrammeSetting(
  value: unknown,
  kind: "partner_commission",
): Extract<ProgrammeSetting, { kind: "partner_commission" }>;
export function validateProgrammeSetting(
  value: unknown,
  kind: SettingKind,
): ProgrammeSetting;
export function validateProgrammeSetting(
  value: unknown,
  kind: SettingKind,
): ProgrammeSetting {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid programme setting.");
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).length !== 4 ||
    record["kind"] !== kind ||
    !isRevision(record["revision"])
  )
    throw new Error("Invalid programme setting.");
  if (
    kind === "partner_commission" &&
    record["amount"] === null &&
    record["currency"] === null
  )
    return { kind, amount: null, currency: null, revision: record["revision"] };
  if (
    !isAmount(record["amount"]) ||
    (record["currency"] !== "EUR" && record["currency"] !== "GBP")
  )
    throw new Error("Invalid programme setting.");
  if (kind === "student_reward") {
    if (record["currency"] !== "EUR")
      throw new Error("Invalid programme setting.");
    return {
      kind,
      amount: record["amount"],
      currency: "EUR",
      revision: record["revision"],
    };
  }
  return {
    kind,
    amount: record["amount"],
    currency: record["currency"],
    revision: record["revision"],
  };
}
