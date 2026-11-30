import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createApiApp } from "../dist/src/app.js";
import { createAdminProofService } from "../dist/src/admin-proof.js";
import { createAccessTokenVerifier } from "../dist/src/auth.js";

test("Supabase rejection returns 401; Auth outages return safe 503, not invalid credentials", async () => {
  let providerStatus = 403;
  const verifiedActor = "1d1ebd10-3f1e-4ab1-929f-44432f6600e1";
  const provider = createServer((_req, res) => {
    res.writeHead(providerStatus, { "content-type": "application/json" });
    res.end(
      JSON.stringify(
        providerStatus === 200
          ? { id: verifiedActor, aud: "authenticated", role: "authenticated" }
          : { message: "private provider error", code: "bad_jwt" },
      ),
    );
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const providerAddress = provider.address();
  assert.ok(providerAddress && typeof providerAddress !== "string");
  const app = createServer(
    createApiApp({
      allowedOrigins: new Set(),
      checkDatabase: async () => true,
      verifyAccessToken: createAccessTokenVerifier(
        `http://127.0.0.1:${providerAddress.port}`,
        "test-only-anon-placeholder",
      ),
    }),
  );
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  const appAddress = app.address();
  assert.ok(appAddress && typeof appAddress !== "string");
  try {
    for (const status of [400, 401, 403, 429, 503]) {
      providerStatus = status;
      const response = await fetch(
        `http://127.0.0.1:${appAddress.port}/auth/session`,
        {
          headers: { authorization: "Bearer test-only-invalid-token" },
        },
      );
      const unavailable = status === 429 || status >= 500;
      assert.equal(response.status, unavailable ? 503 : 401);
      assert.deepEqual(await response.json(), {
        error: unavailable
          ? "Authentication is temporarily unavailable."
          : "Authentication required.",
      });
    }
    providerStatus = 200;
    const verified = await fetch(
      `http://127.0.0.1:${appAddress.port}/auth/session`,
      {
        headers: {
          authorization: "Bearer test-only-provider-verified-token",
          "x-user-id": "untrusted-client-actor",
        },
      },
    );
    assert.equal(verified.status, 200);
    assert.deepEqual(await verified.json(), { userId: verifiedActor });
  } finally {
    app.close();
    await once(app, "close");
    provider.close();
    await once(provider, "close");
  }
});

test("running API confines service credentials to health and rechecks user-scoped admin access", async () => {
  const actor = "1d1ebd10-3f1e-4ab1-929f-44432f6600e1";
  const sessionId = "e590aaf5-88b2-42de-9f1b-e70ea9405379";
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${encode({ alg: "HS256" })}.${encode({ sub: actor, session_id: sessionId })}.signature`;
  const proofSecret = "ab".repeat(32);
  const proof = createAdminProofService({
    ADMIN_SESSION_PROOF_SECRET: proofSecret,
  }).issue({ userId: actor, sessionId });
  const requests = [];
  let role = "admin";
  const provider = createServer((req, res) => {
    requests.push({
      path: req.url,
      publicKey: req.headers.apikey === "public-fixture-key",
      serviceKey: req.headers.apikey === "service-fixture-key",
      bearer: req.headers.authorization === `Bearer ${token}`,
    });
    res.setHeader("content-type", "application/json");
    if (req.url === "/auth/v1/user") {
      res.end(JSON.stringify({ id: actor }));
    } else if (req.url === "/rest/v1/rpc/referral_current_session_exists") {
      res.end("true");
    } else if (req.url.startsWith("/rest/v1/referral_participants?")) {
      res.end(JSON.stringify([{ role }]));
    } else if (req.url === "/rest/v1/rpc/referral_api_health_check") {
      res.end("true");
    } else {
      res.writeHead(404).end();
    }
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const providerAddress = provider.address();
  assert.ok(providerAddress && typeof providerAddress !== "string");
  const portReservation = createServer();
  portReservation.listen(0, "127.0.0.1");
  await once(portReservation, "listening");
  const apiAddress = portReservation.address();
  assert.ok(apiAddress && typeof apiAddress !== "string");
  const port = apiAddress.port;
  portReservation.close();
  await once(portReservation, "close");

  const server = spawn(process.execPath, ["dist/src/server.js"], {
    cwd: new URL("..", import.meta.url),
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      SUPABASE_URL: `http://127.0.0.1:${providerAddress.port}`,
      SUPABASE_ANON_KEY: "public-fixture-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-fixture-key",
      ADMIN_SESSION_PROOF_SECRET: proofSecret,
      WEB_ORIGINS: "https://example.test",
      ADMIN_READ_LOCAL_ENABLED: "false",
      ADMIN_SETTINGS_LOCAL_ENABLED: "false",
      ADMIN_DUPLICATES_LOCAL_ENABLED: "false",
      ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED: "false",
      ADMIN_ADMISSIONS_LOCAL_ENABLED: "false",
      ADMIN_REWARDS_LOCAL_ENABLED: "false",
    },
    stdio: "ignore",
  });
  const exited = once(server, "exit");
  const apiUrl = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 50 && !ready; attempt++) {
      if (server.exitCode !== null)
        throw new Error("Fixture API exited early.");
      try {
        ready = (await fetch(`${apiUrl}/health/live`)).ok;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert.equal(ready, true);
    assert.equal((await fetch(`${apiUrl}/health/ready`)).status, 200);
    const user = await fetch(`${apiUrl}/auth/session`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(user.status, 200);
    assert.deepEqual(await user.json(), { userId: actor });
    const adminRequest = () =>
      fetch(`${apiUrl}/admin/session`, {
        headers: {
          authorization: `Bearer ${proof}`,
          "x-admin-user-token": token,
        },
      });
    assert.equal((await adminRequest()).status, 200);
    role = "participant";
    assert.equal((await adminRequest()).status, 403);
    const health = requests.filter(
      (entry) => entry.path === "/rest/v1/rpc/referral_api_health_check",
    );
    const userRequests = requests.filter((entry) => !health.includes(entry));
    assert.equal(health.length, 1);
    assert.equal(health[0].serviceKey, true);
    assert.ok(userRequests.length > 0);
    assert.ok(
      userRequests.every(
        (entry) => entry.publicKey && !entry.serviceKey && entry.bearer,
      ),
    );
  } finally {
    server.kill();
    await exited;
    provider.close();
    await once(provider, "close");
  }
});
