import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

const TEST_USER_ID = "55555555-5555-4555-8555-555555555555";
const TEST_EMAIL = "portal.student@example.test";
const TEST_PASSWORD = "PortalPassword123!";
const TEST_ACCESS_TOKEN = "mock-portal-student-token";
const TEST_REFRESH_TOKEN = "mock-portal-student-refresh";
const SESSION_CURRENT = "e1111111-1111-4111-8111-111111111111";
const SESSION_OTHER_1 = "e2222222-2222-4222-8222-222222222222";
const SESSION_OTHER_2 = "e3333333-3333-4333-8333-333333333333";

function createMockBackend() {
  let profile = {
    userId: TEST_USER_ID,
    fullName: "Ada Student",
    phone: "+905551112233",
    nationality: "Nigeria",
    preferredLocale: "en",
    accountStatus: "active",
    createdAt: "2026-12-06T00:00:00.000Z",
    updatedAt: "2026-12-06T00:00:00.000Z",
  };
  let referralEnrolled = false;
  let profilePatchCount = 0;
  let sessions = [
    {
      sessionId: SESSION_CURRENT,
      createdAt: "2026-12-07T10:00:00.000Z",
      updatedAt: "2026-12-07T11:00:00.000Z",
      notAfter: "2026-12-14T10:00:00.000Z",
      userAgent: "Mozilla/5.0 Chrome Desktop",
      isCurrent: true,
    },
    {
      sessionId: SESSION_OTHER_1,
      createdAt: "2026-12-06T09:00:00.000Z",
      updatedAt: "2026-12-06T10:00:00.000Z",
      notAfter: "2026-12-13T09:00:00.000Z",
      userAgent: "Mozilla/5.0 Safari iPhone",
      isCurrent: false,
    },
    {
      sessionId: SESSION_OTHER_2,
      createdAt: "2026-12-05T08:00:00.000Z",
      updatedAt: "2026-12-05T09:00:00.000Z",
      notAfter: "2026-12-12T08:00:00.000Z",
      userAgent: "Mozilla/5.0 Firefox Tablet",
      isCurrent: false,
    },
  ];
  const applications = [
    {
      id: "app-portal-1",
      reference: "FE-APP-20261207-ABC123",
      destinationSlug: "northern-cyprus",
      universitySlug: "eastern-mediterranean-university",
      courseSlug: null,
      universityName: "Eastern Mediterranean University",
      courseTitle: "Computer Engineering",
      studyLevel: "bachelors",
      intake: "January 2027",
      status: "under_review",
      advisorNote: "Admissions team is reviewing your transcript.",
      locale: "en",
      createdAt: "2026-12-07T08:00:00.000Z",
      updatedAt: "2026-12-07T09:00:00.000Z",
    },
  ];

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
      email_confirmed_at: "2026-12-06T00:00:00.000Z",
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
        res.writeHead(status, {
          "content-type": "application/json",
          "cache-control": "no-store",
        });
        res.end(JSON.stringify(body));
      };
      const isAuthed = req.headers.authorization === `Bearer ${TEST_ACCESS_TOKEN}`;

      if (req.method === "POST" && url.pathname === "/auth/v1/token") {
        return json(200, sessionPayload());
      }
      if (req.method === "GET" && url.pathname === "/auth/v1/user") {
        return isAuthed ? json(200, sessionPayload().user) : json(401, { msg: "Unauthorized" });
      }
      if (req.method === "POST" && url.pathname === "/auth/v1/logout") {
        return json(204, {});
      }
      if (req.method === "GET" && url.pathname === "/auth/session") {
        return isAuthed
          ? json(200, { authenticated: true, userId: TEST_USER_ID })
          : json(401, { error: "Authentication required." });
      }

      if (req.method === "GET" && url.pathname === "/account/profile") {
        return isAuthed ? json(200, { profile }) : json(401, { error: "Unauthorized" });
      }
      if (req.method === "PATCH" && url.pathname === "/account/profile") {
        if (!isAuthed) return json(401, { error: "Unauthorized" });
        profilePatchCount += 1;
        const body = rawBody ? JSON.parse(rawBody) : {};
        profile = {
          ...profile,
          fullName: body.fullName ?? null,
          phone: body.phone ?? null,
          nationality: body.nationality ?? null,
          preferredLocale: body.preferredLocale ?? "en",
          updatedAt: "2026-12-07T12:00:00.000Z",
        };
        setTimeout(() => json(200, { profile }), 600);
        return;
      }

      if (req.method === "GET" && url.pathname === "/account/applications") {
        return isAuthed ? json(200, { applications }) : json(401, { error: "Unauthorized" });
      }

      if (req.method === "GET" && url.pathname === "/account/sessions") {
        return isAuthed ? json(200, { sessions }) : json(401, { error: "Unauthorized" });
      }
      if (req.method === "POST" && url.pathname === "/account/sessions/revoke-others") {
        if (!isAuthed) return json(401, { error: "Unauthorized" });
        const before = sessions.length;
        sessions = sessions.filter((s) => s.isCurrent);
        return json(200, { revokedCount: before - sessions.length });
      }
      if (req.method === "DELETE" && url.pathname.startsWith("/account/sessions/")) {
        if (!isAuthed) return json(401, { error: "Unauthorized" });
        const id = url.pathname.slice("/account/sessions/".length);
        const before = sessions.length;
        sessions = sessions.filter((s) => s.sessionId !== id);
        if (sessions.length === before) return json(404, { error: "Session not found." });
        return json(200, { revoked: true });
      }

      // Referral Programme endpoints
      if (req.method === "GET" && url.pathname === "/participant/registration-policy") {
        return json(200, {
          available: true,
          policyVersion: "referral-v1.0",
          noticeText: "Referral programme privacy notice for student portal opt-in.",
          consentText: "I agree to join the FranklyEdu Global Student Referral Programme.",
        });
      }
      if (req.method === "POST" && url.pathname === "/participant/registration-consent") {
        if (!isAuthed) return json(401, { error: "Unauthorized" });
        referralEnrolled = true;
        return json(200, { status: "ready" });
      }
      if (req.method === "POST" && url.pathname === "/participant/bootstrap") {
        if (!isAuthed) return json(401, { error: "Unauthorized" });
        return referralEnrolled
          ? json(200, { status: "ready" })
          : json(409, { error: "registration_required" });
      }
      if (req.method === "GET" && url.pathname === "/participant/overview") {
        if (!isAuthed) return json(401, { error: "Unauthorized" });
        return json(200, {
          accountStatus: "verified",
          totalReferrals: 0,
          enrolledReferrals: 0,
        });
      }
      if (req.method === "GET" && url.pathname === "/participant/referral-link") {
        if (!isAuthed) return json(401, { error: "Unauthorized" });
        return json(200, { referralCode: "ABCDEF0123456789ABCDEF0123456789" });
      }
      if (req.method === "GET" && url.pathname === "/participant/referrals") {
        return isAuthed ? json(200, { referrals: [] }) : json(401, { error: "Unauthorized" });
      }
      if (req.method === "GET" && url.pathname === "/participant/rewards") {
        return isAuthed ? json(200, { rewards: [] }) : json(401, { error: "Unauthorized" });
      }

      return json(404, { error: "Not found" });
    });
  });

  return {
    server,
    state: () => ({
      profile,
      profilePatchCount,
      referralEnrolled,
      sessionsCount: sessions.length,
    }),
  };
}

async function run() {
  const mock = createMockBackend();
  await new Promise((resolve) => mock.server.listen(0, "127.0.0.1", resolve));
  const mockOrigin = `http://127.0.0.1:${mock.server.address().port}`;

  process.env.SUPABASE_URL = mockOrigin;
  process.env.SUPABASE_ANON_KEY = "mock-anon-key";
  process.env.REFERRAL_API_ORIGIN = mockOrigin;
  process.env.VITE_API_ORIGIN = mockOrigin;

  const vite = await createViteServer({
    root: process.cwd(),
    server: { port: 0, host: "127.0.0.1" },
    logLevel: "error",
  });
  await vite.listen();
  const baseUrl = `http://127.0.0.1:${vite.httpServer.address().port}`;

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  try {
    // 1. Unauthenticated /portal routes redirect to /login?next=...
    for (const protectedRoute of [
      "/portal",
      "/portal/profile",
      "/portal/account",
      "/portal/referrals",
    ]) {
      await page.goto(`${baseUrl}${protectedRoute}`, { waitUntil: "networkidle" });
      assert.equal(new URL(page.url()).pathname, "/login");
    }

    // 2. Direct /login (no ?next) -> lands on /portal overview inside unified StudentPortalShell
    await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
    await page.fill('input[type="email"]', TEST_EMAIL);
    await page.fill('input[type="password"]', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL((u) => u.pathname === "/portal", { timeout: 15_000 });
    await page.waitForSelector("[data-student-portal-workspace]");
    await page.waitForSelector("[data-portal-overview]");
    assert.ok(
      await page
        .locator("[data-student-portal-sidebar]")
        .getByText("FranklyEdu", { exact: true })
        .isVisible(),
    );
    assert.equal(await page.locator("footer").count(), 0, "Portal shell must hide public footer");

    // 2a. Already-authenticated /login CTA points to /portal, and non-enrolled /participant redirects to /portal/referrals
    await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
    const signedInCtaHref = await page.getAttribute("[data-login-portal-cta]", "href");
    assert.equal(signedInCtaHref, "/portal", "Signed-in /login CTA must link to /portal");

    await page.goto(`${baseUrl}/participant`, { waitUntil: "networkidle" });
    assert.equal(
      new URL(page.url()).pathname,
      "/portal/referrals",
      "Non-enrolled signed-in student visiting /participant must redirect to /portal/referrals",
    );

    // 2b. Verify public homepage -> Student Portal navigation works cleanly
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    const portalCta = page.locator('[data-nav-account-cta="portal"]');
    await portalCta.waitFor({ state: "visible", timeout: 10_000 });
    await portalCta.click();
    await page.waitForURL((u) => u.pathname === "/portal", { timeout: 15_000 });
    await page.waitForSelector("[data-portal-overview]");

    // 3. Edit Profile (/portal/profile): permanently read-only email, searchable nationality dropdown, duplicate-save guard
    await page
      .locator("[data-student-portal-sidebar]")
      .getByRole("link", { name: "Profile" })
      .click();
    await page.waitForURL((u) => u.pathname === "/portal/profile", { timeout: 10_000 });
    const emailInput = page.locator("[data-profile-email]");
    assert.equal(await emailInput.getAttribute("aria-readonly"), "true");
    assert.ok((await emailInput.getAttribute("readonly")) !== null, "Email must be readonly");

    await page.fill('input[name="fullName"]', "Ada Updated");
    const natCombo = page.locator('[data-searchable-select="nationality"] input[role="combobox"]');
    await natCombo.click();
    await natCombo.fill("Ghana");
    await page
      .locator('[data-searchable-select="nationality"] [role="option"]')
      .filter({ hasText: /^Ghana$/ })
      .first()
      .click();

    // Rapid double-click must disable button immediately and only trigger 1 PATCH request
    const saveBtn = page.locator("[data-profile-save-btn]");
    await saveBtn.click();
    assert.equal(await saveBtn.isDisabled(), true, "Save button must be disabled while saving");
    assert.equal(await saveBtn.getAttribute("aria-busy"), "true");
    await page.evaluate(() => {
      const btn = document.querySelector("[data-profile-save-btn]");
      btn?.click();
      btn?.closest("form")?.requestSubmit();
    });
    await page.waitForSelector("[data-profile-saved]", { timeout: 10_000 });
    assert.equal(await saveBtn.isDisabled(), false, "Save button must re-enable after save");
    assert.equal(mock.state().profilePatchCount, 1, "Double-click must not send duplicate PATCH");
    assert.equal(mock.state().profile.fullName, "Ada Updated");
    assert.equal(mock.state().profile.nationality, "Ghana");

    // 4. Referral Programme opt-in from /portal/referrals
    await page
      .locator("[data-student-portal-sidebar]")
      .getByRole("link", { name: "Referral Programme" })
      .click();
    await page.waitForURL((u) => u.pathname === "/portal/referrals", { timeout: 10_000 });
    await page.waitForSelector("[data-portal-referral-optin]", { timeout: 10_000 });
    await page.check('input[name="referralOptInConsent"]');
    await page.click("[data-portal-referral-optin-btn]");
    await page.waitForSelector("[data-portal-referrals-enrolled]", { timeout: 10_000 });
    const code = (await page.textContent("[data-portal-referral-code]"))?.trim();
    assert.equal(code, "ABCDEF0123456789ABCDEF0123456789");
    assert.equal(mock.state().referralEnrolled, true);

    // 4b. Enrolled referral participant retains /participant access with "Back to Student Portal" link
    await page.goto(`${baseUrl}/participant`, { waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/participant");
    const backToPortal = page.locator("[data-back-to-student-portal]");
    await backToPortal.waitFor({ state: "visible", timeout: 10_000 });
    await backToPortal.click();
    await page.waitForURL((u) => u.pathname === "/portal", { timeout: 10_000 });

    // 5. Account & Security: inspect & revoke sessions (/portal/account)
    await page
      .locator("[data-student-portal-sidebar]")
      .getByRole("link", { name: "Account & Security" })
      .click();
    await page.waitForURL((u) => u.pathname === "/portal/account", { timeout: 10_000 });
    await page.waitForSelector(`[data-session-row="${SESSION_OTHER_1}"]`);
    await page.click(`[data-revoke-session-btn="${SESSION_OTHER_1}"]`);
    await page.waitForSelector("[data-sessions-notice]", { timeout: 10_000 });
    assert.equal(await page.locator(`[data-session-row="${SESSION_OTHER_1}"]`).count(), 0);
    assert.equal(mock.state().sessionsCount, 2);

    // Revoke remaining other devices
    await page.click("[data-revoke-other-sessions-btn]");
    await page.waitForFunction(
      (id) => !document.querySelector(`[data-session-row="${id}"]`),
      SESSION_OTHER_2,
    );
    assert.equal(mock.state().sessionsCount, 1);

    // 6. Responsive zero-overflow across 320, 375, 768, 1024, 1440px
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      for (const routePath of [
        "/portal",
        "/portal/applications",
        "/portal/referrals",
        "/portal/profile",
        "/portal/account",
      ]) {
        await page.goto(`${baseUrl}${routePath}`, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        assert.ok(
          overflow <= 1,
          `Horizontal overflow of ${overflow}px on ${routePath} at ${width}px`,
        );
      }
    }

    // Mobile drawer open & Escape close at 375px
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${baseUrl}/portal`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Open student portal navigation" }).click();
    const drawer = page.locator("dialog[open]").first();
    await drawer.waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden" });

    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join("; ")}`);
    console.log(
      "PASS: unified student portal E2E (auth guards, overview, profile save, referral opt-in, session revocation, mobile drawer, 320-1440px overflow)",
    );
  } finally {
    await browser.close();
    await vite.close();
    await new Promise((resolve) => mock.server.close(resolve));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
