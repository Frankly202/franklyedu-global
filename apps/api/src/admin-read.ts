import type {
  AdminAuthorizationContext,
  AdminCapability,
} from "./admin-auth.js";
import {
  validateProgrammeSetting,
  type ProgrammeSetting,
} from "./admin-settings.js";

export const referralStatuses = [
  "submitted",
  "contacted",
  "application_in_progress",
  "enrolled",
  "not_eligible",
  "withdrawn",
] as const;
export const duplicateStatuses = [
  "pending",
  "confirmed_duplicate",
  "not_duplicate",
] as const;
export const rewardDecisions = ["pending", "qualified", "ineligible"] as const;
export const rewardApprovalStatuses = [
  "pending",
  "approved",
  "rejected",
  "legacy_unknown",
] as const;
export const auditEvents = {
  "administrator.first_bootstrap_authorized": "participant",
  "administrator.first_bootstrapped": "participant",
  "participant.account_bootstrapped": "participant",
  "participant.role_changed": "participant",
  "participant.consent_recorded": "participant",
  "participant.consent_withdrawn": "participant",
  "referral.created": "referral",
  "referral.admission_status_changed": "referral",
  "referral.admission_confirmed": "referral",
  "referral.registration_confirmed": "referral",
  "referral.review_transition": "referral",
  "referral.consent_recorded": "referral",
  "duplicate.flagged_automatically": "duplicate_review",
  "duplicate.flagged_by_admin": "duplicate_review",
  "duplicate.reviewed": "duplicate_review",
  "duplicate.review_inconclusive": "duplicate_review",
  "duplicate.review_corrected": "duplicate_review",
  "reward.qualification_decided": "reward_qualification",
  "reward.eligibility_recorded": "reward_qualification",
  "reward.approval_recorded": "reward_qualification",
  "reward.payment_recorded": "reward_payment",
  "programme_setting.changed": "programme_setting",
} as const;

export interface AdminReferralRead {
  id: string;
  createdAt: string;
  reference: string;
  status: (typeof referralStatuses)[number];
  reviewStatus: ReferralReviewStatus;
  reviewRevision: string;
}

export const referralReviewStatuses = [
  "pending",
  "under_review",
  "approved",
  "rejected",
] as const;
export type ReferralReviewStatus = (typeof referralReviewStatuses)[number];

export interface AdminDuplicateRead {
  // Canonical decimal PostgreSQL bigint, never a JavaScript number.
  id: string;
  createdAt: string;
  referralReference: string;
  matchedReferralReference: string;
  // Pair-level chronology only; this does not establish a valid referral or priority.
  earlierSubmissionReference: string;
  earlierSubmissionAt: string;
  status: (typeof duplicateStatuses)[number];
}

export interface AdminRewardRead {
  id: string;
  createdAt: string;
  referralReference: string;
  decision: (typeof rewardDecisions)[number];
  amount: number;
  currency: "EUR";
  approvalStatus?: (typeof rewardApprovalStatuses)[number];
  paid?: boolean;
}

interface AdminAuditBase {
  id: string;
  occurredAt: string;
  entityId: string;
}

type BootstrapAuditEvent =
  | "administrator.first_bootstrap_authorized"
  | "administrator.first_bootstrapped";

export type AdminAuditRead =
  | (AdminAuditBase & {
      eventType: Exclude<keyof typeof auditEvents, BootstrapAuditEvent>;
      entityType: (typeof auditEvents)[keyof typeof auditEvents];
      actorId: string | null;
    })
  | (AdminAuditBase & {
      eventType: "administrator.first_bootstrap_authorized";
      entityType: "participant";
      actorId: null;
      attribution: {
        databaseApprover: string;
        databaseOperator: string;
        approvalReference: string;
      };
    })
  | (AdminAuditBase & {
      eventType: "administrator.first_bootstrapped";
      entityType: "participant";
      actorId: null;
      attribution: {
        databaseOperator: string;
        approvalReference: string;
      };
    });

export interface AdminReadPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface AdminReadPosition {
  timestamp: string;
  id: string;
}

export interface AdminReadQuery<F extends string = string> {
  limit: number;
  after: AdminReadPosition | null;
  startedAt: number | null;
  filter: F | null;
  sort: "newest";
}

// Services must apply actor/task scope and database authorization before pagination.
// Return at most limit + 1 rows in descending timestamp/id order; never load a whole table.
export type AdminReadService<F extends string> = (
  context: AdminAuthorizationContext,
  query: AdminReadQuery<F>,
) => Promise<unknown>;

export interface AdminReadServices {
  referrals?: AdminReadService<AdminReferralRead["status"]>;
  duplicates?: AdminReadService<AdminDuplicateRead["status"]>;
  rewards?: AdminReadService<AdminRewardRead["decision"]>;
  audit?: AdminReadService<AdminAuditRead["entityType"]>;
  overview?: (context: AdminAuthorizationContext) => Promise<unknown>;
  studentRewardPolicy?: (
    context: AdminAuthorizationContext,
  ) => Promise<unknown>;
  partnerCommissionPolicy?: (
    context: AdminAuthorizationContext,
  ) => Promise<unknown>;
}

export type StudentRewardPolicy = Extract<
  ProgrammeSetting,
  { kind: "student_reward" }
>;
export type PartnerCommissionPolicy = Extract<
  ProgrammeSetting,
  { kind: "partner_commission" }
>;

export const studentRewardPolicy: StudentRewardPolicy = {
  kind: "student_reward",
  amount: "170.00",
  currency: "EUR",
  revision: "1",
};

export const partnerCommissionPolicy: PartnerCommissionPolicy = {
  kind: "partner_commission",
  amount: null,
  currency: null,
  revision: "1",
};

export function validateStudentRewardPolicy(
  value: unknown,
): StudentRewardPolicy {
  return validateProgrammeSetting(value, "student_reward");
}

export function validatePartnerCommissionPolicy(
  value: unknown,
): PartnerCommissionPolicy {
  return validateProgrammeSetting(value, "partner_commission");
}

export interface AdminOverview {
  participantAccounts?: number;
  submittedReferrals?: number;
  referralsAwaitingReview?: number;
  confirmedRegistrations?: number;
  approvedUnpaidRewards?: number;
  paidTotals: { currency: string; amount: string }[];
}

const adminOverviewCountKeys = [
  "participantAccounts",
  "submittedReferrals",
  "referralsAwaitingReview",
  "confirmedRegistrations",
  "approvedUnpaidRewards",
] as const;

export function validateAdminOverview(value: unknown): AdminOverview {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid administrator overview.");
  const record = value as Record<string, unknown>;
  const allowedKeys = new Set<string>(["paidTotals", ...adminOverviewCountKeys]);
  for (const key of Object.keys(record)) {
    if (!allowedKeys.has(key)) throw new Error("Invalid administrator overview.");
  }
  if (!Array.isArray(record["paidTotals"]) || record["paidTotals"].length > 32)
    throw new Error("Invalid administrator overview.");
  const seen = new Set<string>();
  const paidTotals = record["paidTotals"].map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("Invalid administrator overview.");
    const row = item as Record<string, unknown>;
    if (
      Object.keys(row).length !== 2 ||
      typeof row["currency"] !== "string" ||
      !/^[A-Z]{3}$/.test(row["currency"]) ||
      seen.has(row["currency"]) ||
      typeof row["amount"] !== "string" ||
      !/^(?:0|[1-9]\d{0,37})\.\d{2}$/.test(row["amount"])
    )
      throw new Error("Invalid administrator overview.");
    seen.add(row["currency"]);
    return { currency: row["currency"], amount: row["amount"] };
  });

  const overview: AdminOverview = { paidTotals };
  for (const key of adminOverviewCountKeys) {
    if (key in record && record[key] !== undefined) {
      const count = record[key];
      if (
        typeof count !== "number" ||
        !Number.isSafeInteger(count) ||
        count < 0
      ) {
        throw new Error("Invalid administrator overview.");
      }
      overview[key] = count;
    }
  }

  return overview;
}

export interface AdminReadDefinition<T, F extends string = string> {
  resource: keyof AdminReadServices;
  capability: AdminCapability;
  filterName: string;
  filters: readonly F[];
  isRow: (value: unknown) => value is T;
  position: (row: T) => AdminReadPosition;
  filterValue: (row: T) => string;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const reference = /^FE-[A-F0-9]{24}$/;
const bigintId = /^(?:0|[1-9][0-9]{0,18}|-[1-9][0-9]{0,18})$/;

export function isBigintId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    bigintId.test(value) &&
    BigInt(value) >= -9223372036854775808n &&
    BigInt(value) <= 9223372036854775807n
  );
}

function isAuditId(value: unknown): value is string {
  return isBigintId(value) && value !== "0" && !value.startsWith("-");
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match =
    /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)(?:\.(\d{1,6}))?(?:Z|\+00(?::00)?)$/.exec(
      value,
    );
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const monthDays = days[month - 1];
  return (
    year >= 1 &&
    monthDays !== undefined &&
    day >= 1 &&
    day <= monthDays &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59
  );
}

function timestampOrderKey(value: string): string {
  // Compare UTC instants at PostgreSQL precision without altering the cursor value.
  const fractional = /^\.(\d{1,6})/.exec(value.slice(19))?.[1] ?? "";
  return value.slice(0, 10) + value.slice(11, 19) + fractional.padEnd(6, "0");
}

function hasKeys(
  value: unknown,
  keys: readonly string[],
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

function isReference(value: unknown): value is string {
  return typeof value === "string" && reference.test(value);
}

function inList<T extends string>(
  value: unknown,
  values: readonly T[],
): value is T {
  return typeof value === "string" && values.some((entry) => entry === value);
}

function isReferral(value: unknown): value is AdminReferralRead {
  return (
    hasKeys(value, [
      "id",
      "createdAt",
      "reference",
      "status",
      "reviewStatus",
      "reviewRevision",
    ]) &&
    isUuid(value["id"]) &&
    isDate(value["createdAt"]) &&
    isReference(value["reference"]) &&
    inList(value["status"], referralStatuses) &&
    inList(value["reviewStatus"], referralReviewStatuses) &&
    (value["reviewRevision"] === "0" ||
      value["reviewRevision"] === "1" ||
      value["reviewRevision"] === "2")
  );
}

function isDuplicate(value: unknown): value is AdminDuplicateRead {
  return (
    hasKeys(value, [
      "id",
      "createdAt",
      "referralReference",
      "matchedReferralReference",
      "earlierSubmissionReference",
      "earlierSubmissionAt",
      "status",
    ]) &&
    isBigintId(value["id"]) &&
    isDate(value["createdAt"]) &&
    isReference(value["referralReference"]) &&
    isReference(value["matchedReferralReference"]) &&
    isReference(value["earlierSubmissionReference"]) &&
    (value["earlierSubmissionReference"] === value["referralReference"] ||
      value["earlierSubmissionReference"] ===
        value["matchedReferralReference"]) &&
    isDate(value["earlierSubmissionAt"]) &&
    value["referralReference"] !== value["matchedReferralReference"] &&
    inList(value["status"], duplicateStatuses)
  );
}

function isReward(value: unknown): value is AdminRewardRead {
  const keys = [
    "id",
    "createdAt",
    "referralReference",
    "decision",
    "amount",
    "currency",
  ];
  return (
    (hasKeys(value, keys) ||
      hasKeys(value, [...keys, "approvalStatus", "paid"])) &&
    isUuid(value["id"]) &&
    isDate(value["createdAt"]) &&
    isReference(value["referralReference"]) &&
    inList(value["decision"], rewardDecisions) &&
    typeof value["amount"] === "number" &&
    value["amount"] > 0 &&
    value["amount"] <= 9999.99 &&
    /^(?:0|[1-9]\d{0,3})(?:\.\d{1,2})?$/.test(String(value["amount"])) &&
    value["currency"] === "EUR" &&
    (!("approvalStatus" in value) ||
      (inList(value["approvalStatus"], rewardApprovalStatuses) &&
        typeof value["paid"] === "boolean" &&
        (value["approvalStatus"] === "pending" ||
          value["approvalStatus"] === "legacy_unknown" ||
          value["decision"] === "qualified") &&
        (!value["paid"] ||
          (value["decision"] === "qualified" &&
            (value["approvalStatus"] === "approved" ||
              value["approvalStatus"] === "legacy_unknown")))))
  );
}

function isDatabasePrincipal(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    new TextEncoder().encode(value).length <= 63 &&
    !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value)
  );
}

function isAudit(value: unknown): value is AdminAuditRead {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const record = value as Record<string, unknown>;
  const bootstrap =
    record["eventType"] === "administrator.first_bootstrap_authorized" ||
    record["eventType"] === "administrator.first_bootstrapped";
  if (
    !hasKeys(value, [
      "id",
      "occurredAt",
      "eventType",
      "entityType",
      "entityId",
      "actorId",
      ...(bootstrap ? ["attribution"] : []),
    ]) ||
    !isAuditId(value["id"]) ||
    !isDate(value["occurredAt"]) ||
    !(value["entityType"] === "duplicate_review"
      ? isBigintId(value["entityId"])
      : isUuid(value["entityId"])) ||
    !inList(
      value["eventType"],
      Object.keys(auditEvents) as Array<keyof typeof auditEvents>,
    )
  )
    return false;
  if (bootstrap) {
    const authorized =
      value["eventType"] === "administrator.first_bootstrap_authorized";
    const attribution = value["attribution"];
    return (
      value["entityType"] === "participant" &&
      value["actorId"] === null &&
      hasKeys(attribution, [
        ...(authorized ? ["databaseApprover"] : []),
        "databaseOperator",
        "approvalReference",
      ]) &&
      (!authorized || isDatabasePrincipal(attribution["databaseApprover"])) &&
      isDatabasePrincipal(attribution["databaseOperator"]) &&
      typeof attribution["approvalReference"] === "string" &&
      /^[A-Za-z0-9._:/-]{1,64}$/.test(attribution["approvalReference"])
    );
  }
  return (
    value["entityType"] === auditEvents[value["eventType"]] &&
    (value["eventType"] === "duplicate.flagged_automatically"
      ? value["actorId"] === null
      : isUuid(value["actorId"]))
  );
}

export const referralRead: AdminReadDefinition<
  AdminReferralRead,
  AdminReferralRead["status"]
> = {
  resource: "referrals",
  capability: "referrals.list.read",
  filterName: "status",
  filters: referralStatuses,
  isRow: isReferral,
  position: (row) => ({ timestamp: row.createdAt, id: row.id }),
  filterValue: (row) => row.status,
};
export const duplicateRead: AdminReadDefinition<
  AdminDuplicateRead,
  AdminDuplicateRead["status"]
> = {
  resource: "duplicates",
  capability: "duplicates.queue.read",
  filterName: "status",
  filters: duplicateStatuses,
  isRow: isDuplicate,
  position: (row) => ({ timestamp: row.createdAt, id: row.id }),
  filterValue: (row) => row.status,
};
export const rewardRead: AdminReadDefinition<
  AdminRewardRead,
  AdminRewardRead["decision"]
> = {
  resource: "rewards",
  capability: "rewards.qualification.read",
  filterName: "decision",
  filters: rewardDecisions,
  isRow: isReward,
  position: (row) => ({ timestamp: row.createdAt, id: row.id }),
  filterValue: (row) => row.decision,
};
export const auditRead: AdminReadDefinition<
  AdminAuditRead,
  AdminAuditRead["entityType"]
> = {
  resource: "audit",
  capability: "audit.history.read",
  filterName: "entityType",
  filters: [
    "participant",
    "referral",
    "duplicate_review",
    "reward_qualification",
    "reward_payment",
    "programme_setting",
  ],
  isRow: isAudit,
  position: (row) => ({ timestamp: row.occurredAt, id: row.id }),
  filterValue: (row) => row.entityType,
};

export function parseAdminReadQuery<T, F extends string>(
  value: unknown,
  definition: AdminReadDefinition<T, F>,
): AdminReadQuery<F> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return null;
  const raw = value as Record<string, unknown>;
  if (
    Object.keys(raw).some(
      (key) =>
        !["limit", "cursor", "sort", definition.filterName].includes(key),
    )
  )
    return null;
  const rawLimit = raw["limit"] ?? "25";
  if (
    typeof rawLimit !== "string" ||
    !/^[1-9]\d{0,2}$/.test(rawLimit) ||
    Number(rawLimit) > 100
  )
    return null;
  const filter = raw[definition.filterName] ?? null;
  if (filter !== null && !inList(filter, definition.filters)) return null;
  if (raw["sort"] !== undefined && raw["sort"] !== "newest") return null;
  let after: AdminReadPosition | null = null;
  let startedAt: number | null = null;
  if (raw["cursor"] !== undefined) {
    const cursor = raw["cursor"];
    if (
      typeof cursor !== "string" ||
      cursor.length > 512 ||
      !/^[A-Za-z0-9_-]+$/.test(cursor)
    )
      return null;
    let decoded: unknown;
    try {
      const buffer = Buffer.from(cursor, "base64url");
      if (buffer.toString("base64url") !== cursor) return null;
      decoded = JSON.parse(buffer.toString("utf8"));
    } catch {
      return null;
    }
    if (
      !hasKeys(decoded, [
        "version",
        "resource",
        "filter",
        "limit",
        "startedAt",
        "timestamp",
        "id",
        "signature",
      ]) ||
      decoded["version"] !== 1 ||
      decoded["resource"] !== definition.resource ||
      decoded["filter"] !== filter ||
      decoded["limit"] !== Number(rawLimit) ||
      typeof decoded["startedAt"] !== "number" ||
      !Number.isSafeInteger(decoded["startedAt"]) ||
      decoded["startedAt"] < 0 ||
      typeof decoded["signature"] !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(decoded["signature"]) ||
      !isDate(decoded["timestamp"]) ||
      typeof decoded["id"] !== "string" ||
      !(definition.resource === "audit"
        ? isAuditId(decoded["id"])
        : definition.resource === "duplicates"
          ? isBigintId(decoded["id"])
          : isUuid(decoded["id"]))
    )
      return null;
    after = { timestamp: decoded["timestamp"], id: decoded["id"] };
    startedAt = decoded["startedAt"];
  }
  return { limit: Number(rawLimit), sort: "newest", filter, after, startedAt };
}

export function compareAdminReadPositions(
  a: AdminReadPosition,
  b: AdminReadPosition,
  resource: keyof AdminReadServices,
): number {
  const aTimestamp = timestampOrderKey(a.timestamp);
  const bTimestamp = timestampOrderKey(b.timestamp);
  if (aTimestamp !== bTimestamp) return aTimestamp < bTimestamp ? -1 : 1;
  if (resource === "audit" || resource === "duplicates")
    return BigInt(a.id) < BigInt(b.id)
      ? -1
      : BigInt(a.id) === BigInt(b.id)
        ? 0
        : 1;
  return a.id < b.id ? -1 : a.id === b.id ? 0 : 1;
}

export function validateAdminReadPage<T>(
  value: unknown,
  query: AdminReadQuery,
  definition: AdminReadDefinition<T>,
  createCursor?: (position: AdminReadPosition) => string,
): AdminReadPage<T> {
  if (
    !hasKeys(value, ["items"]) ||
    !Array.isArray(value["items"]) ||
    value["items"].length > query.limit + 1
  )
    throw new Error("Invalid administrator read response.");
  const items: T[] = [];
  let previous = query.after;
  const ids = new Set<string>();
  for (const row of value["items"]) {
    if (!definition.isRow(row))
      throw new Error("Invalid administrator read record.");
    const position = definition.position(row);
    if (
      (previous &&
        compareAdminReadPositions(position, previous, definition.resource) >=
          0) ||
      ids.has(position.id) ||
      (query.filter !== null && definition.filterValue(row) !== query.filter)
    )
      throw new Error("Invalid administrator read ordering or filter.");
    items.push(row);
    ids.add(position.id);
    previous = position;
  }
  const hasMore = items.length > query.limit;
  const visible = items.slice(0, query.limit);
  const last = visible.at(-1);
  if (hasMore && last && !createCursor)
    throw new Error("Administrator cursor signing is unavailable.");
  const nextCursor =
    hasMore && last && createCursor
      ? createCursor(definition.position(last))
      : null;
  return { items: visible, nextCursor };
}
