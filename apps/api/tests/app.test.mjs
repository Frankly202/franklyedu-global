import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";

import { createApiApp } from "../dist/src/app.js";
import {
  ParticipantRegistrationRequiredError,
  ParticipantRegistrationPolicyChangedError,
} from "../dist/src/participant.js";

const origin = "https://franklyedu.com";
const verifiedUserId = "1d1ebd10-3f1e-4ab1-929f-44432f6600e1";

async function withServer(options, run) {
  const server = createServer(
    createApiApp({
      allowedOrigins: new Set([origin]),
      checkDatabase: async () => true,
      verifyAccessToken: async (token) =>
        token === "verified-token" ? verifiedUserId : null,
      ...options,
    }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("live health is public and emits no credential or data headers", async () => {
  await withServer({}, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/health/live`, {
      headers: { origin },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok" });
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    assert.equal(
      response.headers.get("access-control-allow-credentials"),
      "true",
    );
    assert.ok(response.headers.get("x-request-id"));
    assert.equal(response.headers.get("x-powered-by"), null);
  });
});

test("readiness reports database failure without leaking its cause", async () => {
  await withServer(
    {
      checkDatabase: async () => {
        throw new Error("sensitive database detail");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/health/ready`);
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { status: "unavailable" });
    },
  );
});

test("CORS rejects unapproved origins and handles approved preflight", async () => {
  await withServer({}, async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/health/live`, {
      headers: { origin: "https://unapproved.example" },
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("access-control-allow-origin"), null);

    const preflight = await fetch(`${baseUrl}/health/ready`, {
      method: "OPTIONS",
      headers: {
        origin,
        "access-control-request-method": "POST",
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
    assert.equal(
      preflight.headers.get("access-control-allow-credentials"),
      "true",
    );
  });
});

test("request logs omit URLs, origins, and request data", async () => {
  const entries = [];
  await withServer({ log: (entry) => entries.push(entry) }, async (baseUrl) => {
    await fetch(`${baseUrl}/health/live?student=private`, {
      headers: {
        origin,
        authorization: "Bearer do-not-log",
        "content-type": "application/json",
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(entries.length, 1);
    const serialized = JSON.stringify(entries[0]);
    assert.equal(serialized.includes("private"), false);
    assert.equal(serialized.includes(origin), false);
    assert.equal(serialized.includes("do-not-log"), false);
  });
});

test("unknown routes return a generic not-found response", async () => {
  await withServer({}, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/unknown`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Not found." });
  });
});

test("malformed and oversized JSON receive safe client errors", async () => {
  await withServer({}, async (baseUrl) => {
    const malformed = await fetch(`${baseUrl}/unknown`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    assert.equal(malformed.status, 400);
    assert.deepEqual(await malformed.json(), { error: "Invalid request." });

    const oversized = await fetch(`${baseUrl}/unknown`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: "x".repeat(17_000) }),
    });
    assert.equal(oversized.status, 413);
    assert.deepEqual(await oversized.json(), {
      error: "Request body is too large.",
    });
  });
});

test("session endpoint requires a verified bearer token and ignores client actor headers", async () => {
  await withServer({}, async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/auth/session`);
    assert.equal(missing.status, 401);
    assert.deepEqual(await missing.json(), {
      error: "Authentication required.",
    });

    const invalid = await fetch(`${baseUrl}/auth/session`, {
      headers: { authorization: "Bearer invalid-token" },
    });
    assert.equal(invalid.status, 401);

    const verified = await fetch(`${baseUrl}/auth/session`, {
      headers: {
        authorization: "Bearer verified-token",
        "x-user-id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      },
    });
    assert.equal(verified.status, 200);
    assert.deepEqual(await verified.json(), { userId: verifiedUserId });
    assert.equal(verified.headers.get("cache-control"), "no-store");
  });
});

test("admin session contract requires a dedicated session resolver and fails closed by default", async () => {
  await withServer({}, async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/admin/session`);
    assert.equal(missing.status, 401);
    assert.equal(missing.headers.get("cache-control"), "no-store");

    const unavailable = await fetch(`${baseUrl}/admin/session`, {
      headers: { authorization: "Bearer verified-token" },
    });
    assert.equal(unavailable.status, 503);
    assert.deepEqual(await unavailable.json(), {
      error: "Administrator authorization is unavailable.",
    });
  });
});

test("participant sessions cannot cross into admin APIs, while participant routes remain intact", async () => {
  const participantId = "2d1ebd10-3f1e-4ab1-929f-44432f6600e2";
  const dualCapabilityId = "3d1ebd10-3f1e-4ab1-929f-44432f6600e3";
  const verifyCalls = [];
  const bootstrapCalls = [];
  const resolveCalls = [];

  await withServer(
    {
      verifyAccessToken: async (token) => {
        verifyCalls.push(token);
        return (
          {
            "participant-access-token": participantId,
            "dual-participant-access-token": dualCapabilityId,
            "dual-admin-user-token": dualCapabilityId,
          }[token] ?? null
        );
      },
      resolveAdminSession: async (credential) => {
        resolveCalls.push(credential);
        if (credential !== "dedicated-admin-session") return null;
        return {
          actorId: dualCapabilityId,
          userAccessToken: "dual-admin-user-token",
          capabilities: ["referrals.list.read"],
        };
      },
      bootstrapParticipant: async (token, actorId) => {
        bootstrapCalls.push({ token, actorId });
      },
    },
    async (baseUrl) => {
      for (const token of [
        "participant-access-token",
        "dual-participant-access-token",
        "revoked-admin-session",
        "expired-admin-session",
      ]) {
        const denied = await fetch(`${baseUrl}/admin/session`, {
          headers: {
            authorization: `Bearer ${token}`,
            "x-user-id": dualCapabilityId,
            "x-admin-capabilities": "referrals.list.read",
          },
        });
        assert.equal(denied.status, 403);
        assert.deepEqual(await denied.json(), {
          error: "Administrator access is unavailable.",
        });
      }

      const dedicated = await fetch(`${baseUrl}/admin/session`, {
        headers: {
          authorization: "Bearer dedicated-admin-session",
          "x-user-id": participantId,
          "x-admin-capabilities": "administrators.access.manage",
        },
      });
      assert.equal(dedicated.status, 200);
      assert.equal(dedicated.headers.get("cache-control"), "no-store");
      assert.deepEqual(await dedicated.json(), {
        status: "authorized",
        capabilities: ["referrals.list.read"],
      });
      assert.equal(resolveCalls.length, 5);
      assert.deepEqual(verifyCalls, ["dual-admin-user-token"]);

      const participantRoute = await fetch(`${baseUrl}/participant/bootstrap`, {
        method: "POST",
        headers: { authorization: "Bearer participant-access-token" },
      });
      assert.equal(participantRoute.status, 200);
      assert.deepEqual(bootstrapCalls, [
        { token: "participant-access-token", actorId: participantId },
      ]);
    },
  );
});

test("admin session rejects mismatched actors and malformed capability contexts", async () => {
  const spoofedActorId = "4d1ebd10-3f1e-4ab1-929f-44432f6600e4";
  await withServer(
    {
      verifyAccessToken: async (token) =>
        token === "verified-admin-user-token" ? verifiedUserId : null,
      resolveAdminSession: async (credential) => {
        if (credential === "mismatched-actor") {
          return {
            actorId: spoofedActorId,
            userAccessToken: "verified-admin-user-token",
            capabilities: ["referrals.list.read"],
          };
        }
        return {
          actorId: verifiedUserId,
          userAccessToken: "verified-admin-user-token",
          capabilities: ["unlisted.permission"],
        };
      },
    },
    async (baseUrl) => {
      for (const credential of ["mismatched-actor", "unknown-capability"]) {
        const response = await fetch(`${baseUrl}/admin/session`, {
          headers: { authorization: `Bearer ${credential}` },
        });
        assert.equal(response.status, 403);
        assert.deepEqual(await response.json(), {
          error: "Administrator access is unavailable.",
        });
      }
    },
  );
});

test("admin authorization errors are generic and logs never contain session tokens", async () => {
  const entries = [];
  await withServer(
    {
      resolveAdminSession: async () => {
        throw new Error("sensitive resolver failure for admin-session-secret");
      },
      log: (entry) => entries.push(entry),
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/admin/session`, {
        headers: { authorization: "Bearer verified-token" },
      });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        error: "Administrator authorization is unavailable.",
      });
      await new Promise((resolve) => setTimeout(resolve, 10));
      const serialized = JSON.stringify(entries);
      assert.equal(serialized.includes("verified-token"), false);
      assert.equal(serialized.includes("sensitive resolver failure"), false);
      assert.ok(
        entries.some((entry) => entry.event === "admin_authorization_error"),
      );
    },
  );
});

test("admin authorization rechecks revocation, capabilities, and JWT validity on every request", async () => {
  let currentContext = {
    actorId: verifiedUserId,
    userAccessToken: "synthetic-user-jwt",
    capabilities: ["referrals.list.read"],
  };
  let jwtState = "valid";
  let resolverCalls = 0;
  await withServer(
    {
      resolveAdminSession: async () => {
        resolverCalls++;
        return currentContext;
      },
      verifyAccessToken: async () => {
        if (jwtState === "outage") throw new Error("private provider details");
        return jwtState === "valid" ? verifiedUserId : null;
      },
    },
    async (baseUrl) => {
      const request = () =>
        fetch(`${baseUrl}/admin/session`, {
          headers: { authorization: "Bearer synthetic-admin-session" },
        });
      assert.deepEqual(await (await request()).json(), {
        status: "authorized",
        capabilities: ["referrals.list.read"],
      });
      currentContext = {
        ...currentContext,
        capabilities: ["audit.history.read"],
      };
      assert.deepEqual(await (await request()).json(), {
        status: "authorized",
        capabilities: ["audit.history.read"],
      });
      jwtState = "expired";
      assert.equal((await request()).status, 403);
      jwtState = "outage";
      const unavailable = await request();
      assert.equal(unavailable.status, 503);
      assert.equal(unavailable.headers.get("cache-control"), "no-store");
      assert.deepEqual(await unavailable.json(), {
        error: "Administrator authorization is unavailable.",
      });
      jwtState = "valid";
      currentContext = null;
      assert.equal((await request()).status, 403);
      assert.equal(resolverCalls, 5);
    },
  );
});

test("cookies and client role claims alone cannot authorize admin requests", async () => {
  let resolverCalls = 0;
  await withServer(
    {
      resolveAdminSession: async () => {
        resolverCalls++;
        assert.fail(
          "Requests without a valid bearer must not resolve a session.",
        );
      },
    },
    async (baseUrl) => {
      for (const authorization of [
        undefined,
        "Basic synthetic",
        "Bearer",
        "Bearer one,two",
        "Bearer one two",
        `Bearer ${"x".repeat(8193)}`,
      ]) {
        const headers = {
          cookie:
            "franklyedu-admin-auth=forged; franklyedu-referral-auth=synthetic",
          "x-user-id": verifiedUserId,
          "x-admin-capabilities": "administrators.access.manage",
          ...(authorization ? { authorization } : {}),
        };
        const denied = await fetch(`${baseUrl}/admin/session?role=admin`, {
          headers,
        });
        assert.equal(denied.status, 401);
        assert.equal(denied.headers.get("cache-control"), "no-store");
      }
      assert.equal(resolverCalls, 0);
    },
  );
});

test("throttled admin authorization remains no-store and does not resolve a session", async () => {
  let calls = 0;
  await withServer(
    {
      authSessionRateLimit: { limit: 1, windowMs: 60_000 },
      resolveAdminSession: async () => {
        calls++;
        return null;
      },
    },
    async (baseUrl) => {
      const request = () =>
        fetch(`${baseUrl}/admin/session`, {
          headers: { authorization: "Bearer synthetic-admin-session" },
        });
      assert.equal((await request()).status, 403);
      const limited = await request();
      assert.equal(limited.status, 429);
      assert.equal(limited.headers.get("cache-control"), "no-store");
      assert.equal(calls, 1);
    },
  );
});

test("participant bootstrap requires a verified token and derives identity server-side", async () => {
  const calls = [];
  await withServer(
    {
      bootstrapParticipant: async (token, actorId) => {
        calls.push({ token, actorId });
      },
    },
    async (baseUrl) => {
      const missing = await fetch(`${baseUrl}/participant/bootstrap`, {
        method: "POST",
      });
      assert.equal(missing.status, 401);
      const denied = await fetch(`${baseUrl}/participant/bootstrap`, {
        method: "POST",
        headers: { authorization: "Bearer invalid" },
        body: JSON.stringify({ participantId: "attacker-controlled" }),
      });
      assert.equal(denied.status, 401);
      assert.equal(calls.length, 0);
      const response = await fetch(`${baseUrl}/participant/bootstrap`, {
        method: "POST",
        headers: {
          authorization: "Bearer verified-token",
          "content-type": "application/json",
          "x-participant-id": "attacker-controlled",
        },
        body: JSON.stringify({
          participantId: "attacker-controlled",
          role: "admin",
        }),
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(await response.json(), { status: "ready" });
      assert.deepEqual(calls, [
        { token: "verified-token", actorId: verifiedUserId },
      ]);
    },
  );
});

test("participant bootstrap failures return a generic server error", async () => {
  await withServer(
    {
      bootstrapParticipant: async () => {
        throw new Error("private database detail");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/participant/bootstrap`, {
        method: "POST",
        headers: { authorization: "Bearer verified-token" },
      });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        error: "Participant service is unavailable.",
      });
    },
  );
});

test("registration policy is public, localized, and unavailable without active copy", async () => {
  const requestedLocales = [];
  await withServer(
    {
      getParticipantRegistrationPolicy: async (locale) => {
        requestedLocales.push(locale);
        return locale === "fr"
          ? {
              policyVersion: "approved-v1",
              noticeText: "approved notice",
              consentText: "approved consent",
            }
          : null;
      },
    },
    async (baseUrl) => {
      const available = await fetch(
        `${baseUrl}/participant/registration-policy?locale=fr`,
      );
      assert.equal(available.status, 200);
      assert.equal(available.headers.get("cache-control"), "no-store");
      assert.deepEqual(await available.json(), {
        available: true,
        policyVersion: "approved-v1",
        noticeText: "approved notice",
        consentText: "approved consent",
      });
      const unavailable = await fetch(
        `${baseUrl}/participant/registration-policy?locale=sw`,
      );
      assert.equal(unavailable.status, 200);
      assert.deepEqual(await unavailable.json(), { available: false });
      assert.equal(
        (await fetch(`${baseUrl}/participant/registration-policy?locale=de`))
          .status,
        400,
      );
      assert.deepEqual(requestedLocales, ["fr", "sw"]);
    },
  );
});

test("registration consent requires a verified user and exact accepted policy input", async () => {
  const recorded = [];
  await withServer(
    {
      registerParticipantConsent: async (token, consent) => {
        recorded.push({ token, consent });
      },
    },
    async (baseUrl) => {
      const missing = await fetch(
        `${baseUrl}/participant/registration-consent`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            locale: "en",
            policyVersion: "approved-v1",
            consentAccepted: true,
          }),
        },
      );
      assert.equal(missing.status, 401);
      const invalid = await fetch(
        `${baseUrl}/participant/registration-consent`,
        {
          method: "POST",
          headers: {
            authorization: "Bearer verified-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            locale: "en",
            policyVersion: "approved-v1",
            consentAccepted: false,
          }),
        },
      );
      assert.equal(invalid.status, 400);
      assert.equal(recorded.length, 0);
      const accepted = await fetch(
        `${baseUrl}/participant/registration-consent`,
        {
          method: "POST",
          headers: {
            authorization: "Bearer verified-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            locale: "fr",
            policyVersion: "approved-v1",
            consentAccepted: true,
          }),
        },
      );
      assert.equal(accepted.status, 200);
      assert.equal(accepted.headers.get("cache-control"), "no-store");
      assert.deepEqual(await accepted.json(), { status: "ready" });
      assert.deepEqual(recorded, [
        {
          token: "verified-token",
          consent: {
            locale: "fr",
            policyVersion: "approved-v1",
            consentAccepted: true,
          },
        },
      ]);
    },
  );
});

test("registration consent asks the user to review a changed policy", async () => {
  await withServer(
    {
      registerParticipantConsent: async () => {
        throw new ParticipantRegistrationPolicyChangedError();
      },
    },
    async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/participant/registration-consent`,
        {
          method: "POST",
          headers: {
            authorization: "Bearer verified-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            locale: "en",
            policyVersion: "stale-v1",
            consentAccepted: true,
          }),
        },
      );
      assert.equal(response.status, 409);
      assert.deepEqual(await response.json(), { error: "policy_changed" });
    },
  );
});

test("participant bootstrap reports registration consent as a distinct protected state", async () => {
  await withServer(
    {
      bootstrapParticipant: async () => {
        throw new ParticipantRegistrationRequiredError();
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/participant/bootstrap`, {
        method: "POST",
        headers: { authorization: "Bearer verified-token" },
      });
      assert.equal(response.status, 409);
      assert.deepEqual(await response.json(), {
        error: "registration_required",
      });
    },
  );
});

test("session endpoint throttles repeated verification requests", async () => {
  await withServer(
    { authSessionRateLimit: { limit: 2, windowMs: 60_000 } },
    async (baseUrl) => {
      for (let request = 0; request < 2; request += 1) {
        const response = await fetch(`${baseUrl}/auth/session`, {
          headers: { authorization: "Bearer verified-token" },
        });
        assert.equal(response.status, 200);
      }

      const limited = await fetch(`${baseUrl}/auth/session`, {
        headers: { authorization: "Bearer verified-token" },
      });
      assert.equal(limited.status, 429);
      assert.deepEqual(await limited.json(), {
        error: "Too many session checks. Try again later.",
      });
    },
  );
});

test("participant overview uses only the verified actor and returns no-store metrics", async () => {
  const calls = [];
  await withServer(
    {
      getParticipantOverview: async (token, actorId) => {
        calls.push({ token, actorId });
        return {
          accountStatus: "verified",
          totalReferrals: 3,
          enrolledReferrals: 1,
        };
      },
    },
    async (baseUrl) => {
      const missing = await fetch(`${baseUrl}/participant/overview`);
      assert.equal(missing.status, 401);

      const invalid = await fetch(`${baseUrl}/participant/overview`, {
        headers: { authorization: "Bearer invalid-token" },
      });
      assert.equal(invalid.status, 401);
      assert.equal(calls.length, 0);

      const verified = await fetch(
        `${baseUrl}/participant/overview?userId=attacker-controlled`,
        {
          headers: {
            authorization: "Bearer verified-token",
            "x-user-id": "attacker-controlled",
          },
        },
      );
      assert.equal(verified.status, 200);
      assert.equal(verified.headers.get("cache-control"), "no-store");
      assert.deepEqual(await verified.json(), {
        accountStatus: "verified",
        totalReferrals: 3,
        enrolledReferrals: 1,
      });
      assert.deepEqual(calls, [
        { token: "verified-token", actorId: verifiedUserId },
      ]);
    },
  );
});

test("participant overview failures are generic and do not expose database details", async () => {
  await withServer(
    {
      getParticipantOverview: async () => {
        throw new Error("private participant query detail");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/participant/overview`, {
        headers: { authorization: "Bearer verified-token" },
      });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        error: "Participant service is unavailable.",
      });
    },
  );
});

test("participant referral link uses only the verified actor and returns no-store code", async () => {
  const calls = [];
  await withServer(
    {
      getParticipantReferralCode: async (token, actorId) => {
        calls.push({ token, actorId });
        return { referralCode: "0123456789ABCDEF0123456789ABCDEF" };
      },
    },
    async (baseUrl) => {
      const missing = await fetch(`${baseUrl}/participant/referral-link`);
      assert.equal(missing.status, 401);

      const invalid = await fetch(`${baseUrl}/participant/referral-link`, {
        headers: { authorization: "Bearer invalid-token" },
      });
      assert.equal(invalid.status, 401);
      assert.equal(calls.length, 0);

      const verified = await fetch(
        `${baseUrl}/participant/referral-link?userId=attacker-controlled`,
        {
          headers: {
            authorization: "Bearer verified-token",
            "x-user-id": "attacker-controlled",
          },
        },
      );
      assert.equal(verified.status, 200);
      assert.equal(verified.headers.get("cache-control"), "no-store");
      assert.deepEqual(await verified.json(), {
        referralCode: "0123456789ABCDEF0123456789ABCDEF",
      });
      assert.deepEqual(calls, [
        { token: "verified-token", actorId: verifiedUserId },
      ]);
    },
  );
});

test("participant referral link failures are generic and do not expose provider details", async () => {
  await withServer(
    {
      getParticipantReferralCode: async () => {
        throw new Error("private participant query detail");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/participant/referral-link`, {
        headers: { authorization: "Bearer verified-token" },
      });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        error: "Participant service is unavailable.",
      });
    },
  );
});

test("participant referrals require a verified actor and return only read-only records", async () => {
  const calls = [];
  await withServer(
    {
      getParticipantReferrals: async (token, actorId) => {
        calls.push({ token, actorId });
        return [
          {
            reference: "FE-0123456789ABCDEF01234567",
            status: "application_in_progress",
            admissionConfirmationStatus: "confirmed",
            registrationConfirmationStatus: "unconfirmed",
            createdAt: "2026-11-12T10:30:00.000Z",
          },
        ];
      },
    },
    async (baseUrl) => {
      const missing = await fetch(`${baseUrl}/participant/referrals`);
      assert.equal(missing.status, 401);

      const invalid = await fetch(`${baseUrl}/participant/referrals`, {
        headers: { authorization: "Bearer invalid-token" },
      });
      assert.equal(invalid.status, 401);
      assert.equal(calls.length, 0);

      const verified = await fetch(
        `${baseUrl}/participant/referrals?userId=attacker-controlled`,
        {
          headers: {
            authorization: "Bearer verified-token",
            "x-user-id": "attacker-controlled",
          },
        },
      );
      assert.equal(verified.status, 200);
      assert.equal(verified.headers.get("cache-control"), "no-store");
      assert.deepEqual(await verified.json(), {
        referrals: [
          {
            reference: "FE-0123456789ABCDEF01234567",
            status: "application_in_progress",
            admissionConfirmationStatus: "confirmed",
            registrationConfirmationStatus: "unconfirmed",
            createdAt: "2026-11-12T10:30:00.000Z",
          },
        ],
      });
      assert.deepEqual(calls, [
        { token: "verified-token", actorId: verifiedUserId },
      ]);
    },
  );
});

test("participant referrals failures are generic and do not expose provider details", async () => {
  await withServer(
    {
      getParticipantReferrals: async () => {
        throw new Error("private participant referral query detail");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/participant/referrals`, {
        headers: { authorization: "Bearer verified-token" },
      });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        error: "Participant service is unavailable.",
      });
    },
  );
});

test("participant rewards require verified identity and return only persisted records", async () => {
  const calls = [];
  const reward = {
    reference: "FE-0123456789ABCDEF01234567",
    decision: "qualified",
    amount: 170,
    currency: "EUR",
    createdAt: "2026-11-12T10:30:00.000Z",
    reviewedAt: "2026-11-13T10:30:00.000Z",
    payment: {
      amount: 170,
      currency: "EUR",
      paidAt: "2026-11-14T10:30:00.000Z",
    },
  };
  await withServer(
    {
      getParticipantRewards: async (token, actorId) => {
        calls.push({ token, actorId });
        return [reward];
      },
    },
    async (baseUrl) => {
      const missing = await fetch(`${baseUrl}/participant/rewards`);
      assert.equal(missing.status, 401);

      const invalid = await fetch(`${baseUrl}/participant/rewards`, {
        headers: { authorization: "Bearer invalid-token" },
      });
      assert.equal(invalid.status, 401);
      assert.equal(calls.length, 0);

      const verified = await fetch(
        `${baseUrl}/participant/rewards?userId=attacker-controlled&amount=0.01&status=paid`,
        {
          headers: {
            authorization: "Bearer verified-token",
            "x-user-id": "attacker-controlled",
          },
        },
      );
      assert.equal(verified.status, 200);
      assert.equal(verified.headers.get("cache-control"), "no-store");
      assert.deepEqual(await verified.json(), { rewards: [reward] });
      assert.deepEqual(calls, [
        { token: "verified-token", actorId: verifiedUserId },
      ]);
    },
  );
});

test("participant reward failures are generic and do not expose provider details", async () => {
  await withServer(
    {
      getParticipantRewards: async () => {
        throw new Error("private reward/payment query detail");
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/participant/rewards`, {
        headers: { authorization: "Bearer verified-token" },
      });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        error: "Participant service is unavailable.",
      });
    },
  );
});
