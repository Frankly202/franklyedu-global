import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { getReferralCookieOptions } from "./referral-auth-cookies";
import { ReferralAuthConfigurationError } from "./referral-auth-errors";
import type { PlatformLocale, PlatformUserProfile } from "./platform-account.server";
import type { StudentApplicationSummary } from "./student-applications";

export interface PlatformAuthSessionItem {
  sessionId: string;
  createdAt: string;
  updatedAt: string | null;
  notAfter: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

export type StudentPortalShellState =
  | {
      status: "ready";
      email: string;
      emailVerified: boolean;
      profile: PlatformUserProfile | null;
      applications: StudentApplicationSummary[];
    }
  | { status: "unauthenticated" }
  | { status: "unavailable" };

export interface PlatformProfileUpdateInput {
  fullName: string | null;
  phone: string | null;
  nationality: string | null;
  preferredLocale: PlatformLocale;
}

export type PlatformProfileUpdateResult =
  | { status: "saved"; profile: PlatformUserProfile }
  | { status: "suspended" | "unauthorized" | "invalid" | "unavailable" };

export type PlatformSessionsListState =
  | { status: "ready"; sessions: PlatformAuthSessionItem[] }
  | { status: "unauthenticated" | "suspended" | "unavailable" };

export type PlatformSessionRevokeResult =
  { status: "revoked" } | { status: "not-found" | "unauthenticated" | "suspended" | "unavailable" };

export type PlatformOtherSessionsRevokeResult =
  | { status: "revoked"; revokedCount: number }
  | { status: "unauthenticated" | "suspended" | "unavailable" };

const apiTimeoutMs = 8_000;

function readEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

function getValidatedOrigin(raw: string | null, name: string): string {
  if (!raw) throw new ReferralAuthConfigurationError("missing_configuration", `Missing ${name}.`);
  const parsed = new URL(raw);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new ReferralAuthConfigurationError("invalid_configuration", `Invalid ${name}.`);
  }
  return parsed.origin;
}

function createSessionSupabaseClient() {
  const request = getRequest();
  const isProduction = process.env["NODE_ENV"] === "production";
  const cookieOptions = getReferralCookieOptions(isProduction);
  const supabaseUrl = getValidatedOrigin(readEnv("SUPABASE_URL"), "SUPABASE_URL");
  const supabaseAnonKey = readEnv("SUPABASE_ANON_KEY");
  if (!supabaseAnonKey) {
    throw new ReferralAuthConfigurationError("missing_configuration", "Missing SUPABASE_ANON_KEY.");
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: "pkce",
      persistSession: true,
    },
    cookieOptions,
    cookies: {
      getAll: () => parseCookieHeader(request.headers.get("cookie") ?? ""),
      setAll: (cookiesToSet) => {
        for (const { name, value, options } of cookiesToSet) {
          setResponseHeader(
            "Set-Cookie",
            serializeCookieHeader(name, value, {
              ...options,
              httpOnly: true,
              secure: isProduction,
              sameSite: "lax",
              path: "/",
            }),
          );
        }
      },
    },
  });
}

function getApiOrigin(): string {
  const raw = readEnv("REFERRAL_API_ORIGIN") ?? readEnv("VITE_API_ORIGIN");
  return getValidatedOrigin(raw, "REFERRAL_API_ORIGIN");
}

async function resolveVerifiedSession(): Promise<{
  accessToken: string;
  email: string;
  emailVerified: boolean;
} | null> {
  const supabase = createSessionSupabaseClient();
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError || !session?.access_token) return null;

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(session.access_token);

  if (userError || !user || !user.email) return null;

  return {
    accessToken: session.access_token,
    email: user.email,
    emailVerified: Boolean(user.email_confirmed_at),
  };
}

export async function loadStudentPortalShellData(): Promise<StudentPortalShellState> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");
  setResponseHeader("Pragma", "no-cache");

  let session;
  try {
    session = await resolveVerifiedSession();
  } catch (error) {
    if (error instanceof ReferralAuthConfigurationError) {
      return { status: "unauthenticated" };
    }
    return { status: "unavailable" };
  }

  if (!session) return { status: "unauthenticated" };

  let profile: PlatformUserProfile | null = null;
  let applications: StudentApplicationSummary[] = [];

  try {
    const apiOrigin = getApiOrigin();
    const [profileRes, appsRes] = await Promise.all([
      fetch(`${apiOrigin}/account/profile`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(apiTimeoutMs),
      }),
      fetch(`${apiOrigin}/account/applications`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(apiTimeoutMs),
      }),
    ]);

    if (profileRes.status === 401 || appsRes.status === 401) {
      return { status: "unauthenticated" };
    }

    if (profileRes.ok) {
      const body = (await profileRes.json()) as { profile?: PlatformUserProfile | null };
      if (body?.profile) profile = body.profile;
    }

    if (appsRes.ok) {
      const body = (await appsRes.json()) as { applications?: StudentApplicationSummary[] };
      if (Array.isArray(body?.applications)) applications = body.applications;
    }
  } catch {
    // Render shell with verified identity even if downstream data fetch is temporarily degraded
  }

  return {
    status: "ready",
    email: session.email,
    emailVerified: session.emailVerified,
    profile,
    applications,
  };
}

export async function saveMyPlatformProfile(
  input: PlatformProfileUpdateInput,
): Promise<PlatformProfileUpdateResult> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");

  let session;
  try {
    session = await resolveVerifiedSession();
  } catch {
    return { status: "unavailable" };
  }
  if (!session) return { status: "unauthorized" };

  try {
    const apiOrigin = getApiOrigin();
    const response = await fetch(`${apiOrigin}/account/profile`, {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(apiTimeoutMs),
    });

    if (response.status === 401) return { status: "unauthorized" };
    if (response.status === 403) return { status: "suspended" };
    if (response.status === 400) return { status: "invalid" };
    if (!response.ok) return { status: "unavailable" };

    const body = (await response.json()) as { profile?: PlatformUserProfile };
    if (!body?.profile) return { status: "unavailable" };
    return { status: "saved", profile: body.profile };
  } catch {
    return { status: "unavailable" };
  }
}

export async function loadMyPlatformSessions(): Promise<PlatformSessionsListState> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");

  let session;
  try {
    session = await resolveVerifiedSession();
  } catch {
    return { status: "unavailable" };
  }
  if (!session) return { status: "unauthenticated" };

  try {
    const apiOrigin = getApiOrigin();
    const response = await fetch(`${apiOrigin}/account/sessions`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(apiTimeoutMs),
    });

    if (response.status === 401) return { status: "unauthenticated" };
    if (response.status === 403) return { status: "suspended" };
    if (!response.ok) return { status: "unavailable" };

    const body = (await response.json()) as { sessions?: PlatformAuthSessionItem[] };
    return {
      status: "ready",
      sessions: Array.isArray(body?.sessions) ? body.sessions : [],
    };
  } catch {
    return { status: "unavailable" };
  }
}

export async function revokePlatformSessionById(
  sessionId: string,
): Promise<PlatformSessionRevokeResult> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");

  let session;
  try {
    session = await resolveVerifiedSession();
  } catch {
    return { status: "unavailable" };
  }
  if (!session) return { status: "unauthenticated" };

  try {
    const apiOrigin = getApiOrigin();
    const response = await fetch(`${apiOrigin}/account/sessions/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(apiTimeoutMs),
    });

    if (response.status === 401) return { status: "unauthenticated" };
    if (response.status === 403) return { status: "suspended" };
    if (response.status === 404 || response.status === 400) return { status: "not-found" };
    if (!response.ok) return { status: "unavailable" };
    return { status: "revoked" };
  } catch {
    return { status: "unavailable" };
  }
}

export async function revokeOtherPlatformSessions(): Promise<PlatformOtherSessionsRevokeResult> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");

  let session;
  try {
    session = await resolveVerifiedSession();
  } catch {
    return { status: "unavailable" };
  }
  if (!session) return { status: "unauthenticated" };

  try {
    const apiOrigin = getApiOrigin();
    const response = await fetch(`${apiOrigin}/account/sessions/revoke-others`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(apiTimeoutMs),
    });

    if (response.status === 401) return { status: "unauthenticated" };
    if (response.status === 403) return { status: "suspended" };
    if (!response.ok) return { status: "unavailable" };

    const body = (await response.json()) as { revokedCount?: number };
    return {
      status: "revoked",
      revokedCount: typeof body?.revokedCount === "number" ? body.revokedCount : 0,
    };
  } catch {
    return { status: "unavailable" };
  }
}
