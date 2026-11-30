import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";

import { createApiApp } from "../dist/src/app.js";
import {
  ADMIN_CAPABILITIES,
  resolveAdminAuthorizationContext,
} from "../dist/src/admin-auth.js";
import { createAdminProofService } from "../dist/src/admin-proof.js";
import {
  createAdminRoleLookup,
  createSupabaseAdminSessionResolver,
  createTrustedAdminSessionResolver,
} from "../dist/src/admin-session.js";
import { createAccessTokenVerifier } from "../dist/src/auth.js";

const userId = "1d1ebd10-3f1e-4ab1-929f-44432f6600e1";
const sessionId = "e590aaf5-88b2-42de-9f1b-e70ea9405379";
const otherId = "5b2ca949-fb21-4efb-9e9d-77ed55744349";
const start = 1_800_000_000_000;
const implementedReadCapabilities = [
  "dashboard.overview.read",
  "referrals.list.read",
  "duplicates.queue.read",
  "rewards.qualification.read",
  "audit.history.read",
  "settings.student_reward.read",
  "settings.partner_commission.read",
];

function jwt(claims) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256" })}.${encode(claims)}.signature`;
}

function fixture() {
  let now = start;
  const proofService = createAdminProofService(
    { ADMIN_SESSION_PROOF_SECRET: "ab".repeat(32) },
    () => now,
  );
  const token = jwt({ sub: userId, session_id: sessionId });
  const state = {
    active: true,
    admin: true,
    authAvailable: true,
    roleAvailable: true,
  };
  const calls = [];
  const verifyAccessToken = async (value) => {
    calls.push("auth");
    if (!state.authAvailable) throw new Error("provider unavailable");
    return value === token ? userId : null;
  };
  const resolver = createTrustedAdminSessionResolver({
    verifyAccessToken,
    verifyProof: proofService.verify,
    isSessionActive: async (value) => {
      calls.push(["session", value === token]);
      return state.active;
    },
    isAdmin: async (value, actor) => {
      calls.push(["role", value === token, actor]);
      if (!state.roleAvailable) throw new Error("role source unavailable");
      return state.admin;
    },
  });
  return {
    state,
    calls,
    resolver,
    verifyAccessToken,
    token,
    proofService,
    proof: proofService.issue({ userId, sessionId }),
    setTime: (value) => {
      now = value;
    },
  };
}

test("valid admin sessions receive only implemented read capabilities", async () => {
  const f = fixture();
  const result = await resolveAdminAuthorizationContext(
    f.proof,
    f.resolver,
    f.verifyAccessToken,
    f.token,
  );
  assert.deepEqual(result, {
    actorId: userId,
    userAccessToken: f.token,
    capabilities: implementedReadCapabilities,
  });

  for (const capability of ADMIN_CAPABILITIES) {
    if (!implementedReadCapabilities.includes(capability))
      assert.equal(result.capabilities.includes(capability), false);
  }
  assert.deepEqual(f.calls, [
    "auth",
    ["session", true],
    ["role", true, userId],
    "auth",
  ]);
});

test("referral-review capability is exposed only when its local adapter is enabled", async () => {
  const f = fixture();
  const resolver = createTrustedAdminSessionResolver({
    verifyAccessToken: f.verifyAccessToken,
    verifyProof: f.proofService.verify,
    isSessionActive: async () => true,
    isAdmin: async () => true,
    referralReview: true,
  });

  test("admission verification capability stays disabled until its local adapter is enabled", async () => {
    const f = fixture();
    const resolver = createTrustedAdminSessionResolver({
      verifyAccessToken: f.verifyAccessToken,
      verifyProof: f.proofService.verify,
      isSessionActive: async () => true,
      isAdmin: async () => true,
      admissionVerification: true,
    });
    const resolved = await resolver(f.proof, f.token);
    assert.ok(resolved);
    assert.ok(resolved.capabilities.includes("admissions.verification.record"));
    const defaultContext = await f.resolver(f.proof, f.token);
    assert.ok(defaultContext);
    assert.equal(
      defaultContext.capabilities.includes("admissions.verification.record"),
      false,
    );
  });
  const resolved = await resolver(f.proof, f.token);
  assert.ok(resolved);
  assert.ok(resolved.capabilities.includes("referrals.review.record"));
  const defaultContext = await f.resolver(f.proof, f.token);
  assert.ok(defaultContext);
  assert.equal(
    defaultContext.capabilities.includes("referrals.review.record"),
    false,
  );
});

test("privacy capabilities are derived from dedicated, current assignments", async () => {
  const f = fixture();
  const managerResolver = createTrustedAdminSessionResolver({
    verifyAccessToken: f.verifyAccessToken,
    verifyProof: f.proofService.verify,
    isSessionActive: async () => true,
    isAdmin: async () => true,
    privacyRequests: true,
    privacyAccess: async () => ["management"],
  });
  const manager = await managerResolver(f.proof, f.token);
  assert.ok(manager);
  assert.ok(manager.capabilities.includes("privacy.requests.read"));
  assert.ok(manager.capabilities.includes("privacy.requests.manage"));
  assert.equal(manager.capabilities.includes("privacy.data.erase"), false);

  const technicalResolver = createTrustedAdminSessionResolver({
    verifyAccessToken: f.verifyAccessToken,
    verifyProof: f.proofService.verify,
    isSessionActive: async () => true,
    isAdmin: async () => true,
    privacyRequests: true,
    privacyAccess: async () => ["technical_admin"],
  });
  const technical = await technicalResolver(f.proof, f.token);
  assert.ok(technical);
  assert.ok(technical.capabilities.includes("privacy.requests.read"));
  assert.equal(
    technical.capabilities.includes("privacy.requests.manage"),
    false,
  );
  assert.ok(technical.capabilities.includes("privacy.data.erase"));

  const noAssignmentResolver = createTrustedAdminSessionResolver({
    verifyAccessToken: f.verifyAccessToken,
    verifyProof: f.proofService.verify,
    isSessionActive: async () => true,
    isAdmin: async () => true,
    privacyRequests: true,
    privacyAccess: async () => [],
  });
  const unassigned = await noAssignmentResolver(f.proof, f.token);
  assert.ok(unassigned);
  assert.equal(
    unassigned.capabilities.some((capability) =>
      capability.startsWith("privacy."),
    ),
    false,
  );
  await assert.rejects(
    createTrustedAdminSessionResolver({
      verifyAccessToken: f.verifyAccessToken,
      verifyProof: f.proofService.verify,
      isSessionActive: async () => true,
      isAdmin: async () => true,
      privacyRequests: true,
      privacyAccess: async () => ["management", "management"],
    })(f.proof, f.token),
    /Privacy administrator access is unavailable/,
  );
});

test("the API boundary rejects a resolver context for a different bearer", async () => {
  const f = fixture();
  const result = await resolveAdminAuthorizationContext(
    f.proof,
    async () => ({
      actorId: userId,
      userAccessToken: "different-token",
      capabilities: ["referrals.list.read"],
    }),
    async () => assert.fail("Mismatched bearer must not be verified"),
    f.token,
  );
  assert.equal(result, null);
});

test("missing, forged, mismatched and expired proofs cannot authorize", async () => {
  const f = fixture();
  const wrongUser = f.proofService.issue({ userId: otherId, sessionId });
  const wrongSession = f.proofService.issue({ userId, sessionId: otherId });
  for (const proof of ["", "forged", wrongUser, wrongSession]) {
    assert.equal(await f.resolver(proof, f.token), null);
  }
  assert.equal(await f.resolver(f.proof), null);
  assert.equal(await f.resolver(f.proof, "participant-token"), null);
  assert.equal(
    f.calls.some((entry) => Array.isArray(entry)),
    false,
  );
  f.setTime(start + 300_000);
  assert.equal(await f.resolver(f.proof, f.token), null);
});

test("role removal and session revocation are checked on each request", async () => {
  const f = fixture();
  assert.ok(await f.resolver(f.proof, f.token));
  f.state.admin = false;
  assert.equal(await f.resolver(f.proof, f.token), null);
  f.state.admin = true;
  f.state.active = false;
  assert.equal(await f.resolver(f.proof, f.token), null);
});

test("provider, session-status and role-source failures fail closed", async () => {
  const f = fixture();
  assert.throws(
    () =>
      createTrustedAdminSessionResolver({
        verifyAccessToken: f.verifyAccessToken,
        verifyProof: f.proofService.verify,
        isAdmin: async () => true,
      }),
    /authorization dependencies are unavailable/,
  );
  f.state.authAvailable = false;
  await assert.rejects(f.resolver(f.proof, f.token));
  f.state.authAvailable = true;
  f.state.roleAvailable = false;
  await assert.rejects(f.resolver(f.proof, f.token));
  for (const sessionResult of [undefined, null, "true"]) {
    const resolver = createTrustedAdminSessionResolver({
      verifyAccessToken: f.verifyAccessToken,
      verifyProof: f.proofService.verify,
      isSessionActive: async () => sessionResult,
      isAdmin: async () => true,
    });
    await assert.rejects(
      resolver(f.proof, f.token),
      /session status is unavailable/,
    );
  }
  const unavailable = createTrustedAdminSessionResolver({
    verifyAccessToken: f.verifyAccessToken,
    verifyProof: f.proofService.verify,
    isSessionActive: async () => {
      throw new Error("unavailable");
    },
    isAdmin: async () => true,
  });
  await assert.rejects(unavailable(f.proof, f.token));
});

test("claims are read only after provider verification and must match its user", async () => {
  const f = fixture();
  const tokens = [
    jwt({ sub: otherId, session_id: sessionId }),
    jwt({ sub: userId, session_id: otherId }),
    jwt({ sub: userId, session_id: "invalid" }),
    jwt({ sub: userId }),
    "bad.payload.signature",
  ];
  const resolver = createTrustedAdminSessionResolver({
    verifyAccessToken: async () => userId,
    verifyProof: f.proofService.verify,
    isSessionActive: async () =>
      assert.fail("Unmatched session must not be checked"),
    isAdmin: async () =>
      assert.fail("Unmatched session must not reach role lookup"),
  });
  for (const token of tokens)
    assert.equal(await resolver(f.proof, token), null);
});

async function withServer(handler, run) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("Supabase verification and owner-scoped role lookup use the same verified bearer", async () => {
  const f = fixture();
  let role = "admin";
  let fail = false;
  const requests = [];
  await withServer(
    (req, res) => {
      requests.push({
        path: req.url,
        bearerMatches: req.headers.authorization === `Bearer ${f.token}`,
      });
      res.setHeader("content-type", "application/json");
      if (!requests.at(-1).bearerMatches) {
        res.writeHead(401).end(JSON.stringify({ message: "Unauthorized" }));
      } else if (req.url === "/auth/v1/user") {
        res.end(JSON.stringify({ id: userId }));
      } else if (req.url.startsWith("/rest/v1/referral_participants?")) {
        if (fail)
          res.writeHead(503).end(JSON.stringify({ message: "unavailable" }));
        else res.end(JSON.stringify(role === null ? [] : [{ role }]));
      } else {
        res.writeHead(404).end();
      }
    },
    async (url) => {
      const verify = createAccessTokenVerifier(url, "public-test-key");
      const lookup = createAdminRoleLookup(url, "public-test-key");
      const resolver = createTrustedAdminSessionResolver({
        verifyAccessToken: verify,
        verifyProof: f.proofService.verify,
        isSessionActive: async () => true,
        isAdmin: lookup,
      });
      assert.ok(await resolver(f.proof, f.token));
      assert.match(requests[1].path, /select=role/);
      assert.match(requests[1].path, new RegExp(`user_id=eq\\.${userId}`));
      assert.ok(requests.every((request) => request.bearerMatches));
      role = "participant";
      assert.equal(await resolver(f.proof, f.token), null);
      role = null;
      assert.equal(await resolver(f.proof, f.token), null);
      role = "unknown";
      await assert.rejects(
        resolver(f.proof, f.token),
        /authorization is unavailable/,
      );
      fail = true;
      await assert.rejects(
        resolver(f.proof, f.token),
        /authorization is unavailable/,
      );
    },
  );
});

test("configured resolver requires verified proof, live RPC status and current role", async () => {
  const f = fixture();
  const env = { ADMIN_SESSION_PROOF_SECRET: "ab".repeat(32) };
  const proof = createAdminProofService(env).issue({ userId, sessionId });
  const requests = [];
  let sessionStatus = true;
  let role = "admin";
  let rpcError = false;
  await withServer(
    (req, res) => {
      requests.push({
        path: req.url,
        method: req.method,
        bearerMatches: req.headers.authorization === `Bearer ${f.token}`,
        keyMatches: req.headers.apikey === "public-test-key",
      });
      res.setHeader("content-type", "application/json");
      if (!requests.at(-1).bearerMatches) {
        res.writeHead(401).end(JSON.stringify({ message: "Unauthorized" }));
      } else if (req.url === "/auth/v1/user") {
        res.end(JSON.stringify({ id: userId }));
      } else if (req.url === "/rest/v1/rpc/referral_current_session_exists") {
        if (rpcError)
          res.writeHead(400).end(JSON.stringify({ message: "unavailable" }));
        else res.end(JSON.stringify(sessionStatus));
      } else if (req.url.startsWith("/rest/v1/referral_participants?")) {
        res.end(JSON.stringify(role === null ? [] : [{ role }]));
      } else {
        res.writeHead(404).end();
      }
    },
    async (url) => {
      const verifyAccessToken = createAccessTokenVerifier(
        url,
        "public-test-key",
      );
      const resolver = createSupabaseAdminSessionResolver(
        url,
        "public-test-key",
        verifyAccessToken,
        env,
      );
      const app = createApiApp({
        allowedOrigins: new Set(),
        checkDatabase: async () => true,
        verifyAccessToken,
        resolveAdminSession: resolver,
      });
      await withServer(app, async (apiUrl) => {
        const request = (credential = proof) =>
          fetch(`${apiUrl}/admin/session`, {
            headers: {
              authorization: `Bearer ${credential}`,
              "x-admin-user-token": f.token,
              "x-admin-capabilities": "*",
              "x-user-id": otherId,
            },
          });
        const response = await request();
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
          status: "authorized",
          capabilities: implementedReadCapabilities,
        });
        const rpcRequests = () =>
          requests.filter(
            (entry) =>
              entry.path === "/rest/v1/rpc/referral_current_session_exists",
          );
        assert.equal(rpcRequests().length, 1);
        assert.equal(rpcRequests()[0].method, "POST");
        assert.ok(
          requests.every((entry) => entry.bearerMatches && entry.keyMatches),
        );

        assert.equal((await request("forged")).status, 403);
        assert.equal(rpcRequests().length, 1);
        sessionStatus = false;
        assert.equal((await request()).status, 403);
        sessionStatus = true;
        role = "participant";
        assert.equal((await request()).status, 403);
        role = null;
        assert.equal((await request()).status, 403);
        role = "admin";
        sessionStatus = null;
        assert.equal((await request()).status, 503);
        sessionStatus = "true";
        assert.equal((await request()).status, 503);
        rpcError = true;
        assert.equal((await request()).status, 503);
      });
    },
  );
});

test("missing or malformed proof key makes admin unavailable without affecting participant authentication", async () => {
  const f = fixture();
  for (const env of [{}, { ADMIN_SESSION_PROOF_SECRET: "invalid" }]) {
    let verificationCalls = 0;
    const verifyAccessToken = async () => {
      verificationCalls++;
      return userId;
    };
    const app = createApiApp({
      allowedOrigins: new Set(),
      checkDatabase: async () => true,
      verifyAccessToken,
      resolveAdminSession: createSupabaseAdminSessionResolver(
        "http://127.0.0.1:1",
        "public-test-key",
        verifyAccessToken,
        env,
      ),
    });
    await withServer(app, async (url) => {
      const admin = await fetch(`${url}/admin/session`, {
        headers: {
          authorization: `Bearer ${f.proof}`,
          "x-admin-user-token": f.token,
        },
      });
      assert.equal(admin.status, 503);
      assert.equal(verificationCalls, 0);
      const participant = await fetch(`${url}/auth/session`, {
        headers: { authorization: `Bearer ${f.token}` },
      });
      assert.equal(participant.status, 200);
      assert.equal(verificationCalls, 1);
    });
  }
});

test("admin API accepts only the paired proof and token and hides source errors", async () => {
  const f = fixture();
  const logs = [];
  const app = createApiApp({
    allowedOrigins: new Set(),
    checkDatabase: async () => true,
    verifyAccessToken: f.verifyAccessToken,
    resolveAdminSession: f.resolver,
    log: (entry) => logs.push(entry),
  });
  await withServer(app, async (url) => {
    const request = (proof, token) =>
      fetch(`${url}/admin/session`, {
        headers: {
          authorization: `Bearer ${proof}`,
          ...(token ? { "x-admin-user-token": token } : {}),
          "x-user-id": otherId,
          "x-admin-capabilities": "*",
        },
      });
    assert.equal((await request(f.proof)).status, 403);
    const valid = await request(f.proof, f.token);
    assert.equal(valid.status, 200);
    assert.equal(valid.headers.get("cache-control"), "no-store");
    assert.deepEqual(await valid.json(), {
      status: "authorized",
      capabilities: implementedReadCapabilities,
    });
    f.state.admin = false;
    assert.equal((await request(f.proof, f.token)).status, 403);
    f.state.admin = true;
    f.state.roleAvailable = false;
    assert.equal((await request(f.proof, f.token)).status, 503);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const output = JSON.stringify(logs);
    assert.equal(output.includes(f.proof), false);
    assert.equal(output.includes(f.token), false);
  });
});
