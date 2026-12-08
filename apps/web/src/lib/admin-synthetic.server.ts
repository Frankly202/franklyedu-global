import {
  hasAdminCapability,
  resolveAdminAuthorizationContext,
  type AdminCapability,
} from "../../../api/src/admin-auth";
import {
  auditRead,
  duplicateRead,
  referralRead,
  rewardRead,
  compareAdminReadPositions,
  parseAdminReadQuery,
  validateAdminReadPage,
  studentRewardPolicy,
  partnerCommissionPolicy,
  type AdminReadDefinition,
  type AdminReadQuery,
  type AdminReadService,
  type AdminReadServices,
} from "../../../api/src/admin-read";
import type { AdminReadTransport } from "./admin-read-client.server";
import { createAdminReadCursorService } from "../../../api/src/admin-read-cursor";

export const syntheticAdminCredential = "synthetic-preview-admin-only";
const actorId = "11111111-1111-4111-8111-111111111111";
const userAccessToken = "synthetic-preview-verified-user";
export const syntheticAdminCursors = createAdminReadCursorService({
  ADMIN_SESSION_PROOF_SECRET: "ab".repeat(32),
});
const id = (index: number) => `22222222-2222-4222-8222-${String(index).padStart(12, "0")}`;
const reference = (index: number) => `FE-${index.toString(16).toUpperCase().padStart(24, "0")}`;
const rows = Array.from({ length: 12 }, (_, index) => {
  const number = 12 - index;
  return {
    number,
    id: id(number),
    createdAt: `2026-11-${String(10 + Math.ceil(number / 4)).padStart(2, "0")}T12:00:00.000001Z`,
  };
});

export const syntheticAdminCapabilities: AdminCapability[] = [
  "dashboard.overview.read",
  "users.list.read",
  "applications.list.read",
  "sessions.list.read",
  "referrals.list.read",
  "duplicates.queue.read",
  "rewards.qualification.read",
  "audit.history.read",
  "settings.student_reward.read",
  "settings.partner_commission.read",
];

function mockService<T, F extends string>(
  definition: AdminReadDefinition<T, F>,
  items: T[],
): AdminReadService<F> {
  return async (_context, query) => ({
    items: items.filter((item) => matches(item, query, definition)).slice(0, query.limit + 1),
  });
}

export const syntheticAdminServices = {
  referrals: mockService(
    referralRead,
    rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      reference: reference(row.number),
      status: row.number % 3 === 0 ? "enrolled" : "submitted",
      reviewStatus: "pending",
      reviewRevision: "0",
    })),
  ),
  duplicates: mockService(
    duplicateRead,
    rows.map((row) => ({
      id: String(row.number),
      createdAt: row.createdAt,
      referralReference: reference(row.number),
      matchedReferralReference: reference(row.number + 20),
      earlierSubmissionReference: reference(row.number + 20),
      earlierSubmissionAt: row.createdAt,
      status: row.number % 3 === 0 ? "not_duplicate" : "pending",
    })),
  ),
  rewards: mockService(
    rewardRead,
    rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      referralReference: reference(row.number),
      decision: row.number % 3 === 0 ? "qualified" : "pending",
      amount: 170,
      currency: "EUR",
    })),
  ),
  audit: mockService(
    auditRead,
    rows.map((row) => ({
      id: String(row.number),
      occurredAt: row.createdAt,
      entityId: row.id,
      actorId,
      eventType: "referral.created",
      entityType: "referral",
    })),
  ),
} satisfies AdminReadServices;

// An in-memory test double, not authentication, session issuance, or a network service.
export function createSyntheticAdminTransport(
  capabilities: readonly AdminCapability[] = syntheticAdminCapabilities,
): AdminReadTransport {
  return async (path, init) => {
    const respond = (body: unknown, status = 200) =>
      Response.json(body, { status, headers: { "cache-control": "no-store" } });
    const token = new Headers(init.headers).get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
    if (!token || init.method !== "GET") return respond({ error: "Authentication required." }, 401);
    const context = await resolveAdminAuthorizationContext(
      token,
      async (credential) =>
        credential === syntheticAdminCredential ? { actorId, userAccessToken, capabilities } : null,
      async (jwt) => (jwt === userAccessToken ? actorId : null),
    );
    if (!context) return respond({ error: "Administrator access is unavailable." }, 403);
    const url = new URL(path, "https://synthetic.invalid");
    if (url.pathname === "/admin/session")
      return respond({ status: "authorized", capabilities: context.capabilities });
    if (url.pathname === "/admin/v1/overview") {
      if (!hasAdminCapability(context, "dashboard.overview.read"))
        return respond({ error: "Forbidden." }, 403);
      if (url.search) return respond({ error: "Invalid request." }, 400);
      return respond({
        participantAccounts: 8,
        submittedReferrals: 12,
        referralsAwaitingReview: 6,
        confirmedRegistrations: 4,
        approvedUnpaidRewards: 2,
        paidTotals: [{ currency: "EUR", amount: "340.00" }],
      });
    }
    if (url.pathname === "/admin/v1/settings/student-reward") {
      if (!hasAdminCapability(context, "settings.student_reward.read"))
        return respond({ error: "Forbidden." }, 403);
      if (url.search) return respond({ error: "Invalid request." }, 400);
      return respond(studentRewardPolicy);
    }
    if (url.pathname === "/admin/v1/settings/partner-commission") {
      if (!hasAdminCapability(context, "settings.partner_commission.read"))
        return respond({ error: "Forbidden." }, 403);
      if (url.search) return respond({ error: "Invalid request." }, 400);
      return respond(partnerCommissionPolicy);
    }

    async function read<T, F extends string>(
      definition: AdminReadDefinition<T, F>,
      service: AdminReadService<F>,
    ) {
      if (!hasAdminCapability(context, definition.capability))
        return respond({ error: "Forbidden." }, 403);
      const raw: Record<string, string | string[]> = {};
      for (const key of url.searchParams.keys()) {
        const values = url.searchParams.getAll(key);
        raw[key] = values.length === 1 && values[0] !== undefined ? values[0] : values;
      }
      const query = parseAdminReadQuery(raw, definition);
      if (!query) return respond({ error: "Invalid request." }, 400);
      if (!context) return respond({ error: "Forbidden." }, 403);
      if (
        query.after &&
        (typeof raw["cursor"] !== "string" ||
          !syntheticAdminCursors.verify(raw["cursor"], definition.resource, query, context.actorId))
      )
        return respond({ error: "Invalid request." }, 400);
      return respond(
        validateAdminReadPage(await service(context, query), query, definition, (position) =>
          syntheticAdminCursors.issue(definition.resource, query, position, context.actorId),
        ),
      );
    }
    switch (url.pathname) {
      case "/admin/v1/referrals":
        return read(referralRead, syntheticAdminServices.referrals);
      case "/admin/v1/duplicates":
        return read(duplicateRead, syntheticAdminServices.duplicates);
      case "/admin/v1/rewards":
        return read(rewardRead, syntheticAdminServices.rewards);
      case "/admin/v1/audit":
        return read(auditRead, syntheticAdminServices.audit);
      default:
        return respond({ error: "Not found." }, 404);
    }
  };
}

function matches<T>(item: T, query: AdminReadQuery, definition: AdminReadDefinition<T>) {
  if (query.filter !== null && definition.filterValue(item) !== query.filter) return false;
  if (!query.after) return true;
  const position = definition.position(item);
  return compareAdminReadPositions(position, query.after, definition.resource) < 0;
}
