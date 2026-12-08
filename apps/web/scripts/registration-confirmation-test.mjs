import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

const userId = "2d2ebd20-3f1e-4ab1-929f-44432f6600e2";
const sessionId = "f590aaf5-88b2-42de-9f1b-e70ea9405370";
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const accessToken = `${encode({ alg: "HS256" })}.${encode({ sub: userId, session_id: sessionId, exp: Math.floor(Date.now() / 1000) + 3600 })}.signature`;
const user = {
  id: userId,
  aud: "authenticated",
  role: "authenticated",
  email: "new-participant@example.test",
  email_confirmed_at: "2026-12-01T18:00:00Z",
  app_metadata: { provider: "email" },
  user_metadata: {},
  identities: [{ id: userId, user_id: userId, provider: "email" }],
  created_at: "2026-12-01T18:00:00Z",
};
const providerSession = {
  access_token: accessToken,
  refresh_token: "fixture-participant-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user,
};

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing local server address.");
  return `http://127.0.0.1:${address.port}`;
}

async function run() {
  let consentRecorded = false;
  let forceRateLimit = false;
  let lastSignupRedirectTo = null;
  let lastSignupHasCodeChallenge = false;
  let lastPkceHasVerifier = false;
  let lastVerifyOtpBody = null;

  const mock = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    res.setHeader("content-type", "application/json");
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;

    if (url.pathname === "/auth/v1/signup") {
      lastSignupRedirectTo = url.searchParams.get("redirect_to");
      lastSignupHasCodeChallenge = Boolean(body?.code_challenge);
      if (forceRateLimit) {
        res.writeHead(429).end(
          JSON.stringify({
            code: 429,
            error_code: "over_email_send_rate_limit",
            msg: "email rate limit exceeded",
          }),
        );
        return;
      }
      // mailer_autoconfirm = false -> returns user without session
      res.end(
        JSON.stringify({
          ...user,
          email: body?.email ?? user.email,
          email_confirmed_at: null,
        }),
      );
      return;
    }

    if (url.pathname === "/auth/v1/token") {
      const grantType = url.searchParams.get("grant_type");
      if (grantType === "pkce") {
        lastPkceHasVerifier = Boolean(body?.auth_code && body?.code_verifier);
        if (!lastPkceHasVerifier) {
          res.writeHead(400).end(
            JSON.stringify({
              error: "invalid_grant",
              error_description: "both auth code and code verifier should be non-empty",
            }),
          );
          return;
        }
        res.end(JSON.stringify(providerSession));
        return;
      }
      if (grantType === "password") {
        if (body?.password !== "SecurePass123!") {
          res.writeHead(400).end(JSON.stringify({ error: "invalid_grant" }));
          return;
        }
        res.end(JSON.stringify(providerSession));
        return;
      }
      res.writeHead(400).end(JSON.stringify({ error: "unsupported_grant_type" }));
      return;
    }

    if (url.pathname === "/auth/v1/verify") {
      lastVerifyOtpBody = body;
      if (body?.token_hash === "hash-valid-123" && body?.type === "signup") {
        res.end(JSON.stringify(providerSession));
      } else {
        res.writeHead(400).end(JSON.stringify({ error: "otp_expired" }));
      }
      return;
    }

    if (url.pathname === "/auth/v1/user") {
      if (req.headers.authorization !== `Bearer ${accessToken}`) {
        res.writeHead(401).end(JSON.stringify({ message: "Unauthorized" }));
      } else {
        res.end(JSON.stringify(user));
      }
      return;
    }

    if (url.pathname === "/auth/v1/logout") {
      res.writeHead(204).end();
      return;
    }

    if (url.pathname === "/auth/session") {
      if (req.headers.authorization !== `Bearer ${accessToken}`) {
        res.writeHead(401).end(JSON.stringify({ error: "Authentication required." }));
      } else {
        res.end(JSON.stringify({ userId }));
      }
      return;
    }

    if (url.pathname === "/participant/registration-policy") {
      res.end(
        JSON.stringify({
          available: true,
          policyVersion: "2026-11-28-v1",
          noticeText: "Fixture registration privacy notice for automated callback tests.",
          consentText: "I agree to the FranklyEdu Referral Programme registration consent terms.",
        }),
      );
      return;
    }

    if (url.pathname === "/participant/registration-consent") {
      if (req.headers.authorization !== `Bearer ${accessToken}`) {
        res.writeHead(401).end(JSON.stringify({ error: "Authentication required." }));
        return;
      }
      assert.equal(body?.consentAccepted, true);
      assert.equal(body?.policyVersion, "2026-11-28-v1");
      consentRecorded = true;
      res.end(JSON.stringify({ status: "ready" }));
      return;
    }

    if (url.pathname === "/account/profile") {
      if (req.headers.authorization !== `Bearer ${accessToken}`) {
        res.writeHead(401).end(JSON.stringify({ error: "Authentication required." }));
        return;
      }
      res.end(
        JSON.stringify({
          profile: {
            userId: "22222222-2222-4222-8222-222222222222",
            fullName: "New Participant",
            phone: null,
            nationality: null,
            preferredLocale: "en",
            accountStatus: "active",
            createdAt: "2026-12-08T00:00:00.000Z",
            updatedAt: "2026-12-08T00:00:00.000Z",
          },
        }),
      );
      return;
    }

    if (url.pathname === "/account/applications") {
      if (req.headers.authorization !== `Bearer ${accessToken}`) {
        res.writeHead(401).end(JSON.stringify({ error: "Authentication required." }));
        return;
      }
      res.end(JSON.stringify({ applications: [] }));
      return;
    }

    if (url.pathname === "/participant/bootstrap") {
      if (req.headers.authorization !== `Bearer ${accessToken}`) {
        res.writeHead(401).end(JSON.stringify({ error: "Authentication required." }));
        return;
      }
      if (!consentRecorded) {
        res.writeHead(409).end(JSON.stringify({ error: "registration_required" }));
        return;
      }
      res.end(JSON.stringify({ status: "ready" }));
      return;
    }

    if (url.pathname === "/participant/overview") {
      if (!consentRecorded) {
        res.writeHead(409).end(JSON.stringify({ error: "registration_required" }));
        return;
      }
      res.end(
        JSON.stringify({
          accountStatus: "verified",
          totalReferrals: 0,
          enrolledReferrals: 0,
        }),
      );
      return;
    }

    if (url.pathname === "/participant/referral-link") {
      res.end(JSON.stringify({ referralCode: "ABCDEF0123456789ABCDEF0123456789" }));
      return;
    }

    if (url.pathname === "/participant/referrals") {
      res.end(JSON.stringify({ referrals: [] }));
      return;
    }

    if (url.pathname === "/participant/rewards") {
      res.end(JSON.stringify({ rewards: [] }));
      return;
    }

    if (url.pathname === "/participant/referral-policy") {
      res.end(
        JSON.stringify({
          available: true,
          policyVersion: "2026-11-28-v1",
          noticeText: "Fixture referral submission notice.",
          consentText: "Fixture referral submission consent.",
        }),
      );
      return;
    }

    res.writeHead(404).end(JSON.stringify({ error: "not_found", path: url.pathname }));
  });

  const mockOrigin = await listen(mock);
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    VITE_API_ORIGIN: process.env.VITE_API_ORIGIN,
  };
  Object.assign(process.env, {
    SUPABASE_URL: mockOrigin,
    SUPABASE_ANON_KEY: "fixture-anon-key",
    VITE_API_ORIGIN: mockOrigin,
  });

  const portServer = createServer();
  const webOrigin = await listen(portServer);
  const port = Number(new URL(webOrigin).port);
  await new Promise((resolve) => portServer.close(resolve));
  const server = await createViteServer({
    configFile: "./vite.config.ts",
    envDir: false,
    server: { host: "127.0.0.1", port, strictPort: true },
  });

  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ headless: true });

    // 1. Signup with mailer_autoconfirm = false + rate-limit handling
    const sameBrowserContext = await browser.newContext();
    const page = await sameBrowserContext.newPage();
    await page.goto(`${webOrigin}/signup`, { waitUntil: "networkidle" });
    await page.locator('input[type="checkbox"]').first().waitFor({ state: "visible" });

    // Test 429 rate-limit feedback first
    forceRateLimit = true;
    await page.locator('input[name="email"]').fill("new-participant@example.test");
    await page.locator('input[name="password"]').fill("SecurePass123!");
    await page.locator('input[name="confirmPassword"]').fill("SecurePass123!");
    await page.locator('input[name="consentAccepted"]').check();
    await page.locator('button[type="submit"]').click();
    await page
      .getByRole("alert")
      .getByText(/too many/i)
      .waitFor({ state: "visible" });
    forceRateLimit = false;

    // Submit normal signup -> expects confirmation-required & emailRedirectTo=/signup/callback
    await page.locator('button[type="submit"]').click();
    await page
      .locator('[role="status"]')
      .getByText(/confirm/i)
      .first()
      .waitFor({ state: "visible" });
    assert.equal(lastSignupRedirectTo, `${webOrigin}/signup/callback`);
    assert.equal(lastSignupHasCodeChallenge, true);
    const cookiesAfterSignup = await sameBrowserContext.cookies(webOrigin);
    assert.ok(
      cookiesAfterSignup.some((c) => c.name.includes("code-verifier")),
      "Expected PKCE code-verifier cookie after signup",
    );

    // 2. Same-browser confirmation callback -> 409 bootstrap -> /signup 1-click consent -> /participant
    await page.goto(`${webOrigin}/signup/callback?code=pkce-code-123`, {
      waitUntil: "networkidle",
    });
    assert.equal(lastPkceHasVerifier, true);
    assert.equal(new URL(page.url()).pathname, "/signup");
    // Signed-in consent mode hides email/password inputs
    assert.equal(await page.locator('input[name="email"]').count(), 0);
    await page.locator('input[name="consentAccepted"]').waitFor({ state: "visible" });
    await page.locator('input[name="consentAccepted"]').check();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL("**/participant", { timeout: 15_000 });
    await page
      .getByText("ABCDEF0123456789ABCDEF0123456789", { exact: true })
      .waitFor({ state: "visible" });
    assert.equal(consentRecorded, true);

    // 3. Same-browser confirmation callback when consent already recorded -> directly /participant
    await page.goto(`${webOrigin}/signup`, { waitUntil: "networkidle" });
    await page.goto(`${webOrigin}/signup/callback?code=pkce-code-already-consented`, {
      waitUntil: "networkidle",
    });
    // No verifier cookie after first exchange -> safe redirect to /login?confirmed=true
    assert.equal(new URL(page.url()).pathname, "/login");
    await sameBrowserContext.close();

    // 4. Cross-device confirmation callback (fresh context, no PKCE cookie) -> /login?confirmed=true -> login -> consent -> /participant
    consentRecorded = false;
    const crossDeviceContext = await browser.newContext();
    const crossPage = await crossDeviceContext.newPage();
    await crossPage.goto(`${webOrigin}/signup/callback?code=cross-device-code`, {
      waitUntil: "networkidle",
    });
    assert.equal(new URL(crossPage.url()).pathname, "/login");
    assert.equal(new URL(crossPage.url()).searchParams.get("confirmed"), "true");
    const confirmedBanner = crossPage.locator('[role="status"]').first();
    await confirmedBanner.waitFor({ state: "visible" });
    assert.match((await confirmedBanner.getAttribute("class")) ?? "", /bg-emerald-50/);

    // Subsequent default login -> /portal; visiting /participant before opt-in -> /portal/referrals -> accept consent -> enrolled + /participant works
    await crossPage.locator('input[name="email"]').fill("new-participant@example.test");
    await crossPage.locator('input[name="password"]').fill("SecurePass123!");
    await crossPage.locator('button[type="submit"]').click();
    await crossPage.waitForURL("**/portal", { timeout: 15_000 });
    await crossPage.goto(`${webOrigin}/participant`, { waitUntil: "networkidle" });
    assert.equal(new URL(crossPage.url()).pathname, "/portal/referrals");
    await crossPage.waitForSelector("[data-portal-referral-optin]", { timeout: 10_000 });
    await crossPage.locator('input[name="referralOptInConsent"]').check();
    await crossPage.click("[data-portal-referral-optin-btn]");
    await crossPage.waitForSelector("[data-portal-referrals-enrolled]", { timeout: 10_000 });
    await crossPage
      .getByText("ABCDEF0123456789ABCDEF0123456789", { exact: true })
      .waitFor({ state: "visible" });
    await crossPage.goto(`${webOrigin}/participant`, { waitUntil: "networkidle" });
    assert.equal(new URL(crossPage.url()).pathname, "/participant");
    await crossPage
      .getByText("ABCDEF0123456789ABCDEF0123456789", { exact: true })
      .waitFor({ state: "visible" });

    // Verify participant cannot access /admin
    await crossPage.goto(`${webOrigin}/admin`, { waitUntil: "networkidle" });
    assert.equal(new URL(crossPage.url()).pathname, "/admin/login");
    await crossDeviceContext.close();

    // 5. Direct token_hash callback (/signup/callback?token_hash=...&type=signup) -> /participant when consented
    const tokenHashContext = await browser.newContext();
    const tokenPage = await tokenHashContext.newPage();
    await tokenPage.goto(`${webOrigin}/signup/callback?token_hash=hash-valid-123&type=signup`, {
      waitUntil: "networkidle",
    });
    assert.equal(lastVerifyOtpBody?.token_hash, "hash-valid-123");
    assert.equal(lastVerifyOtpBody?.type, "signup");
    assert.equal(new URL(tokenPage.url()).pathname, "/participant");
    await tokenPage
      .getByText("ABCDEF0123456789ABCDEF0123456789", { exact: true })
      .waitFor({ state: "visible" });

    // Malformed callback without params -> redirects safely to /login
    await tokenPage.goto(`${webOrigin}/signup/callback`, { waitUntil: "networkidle" });
    assert.equal(new URL(tokenPage.url()).pathname, "/login");
    await tokenHashContext.close();

    // 6. Expired/reused link handling in a fresh unauthenticated browser context
    const expiredContext = await browser.newContext();
    const expiredPage = await expiredContext.newPage();

    // Expired OTP query param on callback -> /login?linkStatus=expired with clear alert
    await expiredPage.goto(
      `${webOrigin}/signup/callback?error=access_denied&error_code=otp_expired`,
      { waitUntil: "networkidle" },
    );
    assert.equal(new URL(expiredPage.url()).pathname, "/login");
    assert.equal(new URL(expiredPage.url()).searchParams.get("linkStatus"), "expired");
    await expiredPage
      .getByRole("alert")
      .getByText(/expired or was already used/i)
      .waitFor({ state: "visible" });

    // Expired OTP fragment preserved across redirect -> cleaned from hash and alert shown
    await expiredPage.goto(`${webOrigin}/login#error=access_denied&error_code=otp_expired`, {
      waitUntil: "networkidle",
    });
    await expiredPage
      .getByRole("alert")
      .getByText(/expired or was already used/i)
      .waitFor({ state: "visible" });
    assert.equal(new URL(expiredPage.url()).hash, "");
    await expiredContext.close();

    console.log(
      "Registration confirmation callback tests passed (rate-limit, PKCE same-browser, cross-device, token_hash, consent completion, and login).",
    );
  } finally {
    if (browser) await browser.close();
    await server.close();
    await new Promise((resolve) => mock.close(resolve));
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
