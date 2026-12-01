import { createHmac, timingSafeEqual } from "node:crypto";

export interface AdminProofBinding {
  userId: string;
  sessionId: string;
}

const proofPrefix = "franklyedu-admin-proof-v1";
const proofLifetimeSeconds = 5 * 60;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const base64urlPattern = /^[A-Za-z0-9_-]+$/;

function isBinding(value: unknown): value is AdminProofBinding {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const binding = value as Record<string, unknown>;
  const keys = Object.keys(binding).sort();
  return (
    keys.length === 2 &&
    keys[0] === "sessionId" &&
    keys[1] === "userId" &&
    typeof binding["userId"] === "string" &&
    uuidPattern.test(binding["userId"]) &&
    typeof binding["sessionId"] === "string" &&
    uuidPattern.test(binding["sessionId"])
  );
}

function decodeBase64url(value: string): Buffer | null {
  if (!base64urlPattern.test(value)) return null;
  const decoded = Buffer.from(value, "base64url");
  return decoded.toString("base64url") === value ? decoded : null;
}

/**
 * Bindings must come from a separately verified Supabase user and session.
 * A valid proof does not itself verify the provider session or grant a role.
 */
export function createAdminProofService(
  env: NodeJS.ProcessEnv = process.env,
  clock: () => number = Date.now,
) {
  const secret = env["ADMIN_SESSION_PROOF_SECRET"];
  if (!secret || !/^[0-9a-f]{64}$/i.test(secret)) {
    throw new Error(
      "ADMIN_SESSION_PROOF_SECRET must be configured as a 32-byte hexadecimal key.",
    );
  }
  const key = Buffer.from(secret, "hex");

  function nowSeconds(): number {
    const now = clock();
    if (!Number.isSafeInteger(now) || now < 0)
      throw new Error("Admin proof clock is unavailable.");
    return Math.floor(now / 1000);
  }

  function sign(value: string): Buffer {
    return createHmac("sha256", key).update(value, "utf8").digest();
  }

  function issue(binding: AdminProofBinding): string {
    if (!isBinding(binding)) throw new Error("Invalid admin proof binding.");
    const issuedAt = nowSeconds();
    const payload = Buffer.from(
      JSON.stringify({
        userId: binding.userId.toLowerCase(),
        sessionId: binding.sessionId.toLowerCase(),
        iat: issuedAt,
        exp: issuedAt + proofLifetimeSeconds,
      }),
      "utf8",
    ).toString("base64url");
    const signed = `${proofPrefix}.${payload}`;
    return `${signed}.${sign(signed).toString("base64url")}`;
  }

  function verify(proof: unknown, expected: AdminProofBinding): boolean {
    if (
      typeof proof !== "string" ||
      proof.length > 1024 ||
      !isBinding(expected)
    )
      return false;
    const parts = proof.split(".");
    if (
      parts.length !== 3 ||
      parts[0] !== proofPrefix ||
      !parts[1] ||
      !parts[2]
    )
      return false;
    const payload = decodeBase64url(parts[1]);
    const signature = decodeBase64url(parts[2]);
    if (!payload || !signature || signature.length !== 32) return false;
    const expectedSignature = sign(`${proofPrefix}.${parts[1]}`);
    if (!timingSafeEqual(signature, expectedSignature)) return false;

    let claims: unknown;
    try {
      claims = JSON.parse(payload.toString("utf8"));
    } catch (error) {
      if (error instanceof SyntaxError) return false;
      throw error;
    }
    if (typeof claims !== "object" || claims === null || Array.isArray(claims))
      return false;
    const parsed = claims as Record<string, unknown>;
    const keys = Object.keys(parsed).sort();
    if (
      keys.length !== 4 ||
      keys[0] !== "exp" ||
      keys[1] !== "iat" ||
      keys[2] !== "sessionId" ||
      keys[3] !== "userId" ||
      typeof parsed["userId"] !== "string" ||
      typeof parsed["sessionId"] !== "string" ||
      parsed["userId"] !== expected.userId.toLowerCase() ||
      parsed["sessionId"] !== expected.sessionId.toLowerCase() ||
      typeof parsed["iat"] !== "number" ||
      !Number.isSafeInteger(parsed["iat"]) ||
      parsed["iat"] < 0 ||
      typeof parsed["exp"] !== "number" ||
      !Number.isSafeInteger(parsed["exp"]) ||
      parsed["exp"] !== parsed["iat"] + proofLifetimeSeconds
    )
      return false;

    const now = nowSeconds();
    return parsed["iat"] <= now && now < parsed["exp"];
  }

  return { issue, verify };
}
