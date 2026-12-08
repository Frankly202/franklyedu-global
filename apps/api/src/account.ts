import { createClient } from "@supabase/supabase-js";
import { createUserScopedClient } from "./supabase-user-client.js";

export type PlatformAccountLocale = "en" | "tr" | "fr" | "sw";

export interface PlatformAccountPolicy {
  policyVersion: string;
  noticeText: string;
  consentText: string;
}

export interface PlatformAccountRegistrationConsent {
  locale: PlatformAccountLocale;
  policyVersion: string;
  consentAccepted: true;
  fullName: string | null;
}

export interface PlatformUserProfile {
  userId: string;
  fullName: string | null;
  phone: string | null;
  nationality: string | null;
  preferredLocale: PlatformAccountLocale;
  accountStatus: "active" | "suspended";
  createdAt: string;
  updatedAt: string;
}

export interface PlatformUserProfileInput {
  fullName: string | null;
  phone: string | null;
  nationality: string | null;
  preferredLocale: PlatformAccountLocale;
}

export class PlatformAccountPolicyChangedError extends Error {
  constructor() {
    super("Platform account registration policy changed.");
    this.name = "PlatformAccountPolicyChangedError";
  }
}

export class PlatformAccountSuspendedError extends Error {
  constructor() {
    super("Account is suspended or closed.");
    this.name = "PlatformAccountSuspendedError";
  }
}

const supportedLocales = new Set<string>(["en", "tr", "fr", "sw"]);

function isLocale(value: unknown): value is PlatformAccountLocale {
  return typeof value === "string" && supportedLocales.has(value);
}

function parseOptionalTrimmedString(
  value: unknown,
  minLength: number,
  maxLength: number,
): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length < minLength || trimmed.length > maxLength)
    return undefined;
  return trimmed;
}

export function parsePlatformAccountRegistrationConsent(
  body: unknown,
): PlatformAccountRegistrationConsent | null {
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return null;
  const record = body as Record<string, unknown>;
  const allowedKeys = new Set([
    "locale",
    "policyVersion",
    "consentAccepted",
    "fullName",
  ]);
  if (Object.keys(record).some((key) => !allowedKeys.has(key))) return null;

  const locale = record["locale"];
  const policyVersion = record["policyVersion"];
  const consentAccepted = record["consentAccepted"];
  const fullName = parseOptionalTrimmedString(record["fullName"], 1, 200);

  if (
    !isLocale(locale) ||
    typeof policyVersion !== "string" ||
    policyVersion.trim().length < 1 ||
    policyVersion.trim().length > 80 ||
    consentAccepted !== true ||
    fullName === undefined
  ) {
    return null;
  }

  return {
    locale,
    policyVersion: policyVersion.trim(),
    consentAccepted: true,
    fullName,
  };
}

export function parsePlatformUserProfileInput(
  body: unknown,
): PlatformUserProfileInput | null {
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return null;
  const record = body as Record<string, unknown>;
  const allowedKeys = new Set([
    "fullName",
    "phone",
    "nationality",
    "preferredLocale",
  ]);
  if (Object.keys(record).some((key) => !allowedKeys.has(key))) return null;

  const fullName = parseOptionalTrimmedString(record["fullName"], 1, 200);
  const phone = parseOptionalTrimmedString(record["phone"], 3, 40);
  const nationality = parseOptionalTrimmedString(record["nationality"], 2, 120);
  const preferredLocale =
    record["preferredLocale"] === undefined ? "en" : record["preferredLocale"];

  if (
    fullName === undefined ||
    phone === undefined ||
    nationality === undefined ||
    !isLocale(preferredLocale)
  ) {
    return null;
  }

  return {
    fullName,
    phone,
    nationality,
    preferredLocale,
  };
}

function mapProfileRow(row: Record<string, unknown>): PlatformUserProfile | null {
  if (
    typeof row["user_id"] !== "string" ||
    !isLocale(row["preferred_locale"]) ||
    (row["account_status"] !== "active" &&
      row["account_status"] !== "suspended") ||
    typeof row["created_at"] !== "string" ||
    typeof row["updated_at"] !== "string"
  ) {
    return null;
  }

  return {
    userId: row["user_id"],
    fullName: typeof row["full_name"] === "string" ? row["full_name"] : null,
    phone: typeof row["phone"] === "string" ? row["phone"] : null,
    nationality:
      typeof row["nationality"] === "string" ? row["nationality"] : null,
    preferredLocale: row["preferred_locale"],
    accountStatus: row["account_status"],
    createdAt: row["created_at"],
    updatedAt: row["updated_at"],
  };
}

export function createPlatformAccountPolicyReader(
  supabaseUrl: string,
  anonKey: string,
) {
  const client = createClient(supabaseUrl, anonKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  return async (
    locale: PlatformAccountLocale,
  ): Promise<PlatformAccountPolicy | null> => {
    const { data, error } = await client.rpc(
      "get_active_platform_account_policy",
      { p_locale: locale },
    );
    if (error) {
      throw new Error("Platform account policy is unavailable.");
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") return null;
    const record = row as Record<string, unknown>;
    if (
      typeof record["policy_version"] !== "string" ||
      typeof record["notice_text"] !== "string" ||
      typeof record["consent_text"] !== "string"
    ) {
      return null;
    }
    return {
      policyVersion: record["policy_version"],
      noticeText: record["notice_text"],
      consentText: record["consent_text"],
    };
  };
}

export function createPlatformAccountRegistrar(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (
    accessToken: string,
    consent: PlatformAccountRegistrationConsent,
  ): Promise<void> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { error } = await client.rpc("register_platform_account", {
      p_locale: consent.locale,
      p_policy_version: consent.policyVersion,
      p_consent_accepted: consent.consentAccepted,
      p_full_name: consent.fullName,
    });
    if (error) {
      if (error.code === "P1202") throw new PlatformAccountPolicyChangedError();
      if (error.code === "42501") throw new PlatformAccountSuspendedError();
      throw new Error("Platform account registration is unavailable.");
    }
  };
}

export function createPlatformUserProfileReader(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (accessToken: string): Promise<PlatformUserProfile | null> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client
      .from("user_profiles")
      .select(
        "user_id, full_name, phone, nationality, preferred_locale, account_status, created_at, updated_at",
      )
      .maybeSingle();
    if (error) {
      throw new Error("Platform user profile is unavailable.");
    }
    if (!data || typeof data !== "object") return null;
    return mapProfileRow(data as Record<string, unknown>);
  };
}

export function createPlatformUserProfileUpdater(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (
    accessToken: string,
    input: PlatformUserProfileInput,
  ): Promise<PlatformUserProfile> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client.rpc("upsert_my_user_profile", {
      p_full_name: input.fullName,
      p_phone: input.phone,
      p_nationality: input.nationality,
      p_preferred_locale: input.preferredLocale,
    });
    if (error) {
      if (error.code === "42501") throw new PlatformAccountSuspendedError();
      throw new Error("Platform user profile update is unavailable.");
    }
    const row = Array.isArray(data) ? data[0] : data;
    const mapped =
      row && typeof row === "object"
        ? mapProfileRow(row as Record<string, unknown>)
        : null;
    if (!mapped) {
      throw new Error("Platform user profile update returned invalid data.");
    }
    return mapped;
  };
}
