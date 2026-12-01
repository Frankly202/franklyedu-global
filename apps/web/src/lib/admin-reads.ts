import { auditRead, duplicateRead, referralRead, rewardRead } from "../../../api/src/admin-read";
import type { AdminCapability } from "../../../api/src/admin-auth";
import type {
  AdminOverview,
  StudentRewardPolicy,
  PartnerCommissionPolicy,
} from "../../../api/src/admin-read";

export const adminAreas = {
  referrals: {
    title: "Referrals",
    description: "Follow intake and admission status.",
    definition: referralRead,
  },
  duplicates: {
    title: "Duplicate review",
    description: "Review signals are not final duplicate decisions.",
    definition: duplicateRead,
  },
  rewards: {
    title: "Reward qualifications",
    description: "Qualification decisions are separate from payment records.",
    definition: rewardRead,
  },
  audit: {
    title: "Audit history",
    description: "Minimized, attributed programme events.",
    definition: auditRead,
  },
} as const;

export type AdminArea = keyof typeof adminAreas;
export interface AdminReadSearch {
  view: AdminArea;
  filter: string;
  cursor: string;
  limit: number;
  invalid: boolean;
}

export function parseAdminReadSearch(value: unknown): AdminReadSearch {
  const fallback: AdminReadSearch = {
    view: "referrals",
    filter: "",
    cursor: "",
    limit: 5,
    invalid: true,
  };
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  const raw = value as Record<string, unknown>;
  const view = raw["view"] ?? "referrals";
  if (typeof view !== "string" || !Object.hasOwn(adminAreas, view)) return fallback;
  const area = view as AdminArea;
  const filter = raw["filter"] ?? "";
  const cursor = raw["cursor"] ?? "";
  const limit = raw["limit"] ?? 5;
  const validLimit =
    (typeof limit === "number" && Number.isInteger(limit)) ||
    (typeof limit === "string" && /^(5|10|25)$/.test(limit));
  const invalid =
    Object.keys(raw).some(
      (key) => !["view", "filter", "cursor", "limit", "invalid"].includes(key),
    ) ||
    raw["invalid"] === true ||
    typeof filter !== "string" ||
    (filter !== "" && !adminAreas[area].definition.filters.some((item) => item === filter)) ||
    typeof cursor !== "string" ||
    cursor.length > 512 ||
    (cursor !== "" && !/^[A-Za-z0-9_-]+$/.test(cursor)) ||
    !validLimit ||
    ![5, 10, 25].includes(Number(limit));
  return invalid
    ? { ...fallback, view: area }
    : { view: area, filter, cursor, limit: Number(limit), invalid: false };
}

export interface AdminQueueRow {
  id: string;
  title: string;
  status: string;
  timestamp: string;
  details: { label: string; value: string }[];
  reviewStatus?: "pending" | "under_review" | "approved" | "rejected";
  reviewRevision?: string;
}

export type AdminReadFailure = "expired" | "forbidden" | "unavailable" | "invalid" | "error";
export type AdminQueueResult =
  | { status: "ready"; rows: AdminQueueRow[]; nextCursor: string | null }
  | { status: AdminReadFailure };
export type AdminPolicyResult<T> = { status: "ready"; data: T } | { status: "unavailable" };
export interface AdminSettings {
  studentReward?: AdminPolicyResult<StudentRewardPolicy>;
  partnerCommission?: AdminPolicyResult<PartnerCommissionPolicy>;
}
export interface AdminWorkspaceData {
  search: AdminReadSearch;
  capabilities: AdminCapability[];
  result: AdminQueueResult;
  source?:
    | "local-database"
    | "staging-database"
    | "production-database"
    | "staging-preview-mock"
    | undefined;
  overview?: { status: "ready"; data: AdminOverview } | { status: "unavailable" } | undefined;
  activity?: AdminQueueResult | undefined;
  settings?: AdminSettings | undefined;
}

export interface AdminQueueRouteSearch {
  filter?: string;
  cursor?: string;
  limit?: number;
  invalid?: boolean;
}

export function validateAdminQueueRouteSearch(
  view: AdminArea,
  value: Record<string, unknown>,
): AdminQueueRouteSearch {
  const parsed = parseAdminQueueSearch(view, value);
  const out: AdminQueueRouteSearch = {};
  if (parsed.filter) out.filter = parsed.filter;
  if (parsed.cursor) out.cursor = parsed.cursor;
  if (parsed.limit !== 5) out.limit = parsed.limit;
  if (parsed.invalid) out.invalid = true;
  return out;
}

export function isLiveAdminDatabase(source?: AdminWorkspaceData["source"]): boolean {
  return (
    source === "local-database" || source === "staging-database" || source === "production-database"
  );
}

export function isStagingPreviewMock(source?: AdminWorkspaceData["source"]): boolean {
  return source === "staging-preview-mock";
}

export function parseAdminQueueSearch(view: AdminArea, value: unknown): AdminReadSearch {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return parseAdminReadSearch({ view });
  }
  const raw = value as Record<string, unknown>;
  const cleaned: Record<string, unknown> = { view };
  for (const key of ["filter", "cursor", "limit", "invalid"]) {
    if (key in raw) cleaned[key] = raw[key];
  }
  return parseAdminReadSearch(cleaned);
}

export function canManageProgramme(capabilities: readonly AdminCapability[]) {
  const operations: readonly AdminCapability[] = [
    "settings.student_reward.manage",
    "settings.partner_commission.manage",
    "duplicates.review.record",
    "referrals.review.record",
    "admissions.verification.record",
    "rewards.qualification.decide",
    "privacy.requests.manage",
    "privacy.data.erase",
  ];
  return operations.some((capability) => capabilities.includes(capability));
}

export function adminLabel(value: string) {
  return value
    .split(/[._]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
