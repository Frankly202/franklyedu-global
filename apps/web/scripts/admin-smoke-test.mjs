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

      const workspaceResponse = await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      assert.match(workspaceResponse.headers()["cache-control"], /no-store/);
      assert.equal(workspaceResponse.headers()["set-cookie"], undefined);
      await page.getByRole("heading", { name: "Programme operations" }).waitFor();
      await page.getByRole("heading", { name: "Programme Dashboard" }).waitFor();
      for (const title of [
        "Total Registered Referrers",
        "Total Referred Students",
        "Pending Referrals",
        "Successful Registrations",
        "Total Rewards Paid",
        "Outstanding Rewards",
      ]) {
        await page.getByRole("heading", { name: title, exact: true }).waitFor();
      }
      await page.getByRole("heading", { name: "Recent activity" }).waitFor();
      await page.getByRole("heading", { name: "Secure & Transparent" }).waitFor();
      await page.getByRole("heading", { name: "Referral process" }).waitFor();
      const settings = page.locator("#settings");
      await settings.getByRole("heading", { name: "Student referral reward" }).waitFor();
      await settings.getByRole("heading", { name: "Partner / agent commission" }).waitFor();
      assert.match(await settings.innerText(), /€170\.00 EUR/);
      assert.match(await settings.innerText(), /Configuration pending/);
      assert.match(await settings.innerText(), /guidance, not a default or entitlement/);
      assert.equal(await settings.locator("input, button").count(), 0);
      assert.equal(await page.getByText("Not yet available", { exact: true }).count(), 6);
      assert.equal(await page.locator("[data-admin-shell]").count(), 1);
      assert.ok(
        await page
          .getByRole("status", { name: "Synthetic preview boundary" })
          .innerText()
          .then((text) => text.includes("not implemented")),
      );
      assert.equal(await page.locator("a[href='/courses']").count(), 0);
      assert.equal(await page.locator("footer").count(), 0);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `Admin preview must fit a ${width}px viewport.`,
      );

      const menuButton = page.getByRole("button", { name: "Open workspace navigation" });
      if (width < 1024) {
        await menuButton.waitFor({ state: "visible" });
        await menuButton.click();
        await page.getByRole("navigation", { name: "Admin workspace" }).waitFor();
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Open workspace navigation" }).waitFor();
        assert.equal(
          await page
            .getByRole("button", { name: "Open workspace navigation" })
            .evaluate((button) => button === document.activeElement),
          true,
        );
      } else {
        await page.locator("[data-admin-sidebar]").waitFor({ state: "visible" });
        await menuButton.waitFor({ state: "hidden" });
      }

      const navigateQueue = async (name) => {
        if (width < 1024)
          await page.getByRole("button", { name: "Open workspace navigation" }).click();
        await page
          .getByRole("navigation", { name: "Admin workspace" })
          .getByRole("link", { name, exact: true })
          .click();
        await page.getByRole("heading", { name, exact: true }).waitFor();
        await page.waitForFunction(
          () => document.querySelectorAll("[data-admin-record]").length === 5,
        );
      };
      for (const [name, emptyFilter] of [
        ["Referrals", "withdrawn"],
        ["Duplicate review", "confirmed_duplicate"],
        ["Reward qualifications", "ineligible"],
        ["Audit history", "participant"],
      ]) {
        await navigateQueue(name);
        assert.equal(await page.locator("[data-admin-record]").count(), 5);
        assert.match(
          await page.locator("[data-admin-record] time").first().getAttribute("datetime"),
          /\.000001Z$/,
        );
        const firstTitle = await page
          .locator("[data-admin-record]")
          .first()
          .locator("td")
          .first()
          .innerText();
        await page.getByRole("button", { name: "Next page", exact: true }).click();
        await page.waitForFunction((previous) => {
          const first = document.querySelector("[data-admin-record] td");
          return (
            first !== null &&
            first.textContent !== previous &&
            document.querySelectorAll("[data-admin-record]").length === 5
          );
        }, firstTitle);
        assert.equal(await page.locator("[data-admin-record]").count(), 5);
        await page
          .getByRole("button", {
            name: name === "Duplicate review" ? "Refresh" : "First page",
            exact: true,
          })
          .click();
        await page.waitForFunction(
          (previous) => document.querySelector("[data-admin-record] td")?.textContent === previous,
          firstTitle,
        );

        const action = page.getByRole("button", { name: /^Read actions for/ }).first();
        await action.focus();
        await page.keyboard.press("ArrowDown");
        await page.getByRole("menuitem", { name: "View read summary" }).waitFor();
        await page.keyboard.press("Escape");
        assert.ok(await action.evaluate((button) => button === document.activeElement));
        await action.click();
        await page.getByRole("menuitem", { name: "View read summary" }).click();
        const summary = page.getByRole("heading", { name: "Read summary", exact: true });
        await summary.waitFor();
        assert.ok(await summary.evaluate((heading) => heading === document.activeElement));
        if (name === "Referrals") {
          const verification = page.getByRole("heading", {
            name: "Admission and successful-registration confirmation",
          });
          await verification.waitFor();
          const summaryText = await verification.locator("..").innerText();
          assert.match(summaryText, /does not show confirmation history/);
          assert.match(summaryText, /confirmed university outcome must be recorded manually/);
          assert.match(
            summaryText,
            /do not establish successful registration or reward eligibility/,
          );
        }
        if (name === "Duplicate review") {
          const reviewId = page.getByText("Review ID", { exact: true });
          assert.equal(await reviewId.locator("..").locator("dd").innerText(), "12");
          const earlierSubmission = page.getByText("Earlier submission (pair only)", {
            exact: true,
          });
          await earlierSubmission.waitFor();
          assert.match(await earlierSubmission.locator("..").locator("dd").innerText(), /FE-/);
        }
        await action.click();
        await page.getByRole("menuitem", { name: "View read summary" }).click();
        assert.ok(await summary.evaluate((heading) => heading === document.activeElement));
        await page.getByRole("button", { name: "Close summary" }).click();
        assert.ok(await action.evaluate((button) => button === document.activeElement));
        await action.click();
        await page.getByRole("heading", { name, exact: true }).click();
        assert.equal(await page.getByRole("menu").count(), 0);

        const filter = page.getByLabel(
          name === "Audit history"
            ? "Entity type"
            : name === "Reward qualifications"
              ? "Qualification decision"
              : "Status",
          { exact: true },
        );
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
          `${name} must fit ${width}px.`,
        );
      }

      await page.route("**/_serverFn/**", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 600));
        await route.continue();
      });
      await page.getByRole("button", { name: "Refresh", exact: true }).click();
      await page.getByText("Loading authorized records…", { exact: true }).waitFor();
      await page.waitForFunction(
        () => document.querySelectorAll("[data-admin-record]").length === 5,
      );
      await page.getByRole("heading", { name: "Audit history", exact: true }).waitFor();
      await page.unroute("**/_serverFn/**");

      await page.goto(`${baseUrl}/admin?view=referrals&filter=unapproved`, {
        waitUntil: "networkidle",
      });
      await page.getByRole("heading", { name: "This queue link is invalid" }).waitFor();
      assert.equal(await page.locator("[data-admin-record]").count(), 0);
      await page.getByRole("link", { name: "Reset queue", exact: true }).click();
      await page.getByRole("heading", { name: "Referrals", exact: true }).waitFor();
      await page.goto(`${baseUrl}/admin?view=duplicates&cursor=AAAA`, {
        waitUntil: "networkidle",
      });
      await page.getByRole("heading", { name: "This queue link is invalid" }).waitFor();
      await page.getByText(/page position is invalid or expired/).waitFor();
      assert.deepEqual(
        await page.context().cookies(),
        [],
        "Synthetic previews must not issue sessions.",
      );

      await page.goto(`${baseUrl}/admin/login`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Administrator sign-in" }).waitFor();
      const loginFormCount = await page.locator("form, input, [type='password']").count();
      if (loginFormCount > 0) {
        assert.equal(await page.locator("form").count(), 1);
        assert.equal(await page.locator("input[type='email']").count(), 1);
        assert.equal(await page.locator("input[type='password']").count(), 1);
      }
      assert.ok(
        await page
          .getByRole("status")
          .innerText()
          .then((text) => text.includes("access, privacy, and security approvals")),
      );
      assert.equal(await page.locator("a[href='/login']").count(), 2);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `Admin login must fit a ${width}px viewport.`,
      );
      await page.close();
    }

    assert.deepEqual(browserErrors, [], "Admin routes must not emit uncaught browser errors.");
    console.log("Admin route smoke tests passed at 375, 768, 1024, and 1440px.");
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
