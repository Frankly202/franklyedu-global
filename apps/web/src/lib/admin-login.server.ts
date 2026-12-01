import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { getRequest, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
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
const adminApiTimeoutMs = 25_000;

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

function httpsOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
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

export function isLocalAdminDev(): boolean {
  return Boolean(import.meta.env.DEV) && process.env["NODE_ENV"] !== "production";
}

export function isStagingAdminEnabled(): boolean {
  return (
    process.env["VERCEL_ENV"] !== "production" &&
    process.env["ADMIN_STAGING_ENABLED"] === "true" &&
    process.env["ADMIN_PRODUCTION_ENABLED"] !== "true"
  );
}

export function isStagingPreviewMockEnabled(): boolean {
  return (
    isStagingAdminEnabled() &&
    process.env["ADMIN_STAGING_PREVIEW_MOCK"] === "true" &&
    process.env["ADMIN_STAGING_READ_ENABLED"] !== "true"
  );
}

export function isProductionAdminEnabled(): boolean {
  return (
    !isLocalAdminDev() &&
    process.env["ADMIN_PRODUCTION_ENABLED"] === "true" &&
    process.env["ADMIN_STAGING_ENABLED"] !== "true" &&
    (process.env["VERCEL_ENV"] === undefined || process.env["VERCEL_ENV"] === "production")
  );
}

export function isAdminFeatureEnabled(
  localFlag: string,
  stagingFlag: string,
  productionFlag?: string,
): boolean {
  if (isLocalAdminDev()) {
    return process.env["ADMIN_READ_LOCAL_ENABLED"] === "true" && process.env[localFlag] === "true";
  }
  if (isStagingAdminEnabled()) {
    return (
      process.env["ADMIN_STAGING_READ_ENABLED"] === "true" && process.env[stagingFlag] === "true"
    );
  }
  if (isProductionAdminEnabled()) {
    return (
      process.env["ADMIN_PRODUCTION_READ_ENABLED"] === "true" &&
      Boolean(productionFlag && process.env[productionFlag] === "true")
    );
  }
  return false;
}

function configuration() {
  const apiOriginRaw = process.env["VITE_API_ORIGIN"]?.trim() || import.meta.env["VITE_API_ORIGIN"];
  const anonKey = process.env["SUPABASE_ANON_KEY"]?.trim();
  if (isLocalAdminDev()) {
    const supabaseUrl = localOrigin(process.env["SUPABASE_URL"]);
    const apiOrigin = localOrigin(apiOriginRaw);
    const requestOrigin = localOrigin(new URL(getRequest().url).origin);
    if (!supabaseUrl || !apiOrigin || !requestOrigin || !anonKey) return null;
    return { supabaseUrl, apiOrigin, anonKey, isSecure: false, mode: "local" as const };
  }
  const productionEnabled = isProductionAdminEnabled();
  const stagingEnabled = !productionEnabled && isStagingAdminEnabled();
  if (stagingEnabled || productionEnabled) {
    const supabaseUrl = httpsOrigin(process.env["SUPABASE_URL"]);
    const apiOrigin = httpsOrigin(apiOriginRaw);
    const requestOrigin = httpsOrigin(new URL(getRequest().url).origin);
    const proofSecret = process.env["ADMIN_SESSION_PROOF_SECRET"]?.trim();
    if (
      !supabaseUrl ||
      !apiOrigin ||
      !requestOrigin ||
      !anonKey ||
      !proofSecret ||
      !/^[0-9a-f]{64}$/i.test(proofSecret)
    )
      return null;
    return {
      supabaseUrl,
      apiOrigin,
      anonKey,
      isSecure: true,
      mode: productionEnabled ? ("production" as const) : ("staging" as const),
    };
  }
  return null;
}

function privateResponse() {
  setResponseHeader("Cache-Control", "private, no-store");
  setResponseHeader("Pragma", "no-cache");
}

function adminCookies(isSecure: boolean) {
  const providerName = getAdminProviderCookieOptions(isSecure).name;
  const proofName = getAdminCookieOptions(isSecure).name;
  return parseCookieHeader(getRequest().headers.get("cookie") ?? "").filter(
    ({ name }) =>
      name === proofName || name === providerName || name.startsWith(`${providerName}.`),
  );
}

function clearCookies(isSecure: boolean): string[] {
  const provider = getAdminProviderCookieOptions(isSecure);
  const proof = getAdminCookieOptions(isSecure);
  const names = new Set([
    proof.name,
    provider.name,
    ...adminCookies(isSecure).map(({ name }) => name),
  ]);
  return [...names].map((name) =>
    serializeCookieHeader(name, "", { ...(name === proof.name ? proof : provider), maxAge: 0 }),
  );
}

function client(config: NonNullable<ReturnType<typeof configuration>>, pending: string[]) {
  const options = getAdminProviderCookieOptions(config.isSecure);
  const rawNames = (getRequest().headers.get("cookie") ?? "")
    .split(";")
    .map((part) => {
      const separator = part.indexOf("=");
      return separator > 0 ? part.slice(0, separator).trim() : "";
    })
    .filter((name) => name === options.name || name.startsWith(`${options.name}.`));
  if (new Set(rawNames).size !== rawNames.length)
    throw new Error("Ambiguous administrator cookies.");
  const cookies = adminCookies(config.isSecure).filter(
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
              secure: config.isSecure,
              sameSite: "lax",
              path: "/",
            }),
          );
        }
      },
    },
  });
}

async function authorize(
  apiOrigin: string,
  proof: string,
  token: string,
): Promise<"authorized" | "unauthenticated" | "forbidden"> {
  const response = await fetch(`${apiOrigin}/admin/session`, {
    headers: { authorization: `Bearer ${proof}`, "x-admin-user-token": token },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(adminApiTimeoutMs),
  });
  if (response.status === 401) return "unauthenticated";
  if (response.status === 403) return "forbidden";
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
  return "authorized";
}

function setCookies(cookies: string[]) {
  if (cookies.length) setResponseHeader("Set-Cookie", cookies);
}

export async function adminLogin(credentials: ReferralLoginCredentials): Promise<AdminAuthState> {
  privateResponse();
  const config = configuration();
  if (!config) {
    setResponseStatus(403);
    return "disabled";
  }
  if (!allowLogin()) {
    setResponseStatus(429);
    console.warn(
      JSON.stringify({
        event: "admin_login_rejected",
        reason: "rate_limited",
        status: 429,
      }),
    );
    return "unavailable";
  }
  const pending: string[] = [];
  let supabase: ReturnType<typeof client> | undefined;
  let createdSession = false;
  let stage = "password";
  try {
    supabase = client(config, pending);
    const { data, error } = await supabase.auth.signInWithPassword(credentials);
    if (error) {
      if (error.status === 400 || error.status === 401 || error.status === 403) {
        console.warn(
          JSON.stringify({
            event: "admin_login_rejected",
            reason: "invalid_credentials",
            status: 401,
          }),
        );
        setResponseStatus(401);
        setCookies(clearCookies(config.isSecure));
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
    const authStatus = await authorize(config.apiOrigin, proof, data.session.access_token);
    if (authStatus !== "authorized") {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw new Error("Administrator session cleanup is unavailable.");
      createdSession = false;
      console.warn(
        JSON.stringify({
          event: "admin_login_rejected",
          reason: "unauthorized_role",
          status: 403,
        }),
      );
      setResponseStatus(403);
      setCookies(clearCookies(config.isSecure));
      return "signed-out";
    }
    const proofCookie = getAdminCookieOptions(config.isSecure);
    setCookies([
      ...clearCookies(config.isSecure),
      ...pending,
      serializeCookieHeader(proofCookie.name, proof, proofCookie),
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
    setResponseStatus(503);
    setCookies(clearCookies(config.isSecure));
    return "unavailable";
  }
}

export async function adminSession(): Promise<AdminAuthState> {
  privateResponse();
  const config = configuration();
  if (!config) return "disabled";
  const proof = readAdminSessionCredential(
    getRequest().headers.get("cookie") ?? "",
    config.isSecure,
  );
  if (!proof) return "signed-out";
  const pending: string[] = [];
  try {
    const supabase = client(config, pending);
    const session = await supabase.auth.getSession();
    if (session.error && !isRejectedReferralSession(session.error))
      throw new Error("Administrator provider session is unavailable.");
    if (session.error || !session.data.session) {
      setCookies(clearCookies(config.isSecure));
      return "signed-out";
    }
    const token = session.data.session.access_token;
    if ((await authorize(config.apiOrigin, proof, token)) !== "authorized") {
      setCookies(clearCookies(config.isSecure));
      return "signed-out";
    }
    const verified = await supabase.auth.getUser(token);
    if (verified.error || !verified.data.user)
      throw new Error("Administrator identity is unavailable.");
    const binding = parseVerifiedSession(token, verified.data.user.id);
    if (!binding) throw new Error("Administrator session binding is unavailable.");
    const renewed = createAdminProofService().issue(binding);
    const proofCookie = getAdminCookieOptions(config.isSecure);
    setCookies([...pending, serializeCookieHeader(proofCookie.name, renewed, proofCookie)]);
    return "signed-in";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_session_failure",
        errorType: error instanceof Error ? error.name : "UnknownError",
      }),
    );
    setCookies(clearCookies(config.isSecure));
    return "unavailable";
  }
}

type LocalAdminConnection = {
  credential: string;
  transport: (path: string, init: RequestInit) => Promise<Response>;
};

const requestTransportCache = new WeakMap<Request, Promise<LocalAdminConnection | null>>();

export function localAdminReadTransport(): Promise<LocalAdminConnection | null> {
  const request = getRequest();
  const cached = requestTransportCache.get(request);
  if (cached) return cached;
  const promise = resolveLocalAdminReadTransport();
  requestTransportCache.set(request, promise);
  return promise;
}

async function resolveLocalAdminReadTransport(): Promise<LocalAdminConnection | null> {
  const config = configuration();
  if (!config) throw new Error("Administrator reads are unavailable.");
  const proof = readAdminSessionCredential(
    getRequest().headers.get("cookie") ?? "",
    config.isSecure,
  );
  if (!proof) return null;
  const pending: string[] = [];
  try {
    const supabase = client(config, pending);
    const session = await supabase.auth.getSession();
    if (session.error && !isRejectedReferralSession(session.error))
      throw new Error("Administrator provider session is unavailable.");
    if (session.error || !session.data.session) {
      setCookies(clearCookies(config.isSecure));
      return null;
    }
    const token = session.data.session.access_token;
    if ((await authorize(config.apiOrigin, proof, token)) !== "authorized") {
      setCookies(clearCookies(config.isSecure));
      return null;
    }
    const verified = await supabase.auth.getUser(token);
    if (verified.error || !verified.data.user)
      throw new Error("Administrator identity is unavailable.");
    const binding = parseVerifiedSession(token, verified.data.user.id);
    if (!binding) throw new Error("Administrator session binding is unavailable.");
    const renewed = createAdminProofService().issue(binding);
    const proofCookie = getAdminCookieOptions(config.isSecure);
    setCookies([...pending, serializeCookieHeader(proofCookie.name, renewed, proofCookie)]);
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
    setCookies(clearCookies(config.isSecure));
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
    setCookies(clearCookies(config.isSecure));
  }
}
