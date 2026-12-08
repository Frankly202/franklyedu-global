import assert from "node:assert/strict";
import { createServer } from "node:http";
import { describe, it } from "node:test";
import { createApiApp } from "../dist/src/app.js";
import {
  PlatformSessionAccountSuspendedError,
  PlatformSessionUnauthorizedError,
  parseSessionId,
} from "../dist/src/sessions.js";

async function withServer(app, fn) {
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("Account self-service sessions endpoints (/account/sessions/*)", () => {
  const sessionA = "e1111111-1111-4111-8111-111111111111";
  const sessionB = "e2222222-2222-4222-8222-222222222222";

  function makeApp(overrides = {}) {
    return createApiApp({
      allowedOrigins: new Set(["http://localhost:3000"]),
      checkDatabase: async () => true,
      verifyAccessToken: async (token) =>
        token === "valid-token" ? "user-123" : null,
      listPlatformAuthSessions: async () => [
        {
          sessionId: sessionA,
          createdAt: "2026-12-07T10:00:00Z",
          updatedAt: "2026-12-07T11:00:00Z",
          notAfter: "2026-12-14T10:00:00Z",
          userAgent: "Mozilla/5.0 Chrome Laptop",
          isCurrent: true,
        },
        {
          sessionId: sessionB,
          createdAt: "2026-12-06T08:00:00Z",
          updatedAt: "2026-12-06T09:00:00Z",
          notAfter: "2026-12-13T08:00:00Z",
          userAgent: "Mozilla/5.0 Safari Phone",
          isCurrent: false,
        },
      ],
      revokePlatformAuthSession: async (_token, id) => id === sessionB,
      revokeOtherPlatformAuthSessions: async () => 1,
      ...overrides,
    });
  }

  it("validates UUID session identifiers strictly", () => {
    assert.equal(parseSessionId(sessionA.toUpperCase()), sessionA);
    assert.equal(parseSessionId("not-a-uuid"), null);
    assert.equal(parseSessionId(""), null);
  });

  it("requires authentication on all session endpoints", async () => {
    await withServer(makeApp(), async (baseUrl) => {
      assert.equal((await fetch(`${baseUrl}/account/sessions`)).status, 401);
      assert.equal(
        (
          await fetch(`${baseUrl}/account/sessions/${sessionB}`, {
            method: "DELETE",
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/account/sessions/revoke-others`, {
            method: "POST",
          })
        ).status,
        401,
      );
    });
  });

  it("lists sessions, revokes one session, and revokes other sessions with no-store headers", async () => {
    await withServer(makeApp(), async (baseUrl) => {
      const listRes = await fetch(`${baseUrl}/account/sessions`, {
        headers: { Authorization: "Bearer valid-token" },
      });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.headers.get("cache-control"), "no-store");
      const listBody = await listRes.json();
      assert.equal(listBody.sessions.length, 2);
      assert.equal(listBody.sessions[0].isCurrent, true);

      const badRes = await fetch(`${baseUrl}/account/sessions/not-a-uuid`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      });
      assert.equal(badRes.status, 400);

      const missingRes = await fetch(
        `${baseUrl}/account/sessions/e9999999-9999-4999-8999-999999999999`,
        {
          method: "DELETE",
          headers: { Authorization: "Bearer valid-token" },
        },
      );
      assert.equal(missingRes.status, 404);

      const revokeOneRes = await fetch(
        `${baseUrl}/account/sessions/${sessionB}`,
        {
          method: "DELETE",
          headers: { Authorization: "Bearer valid-token" },
        },
      );
      assert.equal(revokeOneRes.status, 200);
      assert.deepEqual(await revokeOneRes.json(), { revoked: true });

      const revokeOthersRes = await fetch(
        `${baseUrl}/account/sessions/revoke-others`,
        {
          method: "POST",
          headers: { Authorization: "Bearer valid-token" },
        },
      );
      assert.equal(revokeOthersRes.status, 200);
      assert.deepEqual(await revokeOthersRes.json(), { revokedCount: 1 });
    });
  });

  it("maps revoked-session and suspended-account errors to 401 and 403", async () => {
    await withServer(
      makeApp({
        listPlatformAuthSessions: async () => {
          throw new PlatformSessionUnauthorizedError();
        },
      }),
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/account/sessions`, {
          headers: { Authorization: "Bearer valid-token" },
        });
        assert.equal(res.status, 401);
      },
    );

    await withServer(
      makeApp({
        revokeOtherPlatformAuthSessions: async () => {
          throw new PlatformSessionAccountSuspendedError();
        },
      }),
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/account/sessions/revoke-others`, {
          method: "POST",
          headers: { Authorization: "Bearer valid-token" },
        });
        assert.equal(res.status, 403);
        assert.deepEqual(await res.json(), { error: "account_suspended" });
      },
    );
  });
});
