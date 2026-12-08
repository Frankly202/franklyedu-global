import { createUserScopedClient } from "./supabase-user-client.js";

export interface PlatformAuthSession {
  sessionId: string;
  createdAt: string;
  updatedAt: string | null;
  notAfter: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

export class PlatformSessionAccountSuspendedError extends Error {
  constructor() {
    super("Account is suspended or closed.");
    this.name = "PlatformSessionAccountSuspendedError";
  }
}

export class PlatformSessionUnauthorizedError extends Error {
  constructor() {
    super("An active authenticated session is required.");
    this.name = "PlatformSessionUnauthorizedError";
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseSessionId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return uuidPattern.test(trimmed) ? trimmed : null;
}

function mapSessionRow(
  row: Record<string, unknown>,
): PlatformAuthSession | null {
  if (
    typeof row["session_id"] !== "string" ||
    typeof row["created_at"] !== "string" ||
    typeof row["is_current"] !== "boolean"
  ) {
    return null;
  }

  return {
    sessionId: row["session_id"],
    createdAt: row["created_at"],
    updatedAt:
      typeof row["updated_at"] === "string" ? row["updated_at"] : null,
    notAfter: typeof row["not_after"] === "string" ? row["not_after"] : null,
    userAgent:
      typeof row["user_agent"] === "string" ? row["user_agent"] : null,
    isCurrent: row["is_current"],
  };
}

function mapRpcError(error: { code?: string; message?: string }): Error {
  if (error.code === "42501") {
    if (error.message?.toLowerCase().includes("suspended")) {
      return new PlatformSessionAccountSuspendedError();
    }
    return new PlatformSessionUnauthorizedError();
  }
  return new Error("Session management service is unavailable.");
}

export function createPlatformAuthSessionsReader(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (accessToken: string): Promise<PlatformAuthSession[]> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client.rpc("list_my_auth_sessions");
    if (error) throw mapRpcError(error);
    const rows = Array.isArray(data) ? data : [];
    return rows
      .map((item) => mapSessionRow(item as Record<string, unknown>))
      .filter((item): item is PlatformAuthSession => item !== null);
  };
}

export function createPlatformAuthSessionRevoker(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (accessToken: string, sessionId: string): Promise<boolean> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client.rpc("revoke_my_auth_session", {
      p_session_id: sessionId,
    });
    if (error) throw mapRpcError(error);
    return data === true;
  };
}

export function createPlatformOtherAuthSessionsRevoker(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (accessToken: string): Promise<number> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client.rpc("revoke_my_other_auth_sessions");
    if (error) throw mapRpcError(error);
    return typeof data === "number" && Number.isInteger(data) ? data : 0;
  };
}
