export interface ApiConfig {
  nodeEnv: string;
  port: number;
  supabaseUrl: URL;
  supabaseServiceRoleKey: string;
  supabaseAnonKey: string;
  allowedOrigins: Set<string>;
}

function requiredValue(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  if (!value) throw new Error(`Missing required configuration: ${key}`);
  return value;
}

function parseOriginList(value: string): Set<string> {
  const origins = value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0 || origins.includes("*")) {
    throw new Error(
      "WEB_ORIGINS must contain explicit origins and cannot include a wildcard.",
    );
  }

  return new Set(
    origins.map((origin) => {
      let parsed: URL;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error("WEB_ORIGINS contains an invalid origin.");
      }

      const localHttp =
        parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
      if (
        (!localHttp && parsed.protocol !== "https:") ||
        parsed.origin !== origin
      ) {
        throw new Error(
          "WEB_ORIGINS entries must be HTTPS origins (except local development).",
        );
      }
      return parsed.origin;
    }),
  );
}

function parseSupabaseUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("SUPABASE_URL must be a valid URL.");
  }

  const localHttp =
    url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if (
    (!localHttp && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    throw new Error(
      "SUPABASE_URL must use HTTPS and must not contain embedded credentials.",
    );
  }
  return url;
}

function validateAnonKey(anonKey: string, serviceRoleKey: string): void {
  if (anonKey === serviceRoleKey || anonKey.startsWith("sb_secret_"))
    throw new Error("SUPABASE_ANON_KEY must be a public Supabase key.");

  const parts = anonKey.split(".");
  if (parts.length !== 3) return;
  let claims: unknown;
  try {
    claims = JSON.parse(
      Buffer.from(parts[1] ?? "", "base64url").toString("utf8"),
    );
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new Error("SUPABASE_ANON_KEY is not a valid public key.");
    throw error;
  }
  if (
    typeof claims !== "object" ||
    claims === null ||
    !("role" in claims) ||
    claims.role !== "anon"
  ) {
    throw new Error("SUPABASE_ANON_KEY must be a public Supabase key.");
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const port = Number(env["PORT"] ?? "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer from 1 to 65535.");
  }

  const supabaseServiceRoleKey = requiredValue(
    env,
    "SUPABASE_SERVICE_ROLE_KEY",
  );
  const supabaseAnonKey = requiredValue(env, "SUPABASE_ANON_KEY");
  validateAnonKey(supabaseAnonKey, supabaseServiceRoleKey);

  return {
    nodeEnv: env["NODE_ENV"] ?? "development",
    port,
    supabaseUrl: parseSupabaseUrl(requiredValue(env, "SUPABASE_URL")),
    supabaseServiceRoleKey,
    supabaseAnonKey,
    allowedOrigins: parseOriginList(requiredValue(env, "WEB_ORIGINS")),
  };
}
