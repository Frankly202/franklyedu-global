import type { AdminAuthorizationContext } from "./admin-auth.js";

export type DuplicateOutcome =
  "pending" | "confirmed_duplicate" | "not_duplicate";
export interface DuplicateDecision {
  outcome: DuplicateOutcome;
  rationale: string;
  reference: string | null;
  revision: string | null;
  reviewedEvidence: boolean;
}
export interface DuplicateHistoryItem {
  id: string;
  actorId: string;
  occurredAt: string;
  eventType:
    | "duplicate.reviewed"
    | "duplicate.review_inconclusive"
    | "duplicate.review_corrected";
  previousStatus: DuplicateOutcome;
  outcome: DuplicateOutcome;
  rationale: string | null;
  reference: string | null;
  previousDecisionId: string | null;
}
export interface DuplicateHistory {
  status: DuplicateOutcome;
  revision: string | null;
  items: DuplicateHistoryItem[];
  nextBefore: string | null;
}
export interface AdminDuplicateOperations {
  history(
    context: AdminAuthorizationContext,
    id: string,
    before: string | null,
  ): Promise<unknown>;
  decide(
    context: AdminAuthorizationContext,
    id: string,
    input: DuplicateDecision,
  ): Promise<void>;
}
export class DuplicateConflict extends Error {}
export class DuplicateDenied extends Error {}
export class DuplicateInvalid extends Error {}

export function isPositiveBigint(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[1-9]\d{0,18}$/.test(value) &&
    BigInt(value) <= 9223372036854775807n
  );
}
function isOutcome(value: unknown): value is DuplicateOutcome {
  return (
    value === "pending" ||
    value === "confirmed_duplicate" ||
    value === "not_duplicate"
  );
}
export function parseDuplicateDecision(
  value: unknown,
): DuplicateDecision | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).length !== 5 ||
    !isOutcome(input["outcome"]) ||
    typeof input["rationale"] !== "string" ||
    input["rationale"].trim().length < 1 ||
    input["rationale"].length > 1000 ||
    (input["reference"] !== null &&
      (typeof input["reference"] !== "string" ||
        !/^[A-Za-z0-9._:/-]{1,64}$/.test(input["reference"]))) ||
    (input["revision"] !== null && !isPositiveBigint(input["revision"])) ||
    typeof input["reviewedEvidence"] !== "boolean"
  )
    return null;
  return {
    outcome: input["outcome"],
    rationale: input["rationale"].trim(),
    reference: input["reference"],
    revision: input["revision"],
    reviewedEvidence: input["reviewedEvidence"],
  };
}
export function validateDuplicateHistory(value: unknown): DuplicateHistory {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid duplicate history.");
  const data = value as Record<string, unknown>;
  if (
    !isOutcome(data["status"]) ||
    (data["revision"] !== null && !isPositiveBigint(data["revision"])) ||
    !Array.isArray(data["items"]) ||
    data["items"].length > 26
  )
    throw new Error("Invalid duplicate history.");
  const items = data["items"].map((item: unknown): DuplicateHistoryItem => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("Invalid duplicate event.");
    const row = item as Record<string, unknown>;
    const changes = row["changes"];
    if (
      !isPositiveBigint(row["id"]) ||
      typeof row["actorId"] !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        row["actorId"],
      ) ||
      typeof row["occurredAt"] !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(row["occurredAt"]) ||
      (row["eventType"] !== "duplicate.reviewed" &&
        row["eventType"] !== "duplicate.review_inconclusive" &&
        row["eventType"] !== "duplicate.review_corrected") ||
      !changes ||
      typeof changes !== "object" ||
      Array.isArray(changes)
    )
      throw new Error("Invalid duplicate event.");
    const fields = changes as Record<string, unknown>;
    if (
      !isOutcome(fields["previous_status"]) ||
      !isOutcome(fields["new_status"]) ||
      (row["eventType"] !== "duplicate.reviewed" &&
        typeof fields["rationale"] !== "string") ||
      (fields["rationale"] !== undefined &&
        (typeof fields["rationale"] !== "string" ||
          fields["rationale"].trim().length < 1 ||
          fields["rationale"].length > 1000)) ||
      (fields["evidence_reference"] !== undefined &&
        fields["evidence_reference"] !== null &&
        (typeof fields["evidence_reference"] !== "string" ||
          !/^[A-Za-z0-9._:/-]{1,64}$/.test(fields["evidence_reference"]))) ||
      (fields["previous_decision_id"] !== undefined &&
        fields["previous_decision_id"] !== null &&
        !isPositiveBigint(fields["previous_decision_id"]))
    )
      throw new Error("Invalid duplicate event.");
    return {
      id: row["id"],
      actorId: row["actorId"],
      occurredAt: row["occurredAt"],
      eventType: row["eventType"],
      previousStatus: fields["previous_status"],
      outcome: fields["new_status"],
      rationale:
        typeof fields["rationale"] === "string" ? fields["rationale"] : null,
      reference:
        typeof fields["evidence_reference"] === "string"
          ? fields["evidence_reference"]
          : null,
      previousDecisionId:
        typeof fields["previous_decision_id"] === "string"
          ? fields["previous_decision_id"]
          : null,
    };
  });
  if (
    (items.length > 0 &&
      (data["revision"] === null ||
        BigInt(items[0]!.id) > BigInt(data["revision"]))) ||
    items.some(
      (item, index) =>
        index > 0 && BigInt(items[index - 1]!.id) <= BigInt(item.id),
    )
  )
    throw new Error("Invalid duplicate history order.");
  const nextBefore = items.length > 25 ? items[24]!.id : null;
  return {
    status: data["status"],
    revision: data["revision"],
    items: items.slice(0, 25),
    nextBefore,
  };
}

export function parseDuplicateHistoryResponse(
  value: unknown,
): DuplicateHistory {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid duplicate history response.");
  const data = value as Record<string, unknown>;
  if (
    Object.keys(data).length !== 4 ||
    !Array.isArray(data["items"]) ||
    data["items"].length > 25
  )
    throw new Error("Invalid duplicate history response.");
  const rows = data["items"].map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("Invalid duplicate event.");
    const row = item as Record<string, unknown>;
    if (
      Object.keys(row).length !== 9 ||
      ![
        "id",
        "actorId",
        "occurredAt",
        "eventType",
        "previousStatus",
        "outcome",
        "rationale",
        "reference",
        "previousDecisionId",
      ].every((key) => Object.hasOwn(row, key))
    )
      throw new Error("Invalid duplicate event.");
    return {
      id: row["id"],
      actorId: row["actorId"],
      occurredAt: row["occurredAt"],
      eventType: row["eventType"],
      changes: {
        previous_status: row["previousStatus"],
        new_status: row["outcome"],
        ...(row["rationale"] === null ? {} : { rationale: row["rationale"] }),
        evidence_reference: row["reference"],
        previous_decision_id: row["previousDecisionId"],
      },
    };
  });
  const parsed = validateDuplicateHistory({
    status: data["status"],
    revision: data["revision"],
    items: rows,
  });
  const next = data["nextBefore"];
  if (
    next !== null &&
    (!isPositiveBigint(next) ||
      parsed.items.length !== 25 ||
      parsed.items[24]?.id !== next)
  )
    throw new Error("Invalid duplicate history cursor.");
  return { ...parsed, nextBefore: next };
}
