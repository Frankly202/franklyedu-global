import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

const TEST_USER_ID = "33333333-3333-4333-8333-333333333333";
const TEST_EMAIL = "ada.student@example.test";
const TEST_PASSWORD = "StudentPassword123!";
const TEST_ACCESS_TOKEN = "mock-student-access-token";
const TEST_REFRESH_TOKEN = "mock-student-refresh-token";

function createMockBackend() {
  let profileCreated = false;
  let referralPolicyCalled = false;
  let referralConsentCalled = false;
  let platformPolicyCalled = false;
  let platformConsentCalled = false;
  let capturedEmailRedirectTo = null;
  let emailConfirmed = false;

  const sessionPayload = () => ({
    access_token: TEST_ACCESS_TOKEN,
    refresh_token: TEST_REFRESH_TOKEN,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: TEST_USER_ID,
      aud: "authenticated",
      role: "authenticated",
      email: TEST_EMAIL,
      email_confirmed_at: emailConfirmed ? "2026-12-06T00:00:00.000Z" : null,
      created_at: "2026-12-06T00:00:00.000Z",
    },
  });

  const server = createHttpServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    let rawBody = "";
    req.on("data", (chunk) => {
      rawBody += chunk;
    });
    req.on("end", () => {
      const json = (status, body) => {
        res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
        res.end(JSON.stringify(body));
      };

      // Supabase GoTrue endpoints
      if (req.method === "POST" && url.pathname === "/auth/v1/signup") {
        capturedEmailRedirectTo = url.searchParams.get("redirect_to");
        return json(200, {
          id: TEST_USER_ID,
          aud: "authenticated",
          role: "authenticated",
          email: TEST_EMAIL,
          email_confirmed_at: null,
          confirmation_sent_at: "2026-12-06T00:00:00.000Z",
        });
      }

      if (req.method === "POST" && url.pathname === "/auth/v1/verify") {
        const body = rawBody ? JSON.parse(rawBody) : {};
        if (body.token_hash === "valid-student-hash") {
          emailConfirmed = true;
          return json(200, sessionPayload());
        }
        return json(400, { error_code: "otp_expired", msg: "Token expired" });
      }

      if (req.method === "POST" && url.pathname === "/auth/v1/token") {
        const grantType = url.searchParams.get("grant_type");
        if (grantType === "password" && emailConfirmed) {
          return json(200, sessionPayload());
        }
        if (grantType === "refresh_token") {
          return json(200, sessionPayload());
        }
        return json(400, { error_description: "Invalid login credentials" });
      }

      if (req.method === "GET" && url.pathname === "/auth/v1/user") {
        const auth = req.headers.authorization;
        if (auth === `Bearer ${TEST_ACCESS_TOKEN}`) {
          return json(200, sessionPayload().user);
        }
        return json(401, { msg: "Unauthorized" });
      }

      if (req.method === "POST" && url.pathname === "/auth/v1/logout") {
        return json(204, {});
      }

      // Express API endpoints
      if (req.method === "GET" && url.pathname === "/auth/session") {
        const auth = req.headers.authorization;
        if (auth === `Bearer ${TEST_ACCESS_TOKEN}`) {
          return json(200, { authenticated: true, userId: TEST_USER_ID });
        }
        return json(401, { error: "Authentication required." });
      }

      if (req.method === "GET" && url.pathname === "/account/policy") {
        platformPolicyCalled = true;
        return json(200, {
          available: true,
          policyVersion: "test-approved-platform-v1.0",
          noticeText: "Approved test platform student account privacy notice.",
          consentText: "I consent to creating my FranklyEdu Global student account.",
        });
      }

      if (req.method === "POST" && url.pathname === "/account/register-consent") {
        const auth = req.headers.authorization;
        if (auth !== `Bearer ${TEST_ACCESS_TOKEN}`) return json(401, { error: "Unauthorized" });
        platformConsentCalled = true;
        profileCreated = true;
        return json(200, { status: "ready" });
      }

      if (req.method === "GET" && url.pathname === "/account/profile") {
        const auth = req.headers.authorization;
        if (auth !== `Bearer ${TEST_ACCESS_TOKEN}`) return json(401, { error: "Unauthorized" });
        return json(200, {
          profile: profileCreated
            ? {
                userId: TEST_USER_ID,
                fullName: "Ada Student",
                phone: "+905551112233",
                nationality: "Nigeria",
                preferredLocale: "en",
                accountStatus: "active",
                createdAt: "2026-12-06T00:00:00.000Z",
                updatedAt: "2026-12-06T00:00:00.000Z",
              }
            : null,
        });
      }

      // Track whether referral endpoints are accidentally touched during ordinary student signup
      if (url.pathname === "/participant/registration-policy") {
        referralPolicyCalled = true;
        return json(200, { available: false });
      }
      if (url.pathname === "/participant/registration-consent") {
        referralConsentCalled = true;
        return json(200, { status: "ready" });
      }

      return json(404, { error: "Not found" });
    });
  });

  return {
    server,
    state: () => ({
      profileCreated,
      referralPolicyCalled,
      referralConsentCalled,
      platformPolicyCalled,
      platformConsentCalled,
      capturedEmailRedirectTo,
    }),
  };
}

async function run() {
  const mock = createMockBackend();
  await new Promise((resolve) => mock.server.listen(0, "127.0.0.1", resolve));
  const mockPort = mock.server.address().port;
  const mockOrigin = `http://127.0.0.1:${mockPort}`;

  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    REFERRAL_API_ORIGIN: process.env.REFERRAL_API_ORIGIN,
    VITE_API_ORIGIN: process.env.VITE_API_ORIGIN,
  };
  process.env.SUPABASE_URL = mockOrigin;
  process.env.SUPABASE_ANON_KEY = "mock-anon-key";
  process.env.REFERRAL_API_ORIGIN = mockOrigin;
  process.env.VITE_API_ORIGIN = mockOrigin;

  const vite = await createViteServer({
    server: { host: "127.0.0.1", port: 0 },
    clearScreen: false,
  });
  await vite.listen();
  const webPort = vite.httpServer.address().port;
  const webOrigin = `http://127.0.0.1:${webPort}`;

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    // 1. Unauthenticated /application?university=final-international-university shows localized auth gate & Sign in CTA
    await page.goto(`${webOrigin}/application?university=final-international-university`, {
      waitUntil: "networkidle",
    });
    await page.locator("[data-application-auth-gate]").waitFor({ state: "visible" });
    assert.equal(await page.locator("main form").count(), 0);
    assert.equal(await page.locator('[data-nav-account-cta="sign-in"]').innerText(), "Sign in");
    assert.match(
      await page.locator("[data-application-preserved-selection]").innerText(),
      /Final International University/,
    );

    // Verify Turkish localization on auth gate
    await page.evaluate(() => localStorage.setItem("frankedu_locale", "tr"));
    await page.reload({ waitUntil: "networkidle" });
    assert.match(
      await page.locator("[data-application-auth-gate] h2").innerText(),
      /Başvurmak için giriş yapın/,
    );
    await page.evaluate(() => localStorage.setItem("frankedu_locale", "en"));
    await page.reload({ waitUntil: "networkidle" });

    // 1b. Verify /signup?next=/portal also uses platform policy (never referral policy)
    await page.goto(`${webOrigin}/signup?next=%2Fportal`, { waitUntil: "networkidle" });
    await page.locator('input[type="checkbox"]').waitFor({ state: "visible" });
    assert.equal(mock.state().platformPolicyCalled, true);
    assert.equal(
      mock.state().referralPolicyCalled,
      false,
      "/signup?next=/portal must use ordinary platform registration, not referral registration.",
    );

    // Return to gated /application to test the full signup -> verify -> consent flow
    await page.goto(`${webOrigin}/application?university=final-international-university`, {
      waitUntil: "networkidle",
    });

    // 2. Click Sign up -> uses platform policy (not referral policy)
    await page.locator("[data-application-gate-signup]").click();
    await page.waitForURL(
      "**/signup?next=%2Fapplication%3Funiversity%3Dfinal-international-university",
    );
    await page.locator('input[type="checkbox"]').waitFor({ state: "visible" });
    assert.equal(mock.state().platformPolicyCalled, true);
    assert.equal(mock.state().referralPolicyCalled, false);

    await page.locator('input[name="email"]').fill(TEST_EMAIL);
    await page.locator('input[name="password"]').fill(TEST_PASSWORD);
    await page.locator('input[name="confirmPassword"]').fill(TEST_PASSWORD);
    await page.locator('input[type="checkbox"]').check();
    await page.locator('button[type="submit"]').click();
    await page.getByRole("status").waitFor({ state: "visible" });

    const redirectTo = mock.state().capturedEmailRedirectTo;
    assert.ok(redirectTo, "signUp must pass emailRedirectTo");
    const parsedRedirect = new URL(redirectTo);
    assert.equal(parsedRedirect.pathname, "/signup/callback");
    assert.equal(parsedRedirect.searchParams.get("account"), "platform");
    assert.equal(
      parsedRedirect.searchParams.get("next"),
      "/application?university=final-international-university",
    );

    // 3. Visit confirmation callback -> sets session cookie & routes to /signup for platform consent completion
    await page.goto(
      `${webOrigin}/signup/callback?token_hash=valid-student-hash&type=signup&account=platform&next=${encodeURIComponent("/application?university=final-international-university")}`,
      { waitUntil: "networkidle" },
    );
    await page.waitForURL(
      "**/signup?next=%2Fapplication%3Funiversity%3Dfinal-international-university",
    );

    // 4. Complete platform consent -> creates user_profiles (NOT referral_participants) & redirects to /application
    await page.locator('input[type="checkbox"]').check();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL("**/application?university=final-international-university", {
      timeout: 15_000,
    });

    assert.equal(mock.state().platformConsentCalled, true);
    assert.equal(mock.state().profileCreated, true);
    assert.equal(
      mock.state().referralConsentCalled,
      false,
      "Ordinary student signup must NOT enrol user in the Referral Programme.",
    );

    // 5. Authenticated verified student sees unlocked, pre-filled /application form
    assert.equal(await page.locator("[data-application-auth-gate]").count(), 0);
    const form = page.locator("main form");
    await form.waitFor({ state: "visible" });
    assert.equal(await form.locator('input[autocomplete="name"]').inputValue(), "Ada Student");
    assert.equal(await form.locator('input[type="email"]').inputValue(), TEST_EMAIL);
    await form.locator('button[type="submit"]').click();
    assert.equal(
      await form.locator('input[type="hidden"][name="university"]').getAttribute("value"),
      "final-international-university",
    );

    // 6. Session-aware Navbar switches to "Student Portal" on desktop (1440px) and mobile (375px)
    await page.goto(`${webOrigin}/`, { waitUntil: "networkidle" });
    await page.locator('[data-nav-account-cta="portal"]').waitFor({ state: "visible" });
    assert.equal(
      await page.locator('[data-nav-account-cta="portal"]').innerText(),
      "Student Portal",
    );

    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.locator('#mobile-navigation a[href="/portal"]').waitFor({ state: "visible" });
    assert.match(
      await page.locator('#mobile-navigation a[href="/portal"]').innerText(),
      /Student Portal/,
    );

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join("; ")}`);
    console.log(
      "Student account E2E passed (auth gate, localized copy, decoupled platform signup, email confirm, profile prefill, gated /application, session-aware Navbar).",
    );
  } finally {
    if (browser) await browser.close();
    await vite.close();
    await new Promise((resolve) => mock.server.close(resolve));
    for (const [k, v] of Object.entries(oldEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
