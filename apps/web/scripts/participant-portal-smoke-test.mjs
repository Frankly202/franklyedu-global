import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

const userId = "3d3ebd30-3f1e-4ab1-929f-44432f6600e3";
const sessionId = "a590aaf5-88b2-42de-9f1b-e70ea9405371";
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const accessToken = `${encode({ alg: "HS256" })}.${encode({ sub: userId, session_id: sessionId, exp: Math.floor(Date.now() / 1000) + 3600 })}.signature`;
const user = {
  id: userId,
  aud: "authenticated",
  role: "authenticated",
  email: "portal-participant@example.test",
  email_confirmed_at: "2026-12-01T18:00:00Z",
  app_metadata: { provider: "email" },
  user_metadata: {},
  identities: [{ id: userId, user_id: userId, provider: "email" }],
  created_at: "2026-12-01T18:00:00Z",
};
const providerSession = {
  access_token: accessToken,
  refresh_token: "fixture-portal-refresh-token",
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

async function assertNoOverflow(page, label) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    scrollWidth <= clientWidth + 1,
    `${label}: horizontal overflow (${scrollWidth} > ${clientWidth})`,
  );
}

async function run() {
  let emptyMode = true;
  const populatedReferrals = [
    {
      reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
      status: "enrolled",
      admissionConfirmationStatus: "confirmed",
      registrationConfirmationStatus: "confirmed",
      createdAt: "2026-11-15T10:00:00.000Z",
    },
    {
      reference: "FE-BBBBBBBBBBBBBBBBBBBBBBBB",
      status: "submitted",
      admissionConfirmationStatus: "unconfirmed",
      registrationConfirmationStatus: "unconfirmed",
      createdAt: "2026-11-28T14:30:00.000Z",
    },
  ];
  const populatedRewards = [
    {
      reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
      decision: "qualified",
      approvalStatus: "approved",
      amount: 170,
      currency: "EUR",
      createdAt: "2026-11-20T09:00:00.000Z",
      reviewedAt: "2026-11-21T11:00:00.000Z",
      payment: { amount: 170, currency: "EUR", paidAt: "2026-11-25T15:00:00.000Z" },
    },
  ];

  const mock = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    res.setHeader("content-type", "application/json");
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;

    if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
      if (body?.password !== "PortalPass123!") {
        res.writeHead(400).end(JSON.stringify({ error: "invalid_grant" }));
        return;
      }
      res.end(JSON.stringify(providerSession));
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
    if (url.pathname === "/participant/bootstrap") {
      res.end(JSON.stringify({ status: "ready" }));
      return;
    }
    if (url.pathname === "/participant/overview") {
      res.end(
        JSON.stringify({
          accountStatus: "verified",
          totalReferrals: emptyMode ? 0 : populatedReferrals.length,
          enrolledReferrals: emptyMode ? 0 : 1,
        }),
      );
      return;
    }
    if (url.pathname === "/participant/referral-link") {
      res.end(JSON.stringify({ referralCode: "ABCDEF0123456789ABCDEF0123456789" }));
      return;
    }
    if (url.pathname === "/participant/referrals") {
      if (req.method === "POST") {
        emptyMode = false;
        res.writeHead(201).end(
          JSON.stringify({
            reference: "FE-CCCCCCCCCCCCCCCCCCCCCCCC",
            status: "submitted",
            createdAt: "2026-12-01T18:00:00.000Z",
            reviewRequired: false,
          }),
        );
        return;
      }
      res.end(JSON.stringify({ referrals: emptyMode ? [] : populatedReferrals }));
      return;
    }
    if (url.pathname === "/participant/rewards") {
      res.end(JSON.stringify({ rewards: emptyMode ? [] : populatedRewards }));
      return;
    }
    if (url.pathname === "/participant/referral-submission-policy") {
      res.end(
        JSON.stringify({
          available: true,
          policyVersion: "2026-11-28-v1",
          noticeText: "Participant referral submission privacy notice.",
          consentText: "I confirm the student has agreed to be referred.",
        }),
      );
      return;
    }
    res.writeHead(404).end(JSON.stringify({ error: "not_found" }));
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
  const pageErrors = [];
  try {
    await server.listen();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Public /referrals page preserves the student hero image
    await page.goto(`${webOrigin}/referrals`, { waitUntil: "networkidle" });
    assert.equal(
      await page.locator('img[src="/background/referral-background.png"]').count(),
      1,
      "Public /referrals landing page must preserve the student hero image",
    );

    // 2. Unauthenticated participant routes redirect to /login
    for (const protectedPath of [
      "/participant",
      "/participant/referrals",
      "/participant/refer",
      "/participant/rewards",
      "/participant/account",
    ]) {
      await page.goto(`${webOrigin}${protectedPath}`, { waitUntil: "networkidle" });
      assert.equal(new URL(page.url()).pathname, "/login");
    }

    // 3. Sign in as participant -> lands on /participant Overview (empty state)
    await page.locator('input[name="email"]').fill("portal-participant@example.test");
    await page.locator('input[name="password"]').fill("PortalPass123!");
    await page.locator('button[type="submit"]').click();
    await page.waitForURL("**/participant", { timeout: 15_000 });
    await page.locator("[data-participant-workspace]").waitFor({ state: "visible" });

    // No student hero photograph or public footer on authenticated pages
    assert.equal(await page.locator('img[src="/background/referral-background.png"]').count(), 0);
    assert.equal(await page.locator("footer").count(), 0);
    await page.getByText("There are no referrals recorded for your account").waitFor();
    await assertNoOverflow(page, "1440px empty /participant");

    // 4. Desktop sidebar collapse/expand + persistence
    const sidebar = page.locator("[data-participant-sidebar]");
    assert.ok(await sidebar.getByText("FranklyEdu", { exact: true }).isVisible());
    assert.equal(await sidebar.getAttribute("data-collapsed"), "false");
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    assert.equal(await sidebar.getAttribute("data-collapsed"), "true");
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await sidebar.getAttribute("data-collapsed"), "true");
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    assert.equal(await sidebar.getAttribute("data-collapsed"), "false");

    // 5. Submit a referral through /participant/refer (switches mock to populated state)
    await sidebar.getByRole("link", { name: "Submit Referral", exact: true }).click();
    await page.waitForURL("**/participant/refer", { timeout: 15_000 });
    await page.locator('input[name="studentName"]').waitFor({ state: "visible" });
    await page.locator('input[name="studentName"]').fill("Jane Student");
    await page.locator('input[name="studentEmail"]').fill("jane.student@example.test");
    await page.locator('input[name="consentAccepted"]').check();
    await page.locator('button[type="submit"]').click();
    await page.locator("[data-referral-submission-success]").waitFor({ state: "visible" });
    await page.getByText("FE-CCCCCCCCCCCCCCCCCCCCCCCC").waitFor({ state: "visible" });

    // 6. Navigate all dedicated routes with populated data + test search/filters & Back/Forward
    await sidebar.getByRole("link", { name: "My Referrals", exact: true }).click();
    await page.waitForURL("**/participant/referrals", { timeout: 15_000 });
    await page.reload({ waitUntil: "networkidle" });
    await page
      .locator("table")
      .getByText("FE-AAAAAAAAAAAAAAAAAAAAAAAA")
      .waitFor({ state: "visible" });
    await page.getByLabel("Search referrals by reference").fill("BBBB");
    await page
      .locator("table")
      .getByText("FE-BBBBBBBBBBBBBBBBBBBBBBBB")
      .waitFor({ state: "visible" });
    await page.getByLabel("Search referrals by reference").fill("");
    await assertNoOverflow(page, "1440px /participant/referrals");

    await sidebar.getByRole("link", { name: "Rewards", exact: true }).click();
    await page.waitForURL("**/participant/rewards", { timeout: 15_000 });
    await page.locator("table").getByText("€170.00", { exact: true }).waitFor({ state: "visible" });
    await assertNoOverflow(page, "1440px /participant/rewards");

    await sidebar.getByRole("link", { name: "Account & Privacy", exact: true }).click();
    await page.waitForURL("**/participant/account", { timeout: 15_000 });
    await page
      .getByText("ABCDEF0123456789ABCDEF0123456789", { exact: true })
      .waitFor({ state: "visible" });
    await assertNoOverflow(page, "1440px /participant/account");

    // Browser back & forward navigation
    await page.goBack({ waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/participant/rewards");
    await page.goForward({ waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/participant/account");

    // 7. Responsive checks at 1024px, 768px, and 375px (mobile drawer)
    for (const [width, height] of [
      [1024, 900],
      [768, 1024],
    ]) {
      await page.setViewportSize({ width, height });
      for (const routePath of [
        "/participant",
        "/participant/referrals",
        "/participant/refer",
        "/participant/rewards",
        "/participant/account",
      ]) {
        await page.goto(`${webOrigin}${routePath}`, { waitUntil: "networkidle" });
        await assertNoOverflow(page, `${width}px ${routePath}`);
      }
    }

    // Mobile 375px drawer open, Escape close, and navigation
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${webOrigin}/participant`, { waitUntil: "networkidle" });
    await assertNoOverflow(page, "375px /participant");
    const openMenu = page.getByRole("button", { name: "Open participant navigation" });
    await openMenu.waitFor({ state: "visible" });
    await openMenu.click();
    const drawer = page.locator("dialog[open]").first();
    await drawer.waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden" });

    await openMenu.click();
    await drawer.waitFor({ state: "visible" });
    await drawer.getByRole("link", { name: "Rewards", exact: true }).click();
    await page.waitForURL("**/participant/rewards", { timeout: 15_000 });
    await drawer.waitFor({ state: "hidden" });
    await assertNoOverflow(page, "375px /participant/rewards");

    // 8. Strict participant / admin isolation
    await page.goto(`${webOrigin}/admin`, { waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/admin/login");

    // 9. Logout clears session
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${webOrigin}/participant`, { waitUntil: "networkidle" });
    await sidebar.getByRole("button", { name: /sign out|log out/i }).click();
    await page.waitForURL("**/login", { timeout: 15_000 });
    await page.goto(`${webOrigin}/participant`, { waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/login");

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join("; ")}`);
    console.log(
      "Participant portal multi-route SaaS smoke tests passed at 375, 768, 1024, and 1440px.",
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
