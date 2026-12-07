import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { getReferralCookieOptions } from "./referral-auth-cookies";
import { ReferralAuthConfigurationError } from "./referral-auth-errors";
import { sanitizeAuthRedirectPath } from "./auth-redirect";
import type {
  ParticipantRegistrationActionResult,
  ParticipantRegistrationPolicyState,
} from "./referral-auth.server";
import type { ReferralRegistrationInput } from "./referral-auth-validation";

type PlatformConsentInput = {
  locale: PlatformLocale;
  policyVersion: string;
  consentAccepted: true;
};

export type PlatformLocale = "en" | "tr" | "fr" | "sw";

export interface PlatformUserProfile {
  userId: string;
  fullName: string | null;
  phone: string | null;
  nationality: string | null;
  preferredLocale: PlatformLocale;
  accountStatus: "active" | "suspended";
  createdAt: string;
  updatedAt: string;
}

export type ApplicationAuthContext =
  | {
      status: "signed-in";
      email: string;
      emailVerified: boolean;
      profile: PlatformUserProfile | null;
    }
  | { status: "signed-out" }
  | { status: "unavailable" };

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

function createReadOnlySupabaseClient() {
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

export async function loadApplicationAuthContext(): Promise<ApplicationAuthContext> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");
  setResponseHeader("Pragma", "no-cache");

  let supabase;
  try {
    supabase = createReadOnlySupabaseClient();
  } catch (error) {
    if (error instanceof ReferralAuthConfigurationError) {
      return { status: "signed-out" };
    }
    return { status: "unavailable" };
  }

  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError || !session?.access_token) {
    return { status: "signed-out" };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(session.access_token);

  if (userError || !user || !user.email) {
    return { status: "signed-out" };
  }

  const emailVerified = Boolean(user.email_confirmed_at);
  let profile: PlatformUserProfile | null = null;

  try {
    const apiOrigin = getApiOrigin();
    const response = await fetch(`${apiOrigin}/account/profile`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(apiTimeoutMs),
    });
    if (response.ok) {
      const payload = (await response.json()) as { profile?: PlatformUserProfile | null };
      if (payload && typeof payload === "object" && payload.profile) {
        profile = payload.profile;
      }
    }
  } catch {
    // Profile prefill is best-effort; verified Supabase session still gates access cleanly.
  }

  return {
    status: "signed-in",
    email: user.email,
    emailVerified,
    profile,
  };
}

export async function loadPlatformAccountPolicy(
  locale: PlatformLocale,
): Promise<ParticipantRegistrationPolicyState> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");
  try {
    const apiOrigin = getApiOrigin();
    const response = await fetch(
      `${apiOrigin}/account/policy?locale=${encodeURIComponent(locale)}`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(apiTimeoutMs),
      },
    );
    if (!response.ok) return "unavailable";
    const body = (await response.json()) as {
      available?: boolean;
      policyVersion?: string;
      noticeText?: string;
      consentText?: string;
    };
    if (body.available === false) return { status: "closed" };
    if (
      body.available === true &&
      typeof body.policyVersion === "string" &&
      typeof body.noticeText === "string" &&
      typeof body.consentText === "string"
    ) {
      return {
        status: "available",
        policy: {
          policyVersion: body.policyVersion,
          noticeText: body.noticeText,
          consentText: body.consentText,
        },
      };
    }
    return "unavailable";
  } catch {
    return "unavailable";
  }
}

async function submitPlatformConsentWithToken(
  accessToken: string,
  input: PlatformConsentInput,
): Promise<"ok" | "policy-changed" | "unavailable"> {
  const apiOrigin = getApiOrigin();
  const response = await fetch(`${apiOrigin}/account/register-consent`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      locale: input.locale,
      policyVersion: input.policyVersion,
      consentAccepted: input.consentAccepted,
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(apiTimeoutMs),
  });
  if (response.ok) return "ok";
  if (response.status === 409) return "policy-changed";
  return "unavailable";
}

export async function registerPlatformAccountUser(
  input: ReferralRegistrationInput & { nextPath?: string | undefined },
): Promise<ParticipantRegistrationActionResult> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");
  try {
    const request = getRequest();
    const requestOrigin = new URL(request.url).origin;
    const supabase = createReadOnlySupabaseClient();
    const safeNext = sanitizeAuthRedirectPath(input.nextPath);
    const callbackParams = new URLSearchParams({ account: "platform" });
    if (safeNext) callbackParams.set("next", safeNext);
    const emailRedirectTo = `${requestOrigin}/signup/callback?${callbackParams.toString()}`;

    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: { emailRedirectTo },
    });

    if (error) {
      if (error.status === 429) return "rate-limited";
      if (error.status === 400 || error.status === 422) return "invalid";
      return "unavailable";
    }

    if (!data.session?.access_token) {
      return "confirmation-required";
    }

    const consentStatus = await submitPlatformConsentWithToken(data.session.access_token, {
      locale: input.locale,
      policyVersion: input.policyVersion,
      consentAccepted: input.consentAccepted,
    });
    if (consentStatus === "ok") return "signed-in";
    if (consentStatus === "policy-changed") return "policy-changed";
    return "consent-required";
  } catch {
    return "unavailable";
  }
}

export async function completePlatformAccountConsent(
  input: PlatformConsentInput,
): Promise<ParticipantRegistrationActionResult> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");
  try {
    const supabase = createReadOnlySupabaseClient();
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();
    if (error || !session?.access_token) return "invalid";

    const consentStatus = await submitPlatformConsentWithToken(session.access_token, input);
    if (consentStatus === "ok") return "signed-in";
    if (consentStatus === "policy-changed") return "policy-changed";
    return "unavailable";
  } catch {
    return "unavailable";
  }
}
