import type { AdminAuthorizationContext } from "./admin-auth.js";

export const referralReviewStatuses = [
  "pending",
  "under_review",
  "approved",
  "rejected",
] as const;
export type ReferralReviewStatus = (typeof referralReviewStatuses)[number];

export interface ReferralReviewTransition {
  expectedStatus: ReferralReviewStatus;
  nextStatus: ReferralReviewStatus;
  revision: string;
  rationale: string;
}

export interface ReferralReviewHistoryItem {
  id: string;
  previousStatus: ReferralReviewStatus;
  status: ReferralReviewStatus;
  rationale: string;
  actorId: string;
  changedAt: string;
}

export interface ReferralReviewHistory {
  status: ReferralReviewStatus;
  revision: string;
  items: ReferralReviewHistoryItem[];
}

export interface AdminReferralReviewOperations {
  history(
    context: AdminAuthorizationContext,
    referralId: string,
  ): Promise<unknown>;
  transition(
    context: AdminAuthorizationContext,
    referralId: string,
    input: ReferralReviewTransition,
  ): Promise<void>;
}

export class ReferralReviewDenied extends Error {}
export class ReferralReviewConflict extends Error {}
export class ReferralReviewInvalid extends Error {}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isStatus(value: unknown): value is ReferralReviewStatus {
  return (
    typeof value === "string" &&
    referralReviewStatuses.some((status) => status === value)
  );
}
function isRevision(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(?:0|[1-9]\d{0,18})$/.test(value) &&
    BigInt(value) <= 9223372036854775807n
  );
}
export function parseReferralReviewTransition(
  value: unknown,
): ReferralReviewTransition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).length !== 4 ||
    !isStatus(input["expectedStatus"]) ||
    !isStatus(input["nextStatus"]) ||
    !isRevision(input["revision"]) ||
    typeof input["rationale"] !== "string" ||
    input["rationale"].trim().length < 1 ||
    input["rationale"].length > 1000
  )
    return null;
  const valid =
    (input["expectedStatus"] === "pending" &&
      input["nextStatus"] === "under_review") ||
    (input["expectedStatus"] === "under_review" &&
      (input["nextStatus"] === "approved" ||
        input["nextStatus"] === "rejected"));
  if (!valid) return null;
  return {
    expectedStatus: input["expectedStatus"],
    nextStatus: input["nextStatus"],
    revision: input["revision"],
    rationale: input["rationale"].trim(),
  };
}

export function validateReferralReviewHistory(
  value: unknown,
): ReferralReviewHistory {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid referral review history.");
  const data = value as Record<string, unknown>;
  if (
    Object.keys(data).length !== 3 ||
    !isStatus(data["status"]) ||
    !isRevision(data["revision"]) ||
    !Array.isArray(data["items"]) ||
    data["items"].length > 2
  )
    throw new Error("Invalid referral review history.");
  const items = data["items"].map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("Invalid referral review event.");
    const row = item as Record<string, unknown>;
    if (
      Object.keys(row).length !== 6 ||
      ![
        "id",
        "previousStatus",
        "status",
        "rationale",
        "actorId",
        "changedAt",
      ].every((key) => Object.hasOwn(row, key)) ||
      typeof row["id"] !== "string" ||
      !/^[1-9]\d{0,18}$/.test(row["id"]) ||
      BigInt(row["id"]) > 9223372036854775807n ||
      !isStatus(row["previousStatus"]) ||
      !isStatus(row["status"]) ||
      typeof row["rationale"] !== "string" ||
      row["rationale"].trim().length < 1 ||
      row["rationale"].length > 1000 ||
      typeof row["actorId"] !== "string" ||
      !uuid.test(row["actorId"]) ||
      typeof row["changedAt"] !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(row["changedAt"])
    )
      throw new Error("Invalid referral review event.");
    const previousStatus = row["previousStatus"];
    const status = row["status"];
    if (!(
      (previousStatus === "pending" && status === "under_review") ||
      (previousStatus === "under_review" &&
        (status === "approved" || status === "rejected"))
    ))
      throw new Error("Invalid referral review transition.");
    return {
      id: row["id"],
      previousStatus,
      status,
      rationale: row["rationale"],
      actorId: row["actorId"],
      changedAt: row["changedAt"],
    };
  });
  if (
    BigInt(data["revision"]) !== BigInt(items.length) ||
    items.some(
      (item, index) =>
        index > 0 && items[index - 1]!.status !== item.previousStatus,
    ) ||
    (items.length > 0 && items.at(-1)!.status !== data["status"]) ||
    (items.length === 0 && data["status"] !== "pending")
  )
    throw new Error("Inconsistent referral review history.");
  return { status: data["status"], revision: data["revision"], items };
}
