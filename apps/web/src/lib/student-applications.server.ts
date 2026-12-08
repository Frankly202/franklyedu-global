import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { getReferralCookieOptions } from "./referral-auth-cookies";
import { ReferralAuthConfigurationError } from "./referral-auth-errors";
import type {
  StudentApplicationDetail,
  StudentApplicationDetailState,
  StudentApplicationsListState,
  StudentApplicationSubmissionPayload,
  StudentApplicationSubmissionResult,
  StudentApplicationSubmitActionResult,
  StudentApplicationSummary,
} from "./student-applications";

const apiTimeoutMs = 15_000;

function classifyFetchError(error: unknown): string {
  if (error instanceof DOMException && error.name === "TimeoutError") return "timeout";
  if (error instanceof Error && error.name === "TimeoutError") return "timeout";
  return "network_error";
}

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

  return { accessToken: session.access_token, email: user.email };
}

export async function loadMyStudentApplications(): Promise<StudentApplicationsListState> {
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

  try {
    const apiOrigin = getApiOrigin();
    const response = await fetch(`${apiOrigin}/account/applications`, {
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
    if (!response.ok) return { status: "unavailable", errorCode: `http_${response.status}` };

    const body = (await response.json()) as { applications?: StudentApplicationSummary[] };
    if (!Array.isArray(body.applications)) {
      return { status: "unavailable", errorCode: "invalid_payload" };
    }
    return {
      status: "ready",
      email: session.email,
      applications: body.applications,
    };
  } catch (error) {
    return { status: "unavailable", errorCode: classifyFetchError(error) };
  }
}

export async function loadMyStudentApplicationDetail(
  reference: string,
): Promise<StudentApplicationDetailState> {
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

  try {
    const apiOrigin = getApiOrigin();
    const response = await fetch(
      `${apiOrigin}/account/applications/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(apiTimeoutMs),
      },
    );

    if (response.status === 401) return { status: "unauthenticated" };
    if (response.status === 404 || response.status === 400) {
      return { status: "not-found", email: session.email };
    }
    if (!response.ok) return { status: "unavailable", errorCode: `http_${response.status}` };

    const body = (await response.json()) as { application?: StudentApplicationDetail };
    if (!body.application) return { status: "not-found", email: session.email };

    return {
      status: "ready",
      email: session.email,
      application: body.application,
    };
  } catch (error) {
    return { status: "unavailable", errorCode: classifyFetchError(error) };
  }
}

export async function submitStudentApplicationRequest(
  payload: StudentApplicationSubmissionPayload,
): Promise<StudentApplicationSubmitActionResult> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");
  setResponseHeader("Pragma", "no-cache");

  let session;
  try {
    session = await resolveVerifiedSession();
  } catch {
    return { status: "unavailable" };
  }

  if (!session) return { status: "unauthorized" };

  try {
    const apiOrigin = getApiOrigin();
    const { idempotencyKey, ...bodyPayload } = payload;
    const response = await fetch(`${apiOrigin}/account/applications`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(bodyPayload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(apiTimeoutMs),
    });

    if (response.status === 201 || response.status === 200) {
      const body = (await response.json()) as {
        application?: StudentApplicationSubmissionResult;
      };
      if (body.application?.reference) {
        return { status: "submitted", application: body.application };
      }
      return { status: "unavailable" };
    }

    if (response.status === 401) return { status: "unauthorized" };
    if (response.status === 400) return { status: "invalid" };
    if (response.status === 429) return { status: "rate-limited" };

    const errBody = (await response.json().catch(() => ({}))) as { error?: string };
    if (response.status === 409 && errBody.error === "duplicate_active_application") {
      return { status: "duplicate" };
    }
    if (response.status === 403 && errBody.error === "email_verification_required") {
      return { status: "email-unverified" };
    }
    if (response.status === 403 && errBody.error === "account_suspended") {
      return { status: "suspended" };
    }
    return { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}
