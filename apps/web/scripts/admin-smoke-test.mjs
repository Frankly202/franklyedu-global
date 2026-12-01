import assert from "node:assert/strict";
import { createServer } from "node:net";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

async function getAvailablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Could not allocate a local port for the admin smoke test.");
  }
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return address.port;
}

async function run() {
  process.env.ADMIN_READ_LOCAL_ENABLED = "false";
  const port = await getAvailablePort();
  const server = await createViteServer({
    configFile: "./vite.config.ts",
    envDir: false,
    server: { host: "127.0.0.1", port, strictPort: true },
  });
  let browser;
  const browserErrors = [];
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await server.listen();
    browser = await chromium.launch({ headless: true });

    for (const width of [375, 768, 1024, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.on("pageerror", (error) => browserErrors.push(error.message));

      // 1. Overview page (/admin) — Overview ONLY, no marketing hero or public nav
      const workspaceResponse = await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      assert.match(workspaceResponse.headers()["cache-control"], /no-store/);
      assert.equal(workspaceResponse.headers()["set-cookie"], undefined);
      await page.getByRole("heading", { name: "Programme Overview", exact: true }).waitFor();
      for (const title of [
        "Registered Referrers",
        "Referred Students",
        "Pending Referrals",
        "Successful Registrations",
        "Total Rewards Paid",
        "Outstanding Rewards",
      ]) {
        await page.getByText(title, { exact: true }).first().waitFor();
      }
      await page.getByRole("heading", { name: "Recent Activity", exact: true }).waitFor();
      assert.equal(await page.locator("[data-admin-shell]").count(), 1);
      assert.equal(await page.locator("a[href='/courses']").count(), 0);
      assert.equal(await page.locator("a[href='/']").count(), 0);
      assert.equal(await page.locator("footer").count(), 0);
      assert.equal((await page.content()).includes("referral-students.png"), false);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `Admin overview must fit a ${width}px viewport.`,
      );

      // 2. Sidebar collapse/expand on tablet/desktop (>= 768px) or native modal drawer on mobile (< 768px)
      const menuButton = page.getByRole("button", { name: "Open workspace navigation" });
      if (width < 768) {
        await menuButton.waitFor({ state: "visible" });
        await menuButton.click();
        await page.getByRole("dialog", { name: "Admin workspace navigation" }).waitFor();
        await page.keyboard.press("Escape");
        await page.getByRole("dialog", { name: "Admin workspace navigation" }).waitFor({
          state: "hidden",
        });
        assert.equal(
          await menuButton.evaluate((button) => button === document.activeElement),
          true,
        );
      } else {
        const sidebar = page.locator("[data-admin-sidebar]");
        await sidebar.waitFor({ state: "visible" });
        await menuButton.waitFor({ state: "hidden" });
        await page.getByRole("button", { name: "Collapse sidebar" }).click();
        assert.equal(await sidebar.getAttribute("data-collapsed"), "true");
        await page.getByRole("button", { name: "Expand sidebar" }).click();
        assert.equal(await sidebar.getAttribute("data-collapsed"), "false");
      }

      const navigateSidebar = async (shortLabel, expectedPath, expectedHeading) => {
        if (width < 768) {
          await menuButton.click();
          await page
            .getByRole("dialog", { name: "Admin workspace navigation" })
            .getByRole("link", { name: shortLabel, exact: true })
            .click();
        } else {
          await page
            .locator("[data-admin-sidebar]")
            .getByRole("link", { name: shortLabel, exact: true })
            .click();
        }
        await page.waitForURL((url) => url.pathname === expectedPath);
        await page.getByRole("heading", { name: expectedHeading, exact: true }).waitFor();
      };

      // 3. Dedicated routed pages for every navigation section
      for (const [shortLabel, expectedPath, expectedHeading, emptyFilter, filterLabel] of [
        ["Referrals", "/admin/referrals", "Referrals", "withdrawn", "Status"],
        ["Duplicates", "/admin/duplicates", "Duplicate Review", "confirmed_duplicate", "Status"],
        [
          "Verifications",
          "/admin/verifications",
          "Admission & Registration Verification",
          "withdrawn",
          "Status",
        ],
        [
          "Rewards",
          "/admin/rewards",
          "Reward Qualifications",
          "ineligible",
          "Qualification decision",
        ],
        ["Payments", "/admin/payments", "Payments", "ineligible", "Qualification decision"],
        ["Audit History", "/admin/audit", "Audit History", "participant", "Entity type"],
      ]) {
        await navigateSidebar(shortLabel, expectedPath, expectedHeading);
        await page.waitForFunction(
          () => document.querySelectorAll("[data-admin-record]").length === 5,
        );
        const action = page.getByRole("button", { name: /^Actions for / }).first();
        await action.click();
        await page.getByRole("menuitem", { name: "View read summary" }).click();
        const summary = page.getByRole("heading", { name: /Record summary/ });
        await summary.waitFor();
        await page.getByRole("button", { name: "Close summary" }).click();

        const filter = page.getByLabel(filterLabel, { exact: true });
        await filter.selectOption(emptyFilter);
        await page.getByRole("heading", { name: "Your queue is clear" }).waitFor();
        assert.equal(await page.locator("[data-admin-record]").count(), 0);
        await page.getByRole("button", { name: "Clear filter" }).click();
        await page.waitForFunction(
          () => document.querySelectorAll("[data-admin-record]").length === 5,
        );
        await page.getByLabel("Rows per page", { exact: true }).selectOption("10");
        await page.waitForFunction(
          () => document.querySelectorAll("[data-admin-record]").length === 10,
        );
        await page.getByLabel("Rows per page", { exact: true }).selectOption("5");
        await page.waitForFunction(
          () => document.querySelectorAll("[data-admin-record]").length === 5,
        );
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          `${expectedHeading} must fit ${width}px.`,
        );
      }

      // 4. Settings dedicated page (/admin/settings)
      await navigateSidebar("Settings", "/admin/settings", "Programme Settings");
      const settings = page.locator("#settings");
      await settings.getByRole("heading", { name: "Student referral reward" }).waitFor();
      await settings.getByRole("heading", { name: "Partner / agent commission" }).waitFor();
      assert.match(await settings.innerText(), /€170\.00 EUR/);
      assert.match(await settings.innerText(), /Configuration pending/);
      assert.equal(await settings.locator("input, button").count(), 0);

      // 5. Browser Back & Forward navigation between independent routes
      await page.goBack({ waitUntil: "networkidle" });
      assert.equal(new URL(page.url()).pathname, "/admin/audit");
      await page.getByRole("heading", { name: "Audit History", exact: true }).waitFor();
      await page.goForward({ waitUntil: "networkidle" });
      assert.equal(new URL(page.url()).pathname, "/admin/settings");
      await page.getByRole("heading", { name: "Programme Settings", exact: true }).waitFor();

      // 6. Legacy bookmark redirect (/admin?view=duplicates&cursor=AAAA -> /admin/duplicates)
      await page.goto(`${baseUrl}/admin?view=duplicates&cursor=AAAA`, {
        waitUntil: "networkidle",
      });
      assert.equal(new URL(page.url()).pathname, "/admin/duplicates");
      await page.getByRole("heading", { name: "This queue link is invalid" }).waitFor();
      assert.deepEqual(
        await page.context().cookies(),
        [],
        "Synthetic previews must not issue sessions.",
      );

      // 7. Admin login page
      await page.goto(`${baseUrl}/admin/login`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Administrator sign-in" }).waitFor();
      assert.ok(
        await page
          .getByRole("status")
          .innerText()
          .then((text) => text.includes("access, privacy, and security approvals")),
      );
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `Admin login must fit a ${width}px viewport.`,
      );
      await page.close();
    }

    assert.deepEqual(browserErrors, [], "Admin routes must not emit uncaught browser errors.");
    console.log("Multi-page admin route smoke tests passed at 375, 768, 1024, and 1440px.");
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
