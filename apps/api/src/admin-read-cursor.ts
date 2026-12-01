import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  AdminReadPosition,
  AdminReadQuery,
  AdminReadServices,
} from "./admin-read.js";

const lifetimeSeconds = 15 * 60;
const domain = "franklyedu-admin-read-cursor-v1";

export interface AdminReadCursorService {
  issue(
    resource: keyof AdminReadServices,
    query: AdminReadQuery,
    position: AdminReadPosition,
    actorId: string,
  ): string;
  verify(
    cursor: string,
    resource: keyof AdminReadServices,
    query: AdminReadQuery,
    actorId: string,
  ): boolean;
}

export function createAdminReadCursorService(
  env: NodeJS.ProcessEnv = process.env,
  clock: () => number = Date.now,
): AdminReadCursorService {
  const secret = env["ADMIN_SESSION_PROOF_SECRET"];
  if (!secret || !/^[0-9a-f]{64}$/i.test(secret))
    throw new Error("Administrator cursor signing is unavailable.");
  const key = Buffer.from(secret, "hex");
  function nowSeconds() {
    const now = clock();
    if (!Number.isSafeInteger(now) || now < 0)
      throw new Error("Administrator cursor clock is unavailable.");
    return Math.floor(now / 1000);
  }
  function payload(
    resource: keyof AdminReadServices,
    query: AdminReadQuery,
    position: AdminReadPosition,
    startedAt: number,
  ) {
    return {
      version: 1,
      resource,
      filter: query.filter,
      limit: query.limit,
      startedAt,
      timestamp: position.timestamp,
      id: position.id,
    };
  }
  function signature(value: object, actorId: string): Buffer {
    return createHmac("sha256", key)
      .update(`${domain}\0${actorId.toLowerCase()}\0`)
      .update(JSON.stringify(value))
      .digest();
  }
  function current(startedAt: number): boolean {
    const now = nowSeconds();
    return startedAt <= now && now - startedAt < lifetimeSeconds;
  }
  return {
    issue(resource, query, position, actorId) {
      const startedAt = query.startedAt ?? nowSeconds();
      if (!current(startedAt)) throw new Error("Administrator cursor expired.");
      const body = payload(resource, query, position, startedAt);
      return Buffer.from(
        JSON.stringify({
          ...body,
          signature: signature(body, actorId).toString("base64url"),
        }),
      ).toString("base64url");
    },
    verify(cursor, resource, query, actorId) {
      if (!query.after || query.startedAt === null || !current(query.startedAt))
        return false;
      let raw: unknown;
      try {
        raw = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
      } catch (error) {
        if (error instanceof SyntaxError) return false;
        throw error;
      }
      if (
        !raw ||
        typeof raw !== "object" ||
        !("signature" in raw) ||
        typeof raw.signature !== "string"
      )
        return false;
      const actual = Buffer.from(raw.signature, "base64url");
      if (
        actual.length !== 32 ||
        actual.toString("base64url") !== raw.signature
      )
        return false;
      const expected = signature(
        payload(resource, query, query.after, query.startedAt),
        actorId,
      );
      return timingSafeEqual(actual, expected);
    },
  };
}
