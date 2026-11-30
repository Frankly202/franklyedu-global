import type { AdminAuthorizationContext } from "./admin-auth.js";

export type RewardStage = "eligibility" | "approval";
export type RewardOutcome =
  "qualified" | "ineligible" | "approved" | "rejected";
export interface RewardDecision {
  stage: RewardStage;
  outcome: RewardOutcome;
  rationale: string;
}
export interface OfflinePaymentInput {
  paidAt: string;
  internalReference?: string | null;
}
export interface RewardHistory {
  registrationConfirmed: boolean;
  qualification: {
    id: string;
    decision: "pending" | "qualified" | "ineligible";
    approvalStatus: "pending" | "approved" | "rejected" | "legacy_unknown";
    amount: string;
    currency: string;
    paid: boolean;
  } | null;
  items: {
    id: string;
    stage: RewardStage;
    outcome: RewardOutcome;
    rationale: string;
    actorId: string;
    decidedAt: string;
  }[];
}
export interface AdminRewardOperations {
  history(
    context: AdminAuthorizationContext,
    referralId: string,
  ): Promise<unknown>;
  decide(
    context: AdminAuthorizationContext,
    referralId: string,
    input: RewardDecision,
  ): Promise<void>;
  recordPayment(
    context: AdminAuthorizationContext,
    referralId: string,
    input: OfflinePaymentInput,
  ): Promise<void>;
}
export class RewardDenied extends Error {}
export class RewardConflict extends Error {}
export class RewardInvalid extends Error {}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validOutcome(stage: unknown, outcome: unknown): boolean {
  return (
    (stage === "eligibility" &&
      (outcome === "qualified" || outcome === "ineligible")) ||
    (stage === "approval" && (outcome === "approved" || outcome === "rejected"))
  );
}

export function parseRewardDecision(value: unknown): RewardDecision | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 3 ||
    !validOutcome(value["stage"], value["outcome"]) ||
    typeof value["rationale"] !== "string" ||
    value["rationale"].trim().length < 1 ||
    value["rationale"].length > 1000
  )
    return null;
  const stage = value["stage"];
  const outcome = value["outcome"];
  if (
    (stage !== "eligibility" && stage !== "approval") ||
    (outcome !== "qualified" &&
      outcome !== "ineligible" &&
      outcome !== "approved" &&
      outcome !== "rejected")
  )
    return null;
  return { stage, outcome, rationale: value["rationale"].trim() };
}

function containsControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if ((code >= 0 && code <= 31) || code === 127) return true;
  }
  return false;
}

export function parseOfflinePaymentInput(
  value: unknown,
): OfflinePaymentInput | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  if (keys.length < 1 || keys.length > 2) return null;
  if (!keys.includes("paidAt")) return null;
  if (keys.some((k) => k !== "paidAt" && k !== "internalReference")) return null;

  const rawPaidAt = value["paidAt"];
  if (typeof rawPaidAt !== "string" || rawPaidAt.length < 10 || rawPaidAt.length > 35)
    return null;
  const parsedTime = Date.parse(rawPaidAt);
  if (!Number.isFinite(parsedTime)) return null;
  if (parsedTime > Date.now() + 5 * 60 * 1000) return null;
  if (parsedTime < Date.parse("2026-01-01T00:00:00.000Z")) return null;

  let internalReference: string | null = null;
  if ("internalReference" in value && value["internalReference"] !== null && value["internalReference"] !== undefined) {
    const rawRef = value["internalReference"];
    if (typeof rawRef !== "string") return null;
    const trimmed = rawRef.trim();
    if (trimmed.length > 120 || containsControlChars(trimmed)) return null;
    internalReference = trimmed.length > 0 ? trimmed : null;
  }

  return {
    paidAt: new Date(parsedTime).toISOString(),
    ...(internalReference ? { internalReference } : {}),
  };
}

export function validateRewardHistory(value: unknown): RewardHistory {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 3 ||
    typeof value["registrationConfirmed"] !== "boolean" ||
    !Array.isArray(value["items"]) ||
    value["items"].length > 2
  )
    throw new Error("Invalid reward history.");
  let qualification: RewardHistory["qualification"] = null;
  if (value["qualification"] !== null) {
    const row = value["qualification"];
    if (
      !isRecord(row) ||
      Object.keys(row).length !== 6 ||
      typeof row["id"] !== "string" ||
      !uuid.test(row["id"]) ||
      (row["decision"] !== "pending" &&
        row["decision"] !== "qualified" &&
        row["decision"] !== "ineligible") ||
      (row["approvalStatus"] !== "pending" &&
        row["approvalStatus"] !== "approved" &&
        row["approvalStatus"] !== "rejected" &&
        row["approvalStatus"] !== "legacy_unknown") ||
      typeof row["amount"] !== "string" ||
      !/^[0-9]{1,6}\.[0-9]{2}$/.test(row["amount"]) ||
      typeof row["currency"] !== "string" ||
      !/^[A-Z]{3}$/.test(row["currency"]) ||
      typeof row["paid"] !== "boolean"
    )
      throw new Error("Invalid reward qualification.");
    qualification = {
      id: row["id"],
      decision: row["decision"],
      approvalStatus: row["approvalStatus"],
      amount: row["amount"],
      currency: row["currency"],
      paid: row["paid"],
    };
  }
  const items: RewardHistory["items"] = value["items"].map(
    (item: unknown): RewardHistory["items"][number] => {
      if (
        !isRecord(item) ||
        Object.keys(item).length !== 6 ||
        typeof item["id"] !== "string" ||
        !/^[1-9]\d{0,18}$/.test(item["id"]) ||
        BigInt(item["id"]) > 9223372036854775807n ||
        !validOutcome(item["stage"], item["outcome"]) ||
        typeof item["rationale"] !== "string" ||
        item["rationale"].trim().length < 1 ||
        item["rationale"].length > 1000 ||
        typeof item["actorId"] !== "string" ||
        !uuid.test(item["actorId"]) ||
        typeof item["decidedAt"] !== "string" ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(item["decidedAt"])
      )
        throw new Error("Invalid reward history event.");
      const stage = item["stage"];
      const outcome = item["outcome"];
      if (
        (stage !== "eligibility" && stage !== "approval") ||
        (outcome !== "qualified" &&
          outcome !== "ineligible" &&
          outcome !== "approved" &&
          outcome !== "rejected")
      )
        throw new Error("Invalid reward history event.");
      return {
        id: item["id"],
        stage,
        outcome,
        rationale: item["rationale"],
        actorId: item["actorId"],
        decidedAt: item["decidedAt"],
      };
    },
  );
  if (
    (!qualification && items.length) ||
    new Set(items.map((item) => item.stage)).size !== items.length ||
    items.some(
      (item, index) =>
        index > 0 && BigInt(items[index - 1]!.id) >= BigInt(item.id),
    ) ||
    (qualification &&
      items.some((item) =>
        item.stage === "eligibility"
          ? item.outcome !== qualification.decision
          : item.outcome !== qualification.approvalStatus,
      )) ||
    (qualification &&
      qualification.approvalStatus !== "legacy_unknown" &&
      qualification.approvalStatus !== "pending" &&
      qualification.decision !== "qualified") ||
    (qualification &&
      qualification.approvalStatus !== "legacy_unknown" &&
      (items.length !==
        Number(qualification.decision !== "pending") +
          Number(qualification.approvalStatus !== "pending") ||
        (qualification.paid && qualification.approvalStatus !== "approved")))
  )
    throw new Error("Inconsistent reward history.");
  return {
    registrationConfirmed: value["registrationConfirmed"],
    qualification,
    items,
  };
}
