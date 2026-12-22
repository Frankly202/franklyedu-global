import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { courses, universities } from "../src/data/content.ts";
import { localizeTree } from "../src/data/translations/localize.ts";

const server = await createServer({
  configFile: "./vite.config.ts",
  envDir: false,
  server: { host: "127.0.0.1", port: 0 },
});
let browser;
try {
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  for (const university of universities) {
    await page.goto(`${base}/courses?university=${university.slug}`, {
      waitUntil: "domcontentloaded",
    });
    await page.locator("main select").nth(2).waitFor();
    assert.equal(await page.locator("main select").nth(2).inputValue(), university.slug);
    assert.equal(
      await page.locator("main article.card-light").count(),
      courses.filter((course) => course.universitySlug === university.slug).length,
      university.name,
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }

  await page.goto(`${base}/courses?university=cyprus-international-university`, {
    waitUntil: "networkidle",
  });
  const filters = page.locator("main select");
  await filters.nth(1).selectOption("Bachelor's");
  await page.waitForURL((url) => url.searchParams.get("level") === "Bachelor's");
  await filters.nth(0).selectOption("Engineering & Technology");
  await page.waitForURL((url) => url.searchParams.get("subject") === "Engineering & Technology");
  assert.equal(await page.locator("main article.card-light").count(), 1);
  const examples = page.locator('[data-university-examples="cyprus-international-university"]');
  assert.equal(await examples.getByText("Computer Engineering", { exact: true }).count(), 0);
  const disclosure = examples.locator("details");
  assert.equal(await disclosure.count(), 1);
  const summary = disclosure.locator("summary");
  assert.match(await summary.innerText(), /View unconfirmed programme and fee examples/);
  assert.equal(await disclosure.evaluate((element) => element.open), false);
  await filters.nth(0).selectOption("");
  await filters.nth(1).selectOption("");
  assert.equal(await examples.locator("li").count(), 33);
  assert.equal(await examples.locator("li").first().isVisible(), false);
  await summary.click();
  assert.equal(await disclosure.evaluate((element) => element.open), true);
  assert.equal(await examples.locator("li").first().isVisible(), true);
  await summary.click();
  assert.equal(await disclosure.evaluate((element) => element.open), false);

  for (const [locale, language] of [
    ["en", "English"],
    ["tr", "Türkçe"],
    ["fr", "Français"],
    ["sw", "Kiswahili"],
  ]) {
    await page.setViewportSize({ width: locale === "en" ? 1440 : 390, height: 900 });
    await page.goto(`${base}/universities`, { waitUntil: "networkidle" });
    await page
      .getByRole("button", { name: /Select language|Dil seçin|Choisir la langue|Chagua lugha/ })
      .click();
    await page
      .getByRole("group", { name: /Languages|Diller|Langues|Lugha/ })
      .getByRole("button", { name: language, exact: true })
      .click();
    await page.waitForFunction((code) => document.documentElement.lang === code, locale);
    const university = universities.find(
      (entry) => entry.slug === "cyprus-international-university",
    );
    const card = page
      .locator("main article")
      .filter({ has: page.getByRole("heading", { name: university.name, exact: true }) });
    assert.equal(
      await card.getByText(localizeTree(locale, university).summary, { exact: true }).count(),
      1,
    );
    await card.locator("button").click();
    const dialog = page.locator("dialog[open]");
    await dialog.waitFor();
    assert.equal(
      await dialog.getByText(localizeTree(locale, university).summary, { exact: true }).count(),
      1,
    );
    assert.ok(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth));
    assert.equal(
      await dialog.locator(`a[href="/courses?university=${university.slug}"]`).count(),
      1,
    );
    await page.keyboard.press("Escape");
    assert.equal(await dialog.count(), 0);

    for (const width of [375, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${base}/universities`, { waitUntil: "networkidle" });
      assert.equal(await page.locator("main article").count(), universities.length);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      await page.goto(`${base}/courses?university=${university.slug}`, {
        waitUntil: "networkidle",
      });
      const disclosure = page.locator(`[data-university-examples="${university.slug}"] details`);
      assert.equal(
        await page.locator("main article.card-light").count(),
        courses.filter((entry) => entry.universitySlug === university.slug).length,
      );
      assert.equal(await disclosure.evaluate((element) => element.open), false);
      assert.ok(await disclosure.locator("summary").isVisible());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await disclosure.locator("summary").click();
      assert.ok(await disclosure.locator("li").first().isVisible());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await disclosure.locator("summary").click();

      await page.goto(`${base}/scholarships`, { waitUntil: "networkidle" });
      assert.ok(await page.locator("main article").count());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.doesNotMatch(
        await page.locator("main").innerText(),
        /Awaiting verification|This detail is awaiting confirmation/i,
      );
    }
  }

  const course = courses.find(
    (entry) => entry.slug === "neu-artificial-intelligence-engineering-bachelors",
  );
  await page.goto(`${base}/application?university=${course.universitySlug}&course=${course.slug}`, {
    waitUntil: "domcontentloaded",
  });
  const login = page.locator("[data-application-gate-login]");
  await login.waitFor();
  const href = new URL(await login.getAttribute("href"), base);
  assert.equal(
    href.searchParams.get("next"),
    `/application?university=${course.universitySlug}&course=${course.slug}`,
  );
  console.log(
    "PASS: university filters, course deduplication, modal localization and application redirect",
  );
} finally {
  if (browser) await browser.close();
  await server.ws.close();
  server.httpServer.closeAllConnections?.();
  await server.close();
}
process.exit(0);
