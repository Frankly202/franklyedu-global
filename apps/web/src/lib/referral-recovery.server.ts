import { createClient } from "@supabase/supabase-js";
import { parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { createReferralLoginLimit } from "./referral-login-limit";
import { isRejectedReferralSession } from "./referral-auth-errors";
import {
  getRecoveryCookieName,
  resolveRecoveryOrigin,
  validRecoveryHash,
} from "./referral-recovery-validation";

const allowRequest = createReferralLoginLimit();
const allowReset = createReferralLoginLimit();

function recoveryCookieOptions(isSecure: boolean) {
  return {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 600,
  };
}

function resolvedOrigin(requestUrl = getRequest().url): string | null {
  if (!process.env["SUPABASE_ANON_KEY"]?.trim()) return null;
  return resolveRecoveryOrigin(
    requestUrl,
    process.env["SUPABASE_URL"] ?? "",
    process.env["NODE_ENV"] === "production",
  );
}

function available() {
  return resolvedOrigin() !== null;
}

function privateResponse() {
  setResponseHeader("Cache-Control", "private, no-store");
  setResponseHeader("Referrer-Policy", "no-referrer");
}

function client() {
  return createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_ANON_KEY"] ?? "", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function clearRecovery(isSecure: boolean, clearAuth = false) {
  const options = recoveryCookieOptions(isSecure);
  const expired = [
    serializeCookieHeader(getRecoveryCookieName(isSecure), "", { ...options, maxAge: 0 }),
  ];
  if (clearAuth) {
    for (const cookie of parseCookieHeader(getRequest().headers.get("cookie") ?? "")) {
      if (/^(?:__Host-)?franklyedu-referral-auth(?:\.\d+)?$/.test(cookie.name)) {
        expired.push(
          serializeCookieHeader(cookie.name, "", {
            httpOnly: true,
            secure: cookie.name.startsWith("__Host-") || isSecure,
            sameSite: "lax",
            path: "/",
            maxAge: 0,
          }),
        );
      }
    }
  }
  setResponseHeader("Set-Cookie", expired);
}

function report(stage: string, error: unknown) {
  console.error(
    JSON.stringify({
      event: "referral_recovery_failure",
      stage,
      errorType: error instanceof Error ? error.name : "UnknownError",
    }),
  );
}

export function recoveryAvailability() {
  privateResponse();
  return available();
}

export async function requestRecovery(email: string) {
  privateResponse();
  const origin = resolvedOrigin();
  if (!origin) return "unavailable" as const;
  if (!allowRequest()) return "sent" as const;
  try {
    const { error } = await client().auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/referrals/recovery/callback`,
    });
    if (error) report("request", error);
  } catch (error) {
    report("request", error);
  }
  // Provider rejection, account absence and throttling have the same public response.
  return "sent" as const;
}

export function receiveRecoveryCallback(request: Request): Response {
  const url = new URL(request.url);
  const origin = resolvedOrigin(request.url);
  const isSecure = origin ? origin.startsWith("https://") : url.protocol === "https:";
  const hasError = Boolean(url.searchParams.get("error") || url.searchParams.get("error_code"));
  const token = url.searchParams.get("token_hash");
  const accepted =
    Boolean(origin) &&
    !hasError &&
    validRecoveryHash(token) &&
    url.searchParams.get("type") === "recovery";
  const options = recoveryCookieOptions(isSecure);
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/referrals/recovery/reset${accepted ? "" : "?status=invalid"}`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "Set-Cookie": serializeCookieHeader(getRecoveryCookieName(isSecure), accepted ? token : "", {
        ...options,
        maxAge: accepted ? 600 : 0,
      }),
    },
  });
}

export async function resetRecoveryPassword(password: string) {
  privateResponse();
  const origin = resolvedOrigin();
  if (!origin) return "unavailable" as const;
  if (!allowReset()) return "unavailable" as const;
  const isSecure = origin.startsWith("https://");
  const cookieName = getRecoveryCookieName(isSecure);
  const token =
    parseCookieHeader(getRequest().headers.get("cookie") ?? "").find(
      (cookie) => cookie.name === cookieName,
    )?.value ?? null;
  if (!validRecoveryHash(token)) {
    clearRecovery(isSecure);
    return "invalid" as const;
  }
  const supabase = client();
  try {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: token, type: "recovery" });
    if (error || !data.session) {
      if (error && !isRejectedReferralSession(error)) {
        report("verify", error);
        return "unavailable" as const;
      }
      clearRecovery(isSecure);
      return "invalid" as const;
    }
    // Consume the link even on update failure; never install a login session in browser cookies.
    clearRecovery(isSecure, true);
    let updated = false;
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        report("update", updateError);
        return "unavailable" as const;
      }
      updated = true;
    } finally {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
      if (signOutError) {
        report("cleanup", signOutError);
        updated = false;
      }
    }
    return updated ? ("success" as const) : ("unavailable" as const);
  } catch (error) {
    report("reset", error);
    return "unavailable" as const;
  }
}
