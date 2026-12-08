export const ADMIN_CAPABILITIES = [
  "dashboard.overview.read",
  "participants.account.read_minimal",
  "participants.access.manage",
  "referrals.list.read",
  "referrals.detail.read",
  "referrals.status.update",
  "referrals.review.record",
  "duplicates.queue.read",
  "duplicates.review.record",
  "admissions.verification.record",
  "rewards.qualification.read",
  "rewards.qualification.decide",
  "payments.record.read",
  "payments.record.create",
  "reports.aggregate.read",
  "reports.export",
  "policies.read",
  "policies.manage",
  "administrators.access.read",
  "administrators.access.manage",
  "audit.history.read",
  "audit.history.export",
  "settings.student_reward.read",
  "settings.partner_commission.read",
  "settings.student_reward.manage",
  "settings.partner_commission.manage",
  "privacy.requests.read",
  "privacy.requests.manage",
  "privacy.data.erase",
  "users.list.read",
  "users.status.manage",
  "applications.list.read",
  "applications.status.update",
  "sessions.list.read",
  "sessions.revoke",
] as const;

export type AdminCapability = (typeof ADMIN_CAPABILITIES)[number];

export interface AdminAuthorizationContext {
  actorId: string;
  userAccessToken: string;
  capabilities: readonly AdminCapability[];
}

export interface AdminSessionResponse {
  status: "authorized";
  capabilities: readonly AdminCapability[];
}

/**
 * Validate a dedicated admin-session credential and resolve current assignments on every call.
 * The returned JWT is retained for future user-scoped database operations, never the service role.
 */
export type AdminSessionResolver = (
  adminSessionCredential: string,
  userAccessToken?: string,
) => Promise<unknown | null>;

const adminCapabilitySet = new Set<string>(ADMIN_CAPABILITIES);
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function containsAsciiControl(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (codePoint !== undefined && (codePoint <= 0x20 || codePoint === 0x7f))
      return true;
  }
  return false;
}

export function parseAdminAuthorizationContext(
  value: unknown,
): AdminAuthorizationContext | null {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return null;

  const context = value as Record<string, unknown>;
  const keys = Object.keys(context).sort();
  if (
    keys.length !== 3 ||
    keys[0] !== "actorId" ||
    keys[1] !== "capabilities" ||
    keys[2] !== "userAccessToken" ||
    typeof context["actorId"] !== "string" ||
    !uuidPattern.test(context["actorId"]) ||
    typeof context["userAccessToken"] !== "string" ||
    context["userAccessToken"].length === 0 ||
    context["userAccessToken"].length > 8192 ||
    containsAsciiControl(context["userAccessToken"]) ||
    !Array.isArray(context["capabilities"]) ||
    context["capabilities"].length === 0 ||
    context["capabilities"].some(
      (capability) =>
        typeof capability !== "string" || !adminCapabilitySet.has(capability),
    ) ||
    new Set(context["capabilities"]).size !== context["capabilities"].length
  ) {
    return null;
  }

  return {
    actorId: context["actorId"],
    userAccessToken: context["userAccessToken"],
    capabilities: context["capabilities"] as AdminCapability[],
  };
}

export function hasAdminCapability(
  context: unknown,
  capability: AdminCapability,
): boolean {
  const parsed = parseAdminAuthorizationContext(context);
  return parsed?.capabilities.includes(capability) ?? false;
}

export async function resolveAdminAuthorizationContext(
  adminSessionCredential: string,
  resolveAdminSession: AdminSessionResolver,
  verifyAccessToken: (accessToken: string) => Promise<string | null>,
  userAccessToken?: string,
): Promise<AdminAuthorizationContext | null> {
  if (
    !adminSessionCredential ||
    adminSessionCredential.length > 8192 ||
    containsAsciiControl(adminSessionCredential) ||
    (userAccessToken !== undefined &&
      (!userAccessToken ||
        userAccessToken.length > 8192 ||
        containsAsciiControl(userAccessToken)))
  ) {
    return null;
  }

  const resolved = await resolveAdminSession(
    adminSessionCredential,
    userAccessToken,
  );
  const context = parseAdminAuthorizationContext(resolved);
  if (!context) return null;
  if (adminSessionCredential === context.userAccessToken) return null;
  if (
    userAccessToken !== undefined &&
    userAccessToken !== context.userAccessToken
  )
    return null;

  const verifiedActorId = await verifyAccessToken(context.userAccessToken);
  if (verifiedActorId !== context.actorId) return null;

  return context;
}
