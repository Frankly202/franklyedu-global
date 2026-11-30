import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

async function getAvailablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Cannot allocate a local port.");
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return address.port;
}

const port = await getAvailablePort();
const origin = `http://127.0.0.1:${port}`;
const server = await createViteServer({
  configFile: "./vite.config.ts",
  envDir: false,
  server: { host: "127.0.0.1", port, strictPort: true },
  plugins: [
    {
      name: "participant-dashboard-test-fixture",
      resolveId(id) {
        return id === "virtual:participant-dashboard-test" ? "\0participant-dashboard-test" : null;
      },
      load(id) {
        if (id !== "\0participant-dashboard-test") return null;
        return `
        import { createElement } from "react";
        import { createRoot } from "react-dom/client";
        import { createRootRoute, createRoute, createRouter, createMemoryHistory, RouterProvider, Outlet }
          from "@tanstack/react-router";
        import { LocaleProvider } from "/src/lib/locale.tsx";
        import { Footer } from "/src/components/site/Footer.tsx";
        import { ParticipantDashboardView, ParticipantDashboardLive } from "/src/routes/participant.tsx";
        const state = {
          accountStatus: "verified", totalReferrals: 5, enrolledReferrals: 2,
          referralCode: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
          referrals: [{ reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA", status: "enrolled",
            admissionConfirmationStatus: "confirmed",
            registrationConfirmationStatus: "unconfirmed",
            createdAt: "2026-01-01T00:00:00.000Z" }],
          rewards: [{ reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA", decision: "qualified", approvalStatus: "approved", amount: 170,
            currency: "EUR", createdAt: "2026-01-02T00:00:00.000Z",
            reviewedAt: "2026-01-03T00:00:00.000Z", payment: null }]
        };
        const control = { calls: 0, aborted: 0, signedOut: false, ignoreAbort: false, pending: [] };
        window.participantDashboardTest = control;
        const load = (signal) => {
          control.calls++;
          return new Promise((resolve, reject) => {
            control.pending.push({ resolve, reject });
            signal.addEventListener("abort", () => {
              control.aborted++;
              if (!control.ignoreAbort) reject(new DOMException("Aborted", "AbortError"));
            }, { once: true });
          });
        };
        const onSignedOut = () => { control.signedOut = true; };
        const polling = window.location.search.includes("polling=1");
        const retrying = window.location.search.includes("retry=1");
        const layout = window.location.search.includes("layout=1");
        const live = polling || retrying;
        const root = createRootRoute({ component: () => createElement("div", null,
          createElement(Outlet), layout ? createElement(Footer) : null) });
        const route = createRoute({ getParentRoute: () => root, path: "/participant",
          component: () => live
            ? createElement(ParticipantDashboardLive, {
                initialState: retrying ? "unavailable" : state, load, onSignedOut,
                ...(layout ? { onLogout: () => {} } : {})
              })
            : createElement(ParticipantDashboardView, { state }) });
        const router = createRouter({ routeTree: root.addChildren([route]),
          history: createMemoryHistory({ initialEntries: ["/participant"] }) });
        await router.load();
        const app = createRoot(document.getElementById("root"));
        control.unmount = () => app.unmount();
        app.render(createElement(LocaleProvider, null, createElement(RouterProvider, { router })));
        `;
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      await route.abort();
      return;
    }
    if (url.pathname !== "/participant-dashboard-test") {
      await route.continue();
      return;
    }
    await route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html><head><link rel="stylesheet" href="/src/styles.css">
      <script type="module">
        import RefreshRuntime from "/@react-refresh";
        RefreshRuntime.injectIntoGlobalHook(window);
        window.$RefreshReg$ = () => {};
        window.$RefreshSig$ = () => (type) => type;
        window.__vite_plugin_react_preamble_installed__ = true;
      </script></head>
      <body><main id="root"></main><script type="module"
        src="/@id/__x00__participant-dashboard-test"></script></body></html>`,
    });
  });

  for (const width of [375, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${origin}/participant-dashboard-test`, { waitUntil: "networkidle" });
    try {
      await page.locator("[data-participant-metrics]").waitFor({ timeout: 10000 });
    } catch (error) {
      throw new Error(`Dashboard fixture failed to render: ${errors.join("; ")}`, { cause: error });
    }
    assert.equal(await page.locator("[data-participant-metrics] article").count(), 6);
    assert.equal(
      await page.locator("[data-participant-metrics] article").nth(0).locator("p").innerText(),
      "5",
    );
    assert.equal(
      await page.locator("[data-participant-metrics] article").nth(1).locator("p").innerText(),
      "2",
    );
    assert.equal(
      await page.locator("[data-participant-metrics] article").nth(2).locator("p").innerText(),
      "Unavailable",
    );
    assert.ok(await page.getByText("Member verification status unavailable").isVisible());
    assert.equal(await page.getByText("Verified Member").count(), 0);
    assert.ok(
      await page
        .getByText("The complete activity history is not available yet.", { exact: false })
        .isVisible(),
    );
    assert.ok(
      await page.locator("[data-participant-activity]").getByText("Referral recorded").isVisible(),
    );
    assert.ok(
      await page
        .locator("[data-participant-referrals]")
        .getByText("FE-AAAAAAAAAAAAAAAAAAAAAAAA")
        .isVisible(),
    );
    assert.ok(
      await page
        .locator("[data-participant-referrals]")
        .getByText("University admission confirmation")
        .isVisible(),
    );
    assert.ok(
      await page
        .locator("[data-participant-referrals]")
        .getByText("Not confirmed", { exact: true })
        .isVisible(),
    );
    assert.ok(await page.locator("[data-participant-rewards]").getByText("€170.00").isVisible());
    assert.ok(
      await page
        .locator("[data-participant-rewards]")
        .getByText("Approved", { exact: true })
        .isVisible(),
    );
    assert.ok(
      await page
        .locator("[data-participant-rewards]")
        .getByText("No payment record exists.")
        .isVisible(),
    );
    assert.ok(await page.locator("[data-participant-referral-submission] a").isVisible());
    assert.ok(await page.locator("[data-participant-referral-link] a").isVisible());
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
      `Participant dashboard overflows at ${width}px.`,
    );
    const image = page.locator('svg image[href="/background/referral-background.png"]');
    assert.equal(await image.count(), 1);
    assert.equal(await image.locator("..").getAttribute("viewBox"), "0 112 690 303");
  }
  await page.setViewportSize({ width: 375, height: 900 });
  for (const [locale, verification] of [
    ["tr", "Üye doğrulama durumu kullanılamıyor"],
    ["fr", "Statut de vérification du membre indisponible"],
    ["sw", "Hali ya uthibitisho wa mwanachama haipatikani"],
  ]) {
    await page.evaluate((value) => localStorage.setItem("frankedu_locale", value), locale);
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText(verification, { exact: true }).waitFor();
    assert.equal(await page.locator("[data-participant-metrics] article").count(), 6);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
      `Participant dashboard overflows in ${locale}.`,
    );
  }
  await page.evaluate(() => localStorage.setItem("frankedu_locale", "en"));
  for (const width of [375, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${origin}/participant-dashboard-test?retry=1&layout=1`, {
      waitUntil: "networkidle",
    });
    await page.getByRole("button", { name: "Try again" }).click();
    await page.locator("[data-participant-dashboard-loading]").waitFor();
    await page.waitForFunction(() => window.participantDashboardTest.calls === 1);
    const loadingFooterTop = await page.locator("footer").evaluate((element) => element.offsetTop);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
      `Loading dashboard overflows at ${width}px.`,
    );
    const screenshotDir = process.env["REFERRAL_SCREENSHOT_DIR"];
    if (screenshotDir) {
      mkdirSync(screenshotDir, { recursive: true });
      await page.screenshot({
        path: resolve(screenshotDir, `dashboard-loading-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
    await page.evaluate(() => {
      window.participantDashboardTest.pending[0].resolve({
        accountStatus: "verified",
        totalReferrals: 0,
        enrolledReferrals: 0,
        referralCode: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        referrals: [],
        rewards: [],
      });
    });
    await page.locator("[data-participant-metrics]").waitFor();
    const loadedFooterTop = await page.locator("footer").evaluate((element) => element.offsetTop);
    const shift = Math.abs(loadingFooterTop - loadedFooterTop);
    console.log(`Empty dashboard footer difference at ${width}px: ${Math.round(shift)}px.`);
    assert.ok(shift <= 64, `Empty dashboard footer shifts ${Math.round(shift)}px at ${width}px.`);
    if (screenshotDir) {
      await page.screenshot({
        path: resolve(screenshotDir, `dashboard-loaded-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
  }
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(`${origin}/participant-dashboard-test?retry=1`, { waitUntil: "networkidle" });
  await page.getByRole("alert").waitFor();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.locator("[data-participant-dashboard-loading]").waitFor();
  await page.waitForFunction(() => window.participantDashboardTest.calls === 1);
  assert.equal(await page.locator("[data-participant-metrics]").count(), 0);
  await page.evaluate(() => {
    window.participantDashboardTest.pending[0].resolve({
      accountStatus: "verified",
      totalReferrals: 9,
      enrolledReferrals: 3,
      referralCode: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      referrals: [],
      rewards: [],
    });
  });
  await page.locator("[data-participant-metrics]").waitFor();
  assert.equal(
    await page.locator("[data-participant-metrics] article").first().locator("p").innerText(),
    "9",
  );
  await page.goto(`${origin}/participant-dashboard-test`, { waitUntil: "networkidle" });
  await page.locator("[data-participant-metrics]").waitFor();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  const referralUrl = await page.locator("[data-participant-referral-link] a").getAttribute("href");
  assert.ok(referralUrl);
  const referralLinkBounds = await page.locator("[data-participant-referral-link] a").boundingBox();
  const copyButtonBounds = await page.locator("[data-copy-referral-link]").boundingBox();
  assert.ok(
    referralLinkBounds &&
      copyButtonBounds &&
      Math.abs(referralLinkBounds.y - copyButtonBounds.y) < 2,
    "The copy action should sit beside the referral URL on a narrow mobile viewport.",
  );
  await page.locator("[data-copy-referral-link]").click();
  await page.locator("[data-referral-copy-status]").waitFor();
  assert.equal(
    await page.locator("[data-referral-copy-status]").innerText(),
    "Referral link copied.",
  );
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), referralUrl);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("Synthetic clipboard denial");
        },
      },
    });
  });
  await page.locator("[data-copy-referral-link]").click();
  assert.equal(
    await page.locator("[data-referral-copy-status]").innerText(),
    "Could not copy the link. Select and copy it above.",
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  );

  const pollingPage = await browser.newPage();
  pollingPage.on("pageerror", (error) => errors.push(error.message));
  await pollingPage.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) await route.abort();
    else if (url.pathname === "/participant-dashboard-test") {
      await route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><html><head><link rel="stylesheet" href="/src/styles.css">
        <script type="module">
          import RefreshRuntime from "/@react-refresh";
          RefreshRuntime.injectIntoGlobalHook(window);
          window.$RefreshReg$ = () => {};
          window.$RefreshSig$ = () => (type) => type;
          window.__vite_plugin_react_preamble_installed__ = true;
        </script></head><body><main id="root"></main><script type="module"
          src="/@id/__x00__participant-dashboard-test"></script></body></html>`,
      });
    } else await route.continue();
  });
  await pollingPage.clock.install();
  await pollingPage.goto(`${origin}/participant-dashboard-test?polling=1`, {
    waitUntil: "networkidle",
  });
  await pollingPage.locator("[data-participant-metrics]").waitFor();
  const setVisibility = (value) =>
    pollingPage.evaluate((visibility) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: visibility });
      document.dispatchEvent(new Event("visibilitychange"));
    }, value);
  for (let i = 0; i < 4; i++) {
    await setVisibility("hidden");
    await setVisibility("visible");
  }
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 0);
  assert.equal(await pollingPage.locator("[data-participant-metrics]").count(), 0);
  assert.equal(await pollingPage.locator("[data-participant-dashboard-loading]").count(), 1);
  assert.ok(
    await pollingPage.locator("[data-participant-dashboard-loading] .animate-pulse").count(),
  );
  await pollingPage.clock.fastForward(50_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 0);
  await pollingPage.clock.fastForward(10_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 1);
  await pollingPage.clock.fastForward(60_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 1);
  await setVisibility("hidden");
  await pollingPage.waitForFunction(() => window.participantDashboardTest.aborted === 1);
  await pollingPage.clock.fastForward(120_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 1);
  await setVisibility("visible");
  await pollingPage.waitForFunction(() => window.participantDashboardTest.calls === 2);
  assert.equal(await pollingPage.locator("[data-participant-metrics]").count(), 0);
  await pollingPage.evaluate(() => {
    window.participantDashboardTest.pending[1].resolve({
      accountStatus: "verified",
      totalReferrals: 6,
      enrolledReferrals: 2,
      referralCode: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      referrals: [],
      rewards: [],
    });
  });
  await pollingPage.locator("[data-participant-metrics]").waitFor();
  assert.equal(
    await pollingPage
      .locator("[data-participant-metrics] article")
      .first()
      .locator("p")
      .innerText(),
    "6",
  );
  await pollingPage.clock.fastForward(60_000);
  await pollingPage.evaluate(() =>
    window.participantDashboardTest.pending[2].resolve("unavailable"),
  );
  await pollingPage.getByRole("alert").waitFor();
  assert.equal(await pollingPage.locator("[data-participant-metrics]").count(), 0);
  for (let i = 0; i < 3; i++) {
    await setVisibility("hidden");
    await setVisibility("visible");
  }
  await pollingPage.clock.fastForward(110_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 3);
  await pollingPage.clock.fastForward(10_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 4);
  await pollingPage.evaluate(() =>
    window.participantDashboardTest.pending[3].resolve("unavailable"),
  );
  await pollingPage.getByRole("alert").waitFor();
  await pollingPage.clock.fastForward(230_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 4);
  await pollingPage.clock.fastForward(10_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 5);
  await pollingPage.evaluate(() => {
    window.participantDashboardTest.pending[4].resolve({
      accountStatus: "verified",
      totalReferrals: 7,
      enrolledReferrals: 2,
      referralCode: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      referrals: [],
      rewards: [],
    });
  });
  await pollingPage.locator("[data-participant-metrics]").waitFor();
  assert.equal(
    await pollingPage
      .locator("[data-participant-metrics] article")
      .first()
      .locator("p")
      .innerText(),
    "7",
  );
  await pollingPage.clock.fastForward(60_000);
  await pollingPage.evaluate(() =>
    window.participantDashboardTest.pending[5].reject(new Error("Fixture transport failure")),
  );
  await pollingPage.getByRole("alert").waitFor();
  assert.equal(await pollingPage.locator("[data-participant-metrics]").count(), 0);
  await pollingPage.clock.fastForward(120_000);
  await pollingPage.evaluate(() =>
    window.participantDashboardTest.pending[6].resolve("signed-out"),
  );
  await pollingPage.waitForFunction(() => window.participantDashboardTest.signedOut);
  assert.equal(await pollingPage.locator("[data-participant-metrics]").count(), 0);
  await pollingPage.getByText("Your session has ended. Log in again to continue.").waitFor();
  await pollingPage.clock.fastForward(120_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 7);
  await pollingPage.reload({ waitUntil: "networkidle" });
  await pollingPage.locator("[data-participant-metrics]").waitFor();
  await pollingPage.clock.fastForward(60_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 1);
  await pollingPage.clock.fastForward(90_000);
  await pollingPage.getByRole("alert").waitFor();
  await pollingPage.waitForFunction(() => window.participantDashboardTest.aborted === 1);
  await pollingPage.clock.fastForward(120_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 2);
  await pollingPage.evaluate(() => window.participantDashboardTest.unmount());
  await pollingPage.waitForFunction(() => window.participantDashboardTest.aborted === 2);
  await pollingPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await pollingPage.clock.fastForward(120_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 2);
  await pollingPage.reload({ waitUntil: "networkidle" });
  await pollingPage.locator("[data-participant-metrics]").waitFor();
  await pollingPage.evaluate(() => {
    window.participantDashboardTest.ignoreAbort = true;
  });
  await pollingPage.clock.fastForward(60_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 1);
  await setVisibility("hidden");
  await setVisibility("visible");
  await pollingPage.clock.fastForward(60_000);
  assert.equal(await pollingPage.evaluate(() => window.participantDashboardTest.calls), 1);
  await pollingPage.evaluate(() => {
    window.participantDashboardTest.pending[0].resolve({
      accountStatus: "verified",
      totalReferrals: 99,
      enrolledReferrals: 0,
      referralCode: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      referrals: [],
      rewards: [],
    });
  });
  await pollingPage.waitForFunction(() => window.participantDashboardTest.calls === 2);
  assert.equal(await pollingPage.locator("[data-participant-metrics]").count(), 0);
  await pollingPage.evaluate(() =>
    window.participantDashboardTest.pending[1].resolve("signed-out"),
  );
  await pollingPage.waitForFunction(() => window.participantDashboardTest.signedOut);
  await pollingPage.close();
  assert.deepEqual(errors, []);
  console.log("Participant dashboard browser smoke: passed at 375, 390, 768, 1024 and 1440px.");
} finally {
  await browser?.close();
  await server.close();
}
