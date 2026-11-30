import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { createAdminProofService } from "../../../api/src/admin-proof";
import { ADMIN_CAPABILITIES } from "../../../api/src/admin-auth";
import { parseVerifiedSession } from "../../../api/src/admin-session";
import {
  getAdminCookieOptions,
  getAdminProviderCookieOptions,
  readAdminSessionCredential,
} from "./admin-auth-cookies.server";
import { createReferralLoginLimit } from "./referral-login-limit";
import { isRejectedReferralSession } from "./referral-auth-errors";
import type { ReferralLoginCredentials } from "./referral-auth-validation";

type AdminAuthState = "signed-in" | "signed-out" | "unavailable" | "disabled";
const allowLogin = createReferralLoginLimit();

function localOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "http:" ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

function configuration() {
  if (!import.meta.env.DEV || process.env["NODE_ENV"] === "production") return null;
  const supabaseUrl = localOrigin(process.env["SUPABASE_URL"]);
  const apiOrigin = localOrigin(import.meta.env["VITE_API_ORIGIN"]);
  const requestOrigin = localOrigin(new URL(getRequest().url).origin);
  const anonKey = process.env["SUPABASE_ANON_KEY"];
  if (!supabaseUrl || !apiOrigin || !requestOrigin || !anonKey) return null;
  return { supabaseUrl, apiOrigin, anonKey };
}

function privateResponse() {
  setResponseHeader("Cache-Control", "private, no-store");
  setResponseHeader("Pragma", "no-cache");
}

function adminCookies() {
  const providerName = getAdminProviderCookieOptions(false).name;
  const proofName = getAdminCookieOptions(false).name;
  return parseCookieHeader(getRequest().headers.get("cookie") ?? "").filter(
    ({ name }) =>
      name === proofName || name === providerName || name.startsWith(`${providerName}.`),
  );
}

function clearCookies(): string[] {
  const provider = getAdminProviderCookieOptions(false);
  const proof = getAdminCookieOptions(false);
  const names = new Set([proof.name, provider.name, ...adminCookies().map(({ name }) => name)]);
  return [...names].map((name) =>
    serializeCookieHeader(name, "", { ...(name === proof.name ? proof : provider), maxAge: 0 }),
  );
}

function client(config: NonNullable<ReturnType<typeof configuration>>, pending: string[]) {
  const options = getAdminProviderCookieOptions(false);
  const rawNames = (getRequest().headers.get("cookie") ?? "")
    .split(";")
    .map((part) => {
      const separator = part.indexOf("=");
      return separator > 0 ? part.slice(0, separator).trim() : "";
    })
    .filter((name) => name === options.name || name.startsWith(`${options.name}.`));
  if (new Set(rawNames).size !== rawNames.length)
    throw new Error("Ambiguous administrator cookies.");
  const cookies = adminCookies().filter(
    ({ name }) => name === options.name || name.startsWith(`${options.name}.`),
  );
  return createServerClient(config.supabaseUrl, config.anonKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: true },
    cookieOptions: options,
    cookies: {
      getAll: () => cookies,
      setAll: (updates) => {
        for (const { name, value, options: cookieOptions } of updates) {
          pending.push(
            serializeCookieHeader(name, value, {
              ...cookieOptions,
              httpOnly: true,
              sameSite: "lax",
              path: "/",
            }),
          );
        }
      },
    },
  });
}

async function authorize(apiOrigin: string, proof: string, token: string): Promise<boolean> {
  const response = await fetch(`${apiOrigin}/admin/session`, {
    headers: { authorization: `Bearer ${proof}`, "x-admin-user-token": token },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new Error("Administrator authorization is unavailable.");
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).length !== 2 ||
    !("status" in body) ||
    body.status !== "authorized" ||
    !("capabilities" in body) ||
    !Array.isArray(body.capabilities) ||
    body.capabilities.length === 0 ||
    body.capabilities.some(
      (capability) =>
        typeof capability !== "string" || !ADMIN_CAPABILITIES.some((known) => known === capability),
    ) ||
    new Set(body.capabilities).size !== body.capabilities.length
  )
    throw new Error("Invalid administrator authorization response.");
  return true;
}

function setCookies(cookies: string[]) {
  if (cookies.length) setResponseHeader("Set-Cookie", cookies);
}

export async function adminLogin(credentials: ReferralLoginCredentials): Promise<AdminAuthState> {
  privateResponse();
  const config = configuration();
  if (!config) return "disabled";
  if (!allowLogin()) return "unavailable";
  const pending: string[] = [];
  let supabase: ReturnType<typeof client> | undefined;
  let createdSession = false;
  let stage = "password";
  try {
    supabase = client(config, pending);
    const { data, error } = await supabase.auth.signInWithPassword(credentials);
    if (error) {
      if (error.status === 400 || error.status === 401 || error.status === 403) {
        setCookies(clearCookies());
        return "signed-out";
      }
      throw new Error("Administrator sign-in is unavailable.");
    }
    if (!data.session || !data.user) throw new Error("Administrator session is unavailable.");
    createdSession = true;
    stage = "verify_identity";
    const verified = await supabase.auth.getUser(data.session.access_token);
    if (verified.error || !verified.data.user || verified.data.user.id !== data.user.id)
      throw new Error("Administrator identity verification is unavailable.");
    stage = "bind_session";
    const binding = parseVerifiedSession(data.session.access_token, verified.data.user.id);
    if (!binding) throw new Error("Administrator session binding is unavailable.");
    stage = "authorize";
    const proof = createAdminProofService().issue(binding);
    if (!(await authorize(config.apiOrigin, proof, data.session.access_token))) {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw new Error("Administrator session cleanup is unavailable.");
      createdSession = false;
      setCookies(clearCookies());
      return "signed-out";
    }
    setCookies([
      ...clearCookies(),
      ...pending,
      serializeCookieHeader(getAdminCookieOptions(false).name, proof, getAdminCookieOptions(false)),
    ]);
    return "signed-in";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_login_failure",
        stage,
        errorType: error instanceof Error ? error.name : "UnknownError",
      }),
    );
    if (createdSession && supabase) {
      try {
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) throw signOutError;
      } catch (cleanupError) {
        console.error(
          JSON.stringify({
            event: "admin_login_cleanup_failure",
            errorType: cleanupError instanceof Error ? cleanupError.name : "UnknownError",
          }),
        );
      }
    }
    setCookies(clearCookies());
    return "unavailable";
  }
}

export async function adminSession(): Promise<AdminAuthState> {
  privateResponse();
  const config = configuration();
  if (!config) return "disabled";
  const proof = readAdminSessionCredential(getRequest().headers.get("cookie") ?? "", false);
  if (!proof) return "signed-out";
  const pending: string[] = [];
  try {
    const supabase = client(config, pending);
    const session = await supabase.auth.getSession();
    if (session.error && !isRejectedReferralSession(session.error))
      throw new Error("Administrator provider session is unavailable.");
    if (session.error || !session.data.session) {
      setCookies(clearCookies());
      return "signed-out";
    }
    const token = session.data.session.access_token;
    if (!(await authorize(config.apiOrigin, proof, token))) {
      setCookies(clearCookies());
      return "signed-out";
    }
    const verified = await supabase.auth.getUser(token);
    if (verified.error || !verified.data.user)
      throw new Error("Administrator identity is unavailable.");
    const binding = parseVerifiedSession(token, verified.data.user.id);
    if (!binding) throw new Error("Administrator session binding is unavailable.");
    const renewed = createAdminProofService().issue(binding);
    setCookies([
      ...pending,
      serializeCookieHeader(
        getAdminCookieOptions(false).name,
        renewed,
        getAdminCookieOptions(false),
      ),
    ]);
    return "signed-in";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_session_failure",
        errorType: error instanceof Error ? error.name : "UnknownError",
      }),
    );
    setCookies(clearCookies());
    return "unavailable";
  }
}

export async function localAdminReadTransport() {
  const config = configuration();
  if (!config) throw new Error("Local administrator reads are unavailable.");
  const proof = readAdminSessionCredential(getRequest().headers.get("cookie") ?? "", false);
  if (!proof) return null;
  const pending: string[] = [];
  try {
    const supabase = client(config, pending);
    const session = await supabase.auth.getSession();
    if (session.error && !isRejectedReferralSession(session.error))
      throw new Error("Administrator provider session is unavailable.");
    if (session.error || !session.data.session) {
      setCookies(clearCookies());
      return null;
    }
    const token = session.data.session.access_token;
    if (!(await authorize(config.apiOrigin, proof, token))) {
      setCookies(clearCookies());
      return null;
    }
    const verified = await supabase.auth.getUser(token);
    if (verified.error || !verified.data.user)
      throw new Error("Administrator identity is unavailable.");
    const binding = parseVerifiedSession(token, verified.data.user.id);
    if (!binding) throw new Error("Administrator session binding is unavailable.");
    const renewed = createAdminProofService().issue(binding);
    setCookies([
      ...pending,
      serializeCookieHeader(
        getAdminCookieOptions(false).name,
        renewed,
        getAdminCookieOptions(false),
      ),
    ]);
    return {
      credential: renewed,
      transport: (path: string, init: RequestInit) => {
        if (path !== "/admin/session" && !path.startsWith("/admin/v1/"))
          throw new Error("Invalid administrator read path.");
        const headers = new Headers(init.headers);
        headers.set("x-admin-user-token", token);
        return fetch(`${config.apiOrigin}${path}`, { ...init, headers });
      },
    };
  } catch (error) {
    setCookies(clearCookies());
    throw error;
  }
}

export async function adminLogout(): Promise<AdminAuthState> {
  privateResponse();
  const config = configuration();
  if (!config) return "disabled";
  const pending: string[] = [];
  try {
    const supabase = client(config, pending);
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw new Error("Administrator sign-out is unconfirmed.");
    return "signed-out";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_logout_failure",
        errorType: error instanceof Error ? error.name : "UnknownError",
      }),
    );
    return "unavailable";
  } finally {
    setCookies(clearCookies());
  }
}
