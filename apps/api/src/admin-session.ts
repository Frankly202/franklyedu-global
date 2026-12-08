import {
  type AdminCapability,
  type AdminSessionResolver,
} from "./admin-auth.js";
import {
  createAdminProofService,
  type AdminProofBinding,
} from "./admin-proof.js";
import { createUserScopedClient } from "./supabase-user-client.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jwtPartPattern = /^[A-Za-z0-9_-]+$/;

const implementedReadCapabilities = [
  "dashboard.overview.read",
  "referrals.list.read",
  "duplicates.queue.read",
  "rewards.qualification.read",
  "audit.history.read",
  "settings.student_reward.read",
  "settings.partner_commission.read",
] as const satisfies readonly AdminCapability[];

export function parseVerifiedSession(
  accessToken: string,
  verifiedUserId: string,
): AdminProofBinding | null {
  const parts = accessToken.split(".");
  if (
    parts.length !== 3 ||
    !parts[1] ||
    parts.some((part) => !jwtPartPattern.test(part)) ||
    !uuidPattern.test(verifiedUserId)
  )
    return null;

  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  if (typeof claims !== "object" || claims === null || Array.isArray(claims))
    return null;
  const payload = claims as Record<string, unknown>;
  if (
    typeof payload["sub"] !== "string" ||
    payload["sub"].toLowerCase() !== verifiedUserId.toLowerCase() ||
    typeof payload["session_id"] !== "string" ||
    !uuidPattern.test(payload["session_id"])
  )
    return null;
  return {
    userId: verifiedUserId.toLowerCase(),
    sessionId: payload["session_id"].toLowerCase(),
  };
}

interface TrustedAdminSessionDependencies {
  verifyAccessToken: (accessToken: string) => Promise<string | null>;
  verifyProof: (proof: string, binding: AdminProofBinding) => boolean;
  isSessionActive: (accessToken: string) => Promise<boolean>;
  isAdmin: (accessToken: string, userId: string) => Promise<boolean>;
  settingsManagement?: boolean;
  duplicateReview?: boolean;
  referralReview?: boolean;
  admissionVerification?: boolean;
  rewardDecisions?: boolean;
  privacyRequests?: boolean;
  platformManagement?: boolean;
  privacyAccess?: (accessToken: string, userId: string) => Promise<unknown>;
}

export function createTrustedAdminSessionResolver(
  dependencies: TrustedAdminSessionDependencies,
): AdminSessionResolver {
  if (
    typeof dependencies.verifyAccessToken !== "function" ||
    typeof dependencies.verifyProof !== "function" ||
    typeof dependencies.isSessionActive !== "function" ||
    typeof dependencies.isAdmin !== "function" ||
    (dependencies.privacyRequests &&
      typeof dependencies.privacyAccess !== "function")
  )
    throw new Error(
      "Administrator authorization dependencies are unavailable.",
    );

  return async (proof, accessToken) => {
    if (
      !proof ||
      proof.length > 1024 ||
      !accessToken ||
      accessToken.length > 8192 ||
      proof === accessToken
    )
      return null;

    const userId = await dependencies.verifyAccessToken(accessToken);
    if (!userId) return null;
    const binding = parseVerifiedSession(accessToken, userId);
    if (!binding || dependencies.verifyProof(proof, binding) !== true)
      return null;
    const active = await dependencies.isSessionActive(accessToken);
    if (typeof active !== "boolean")
      throw new Error("Administrator session status is unavailable.");
    if (!active) return null;
    const admin = await dependencies.isAdmin(accessToken, binding.userId);
    if (typeof admin !== "boolean")
      throw new Error("Administrator authorization is unavailable.");
    if (!admin) return null;
    let privacyRoles: string[] = [];
    if (dependencies.privacyRequests) {
      const roles = await dependencies.privacyAccess!(
        accessToken,
        binding.userId,
      );
      if (
        !Array.isArray(roles) ||
        roles.some(
          (role) => role !== "management" && role !== "technical_admin",
        ) ||
        new Set(roles).size !== roles.length
      )
        throw new Error("Privacy administrator access is unavailable.");
      privacyRoles = roles;
    }
    const capabilities: AdminCapability[] = [...implementedReadCapabilities];
    if (dependencies.settingsManagement)
      capabilities.push(
        "settings.student_reward.manage",
        "settings.partner_commission.manage",
      );
    if (dependencies.duplicateReview)
      capabilities.push("duplicates.review.record");
    if (dependencies.referralReview)
      capabilities.push("referrals.review.record");
    if (dependencies.admissionVerification)
      capabilities.push("admissions.verification.record");
    if (dependencies.rewardDecisions)
      capabilities.push(
        "rewards.qualification.decide",
        "payments.record.create",
      );
    if (privacyRoles.length) capabilities.push("privacy.requests.read");
    if (privacyRoles.includes("management"))
      capabilities.push("privacy.requests.manage");
    if (privacyRoles.includes("technical_admin"))
      capabilities.push("privacy.data.erase");
    if (dependencies.platformManagement)
      capabilities.push(
        "users.list.read",
        "users.status.manage",
        "applications.list.read",
        "applications.status.update",
        "sessions.list.read",
        "sessions.revoke",
      );
    return {
      actorId: binding.userId,
      userAccessToken: accessToken,
      capabilities,
    };
  };
}

export function createAdminSessionStatusLookup(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (accessToken: string): Promise<boolean> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client.rpc("referral_current_session_exists");
    if (error || typeof data !== "boolean")
      throw new Error("Administrator session status is unavailable.");
    return data;
  };
}

export function createAdminRoleLookup(supabaseUrl: string, anonKey: string) {
  return async (accessToken: string, userId: string): Promise<boolean> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client
      .from("referral_participants")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error("Administrator authorization is unavailable.");
    if (data === null) return false;
    if (data.role !== "admin" && data.role !== "participant")
      throw new Error("Administrator authorization is unavailable.");
    return data.role === "admin";
  };
}

export function createPrivacyAccessLookup(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (accessToken: string, userId: string): Promise<unknown> => {
    if (!parseVerifiedSession(accessToken, userId))
      throw new Error("Privacy administrator identity is unavailable.");
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client.rpc("referral_privacy_current_roles");
    if (error || !Array.isArray(data))
      throw new Error("Privacy administrator access is unavailable.");
    if (data.some((role) => typeof role !== "string"))
      throw new Error("Privacy administrator access is unavailable.");
    return data;
  };
}

export function createSupabaseAdminSessionResolver(
  supabaseUrl: string,
  anonKey: string,
  verifyAccessToken: (accessToken: string) => Promise<string | null>,
  env: NodeJS.ProcessEnv = process.env,
  settingsManagement = false,
  duplicateReview = false,
  referralReview = false,
  admissionVerification = false,
  rewardDecisions = false,
  privacyRequests = false,
  platformManagement = false,
): AdminSessionResolver {
  let resolver: AdminSessionResolver | undefined;
  return async (proof, accessToken) => {
    if (!resolver) {
      const proofService = createAdminProofService(env);
      resolver = createTrustedAdminSessionResolver({
        verifyAccessToken,
        verifyProof: proofService.verify,
        isSessionActive: createAdminSessionStatusLookup(supabaseUrl, anonKey),
        isAdmin: createAdminRoleLookup(supabaseUrl, anonKey),
        privacyRequests,
        ...(privacyRequests
          ? { privacyAccess: createPrivacyAccessLookup(supabaseUrl, anonKey) }
          : {}),
        settingsManagement,
        duplicateReview,
        referralReview,
        admissionVerification,
        rewardDecisions,
        platformManagement,
      });
    }
    return resolver(proof, accessToken);
  };
}
