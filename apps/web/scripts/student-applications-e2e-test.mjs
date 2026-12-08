import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

const TEST_USER_ID = "44444444-4444-4444-8444-444444444444";
const TEST_EMAIL = "ada.applicant@example.test";
const TEST_PASSWORD = "StudentPassword123!";
const TEST_ACCESS_TOKEN = "mock-applicant-access-token";
const TEST_REFRESH_TOKEN = "mock-applicant-refresh-token";

function createMockBackend() {
  const applications = [];
  const seenIdempotencyKeys = new Set();
  let failApplicationsListOnce = false;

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

      if (req.method === "POST" && url.pathname === "/auth/v1/token") {
        return json(200, sessionPayload());
      }

      if (req.method === "GET" && url.pathname === "/auth/v1/user") {
        if (req.headers.authorization === `Bearer ${TEST_ACCESS_TOKEN}`) {
          return json(200, sessionPayload().user);
        }
        return json(401, { msg: "Unauthorized" });
      }

      if (req.method === "GET" && url.pathname === "/auth/session") {
        if (req.headers.authorization === `Bearer ${TEST_ACCESS_TOKEN}`) {
          return json(200, { authenticated: true, userId: TEST_USER_ID });
        }
        return json(401, { error: "Authentication required." });
      }

      if (req.method === "GET" && url.pathname === "/account/profile") {
        if (req.headers.authorization !== `Bearer ${TEST_ACCESS_TOKEN}`) {
          return json(401, { error: "Authentication required." });
        }
        return json(200, {
          profile: {
            userId: TEST_USER_ID,
            fullName: "Ada Applicant",
            phone: "+905551112233",
            nationality: "Nigeria",
            preferredLocale: "en",
            accountStatus: "active",
            createdAt: "2026-12-06T00:00:00.000Z",
            updatedAt: "2026-12-06T00:00:00.000Z",
          },
        });
      }

      if (req.method === "GET" && url.pathname === "/account/applications") {
        if (req.headers.authorization !== `Bearer ${TEST_ACCESS_TOKEN}`) {
          return json(401, { error: "Authentication required." });
        }
        if (failApplicationsListOnce) {
          failApplicationsListOnce = false;
          return json(500, { error: "Simulated upstream outage." });
        }
        return json(200, {
          applications: applications.map(({ statusHistory: _h, ...summary }) => summary),
        });
      }

      if (req.method === "GET" && url.pathname.startsWith("/account/applications/")) {
        if (req.headers.authorization !== `Bearer ${TEST_ACCESS_TOKEN}`) {
          return json(401, { error: "Authentication required." });
        }
        const ref = decodeURIComponent(
          url.pathname.slice("/account/applications/".length),
        ).toUpperCase();
        const found = applications.find((a) => a.reference === ref);
        if (!found) return json(404, { error: "Application not found." });
        return json(200, { application: found });
      }

      if (req.method === "POST" && url.pathname === "/account/applications") {
        if (req.headers.authorization !== `Bearer ${TEST_ACCESS_TOKEN}`) {
          return json(401, { error: "Authentication required." });
        }
        const idemKey = req.headers["idempotency-key"];
        if (typeof idemKey !== "string" || idemKey.length < 8) {
          return json(400, { error: "A valid Idempotency-Key header is required." });
        }
        seenIdempotencyKeys.add(idemKey);

        const body = rawBody ? JSON.parse(rawBody) : {};
        const duplicate = applications.find(
          (a) =>
            a.destinationSlug === body.destinationSlug &&
            (a.universitySlug ?? "") === (body.universitySlug ?? "") &&
            (a.courseSlug ?? "") === (body.courseSlug ?? "") &&
            a.intake.toLowerCase() === String(body.intake ?? "").toLowerCase() &&
            !["not_eligible", "withdrawn"].includes(a.status),
        );
        if (duplicate) {
          return json(409, { error: "duplicate_active_application" });
        }

        const seq = String(applications.length + 1).padStart(6, "0");
        const reference = `FE-APP-20261206-${seq}`;
        const now = "2026-12-06T14:00:00.000Z";
        const created = {
          id: `app-${applications.length + 1}`,
          reference,
          destinationSlug: body.destinationSlug,
          universitySlug: body.universitySlug ?? null,
          courseSlug: body.courseSlug ?? null,
          universityName: body.universityName ?? null,
          courseTitle: body.courseTitle ?? null,
          studyLevel: body.studyLevel ?? "bachelors",
          intake: body.intake,
          applicantName: body.applicantName,
          applicantEmail: TEST_EMAIL,
          applicantPhone: body.applicantPhone,
          applicantNationality: body.applicantNationality,
          documentChecklist: body.documentChecklist ?? {},
          applicantNotes: body.applicantNotes ?? null,
          advisorNote: "Our admissions advisor will review your request within 24 hours.",
          status: "submitted",
          locale: body.locale ?? "en",
          createdAt: now,
          updatedAt: now,
          statusHistory: [
            {
              id: 1,
              fromStatus: null,
              toStatus: "submitted",
              actorRole: "student",
              visibleNote: "Application request received.",
              createdAt: now,
            },
          ],
        };
        applications.unshift(created);
        return json(201, {
          application: {
            id: created.id,
            reference: created.reference,
            status: created.status,
            createdAt: created.createdAt,
            idempotentReplay: false,
          },
        });
      }

      return json(404, { error: "Not found" });
    });
  });

  return {
    server,
    setFailApplicationsListOnce: (v) => {
      failApplicationsListOnce = v;
    },
    state: () => ({
      count: applications.length,
      idempotencyKeysCount: seenIdempotencyKeys.size,
    }),
  };
}

async function run() {
  const mock = createMockBackend();
  await new Promise((resolve) => mock.server.listen(0, "127.0.0.1", resolve));
  const mockPort = mock.server.address().port;
  const mockOrigin = `http://127.0.0.1:${mockPort}`;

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
  const webAddress = vite.httpServer.address();
  const baseUrl = `http://127.0.0.1:${webAddress.port}`;

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  const consoleErrors = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  try {
    // 1. Unauthenticated /portal/applications redirects to /login?next=%2Fportal%2Fapplications
    await page.goto(`${baseUrl}/portal/applications`, { waitUntil: "networkidle" });
    assert.ok(
      page.url().includes("/login") && page.url().includes("portal%2Fapplications"),
      `Expected /portal/applications to redirect to /login with next, got ${page.url()}`,
    );

    // 2. Sign in as verified student
    await page.fill('input[type="email"]', TEST_EMAIL);
    await page.fill('input[type="password"]', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL((u) => u.pathname === "/portal/applications", { timeout: 15_000 });
    await page.waitForSelector("[data-portal-applications-empty]", { timeout: 10_000 });

    // 3. Navigate via /portal/applications/new?university=eastern-mediterranean-university
    await page.goto(
      `${baseUrl}/portal/applications/new?university=eastern-mediterranean-university`,
      { waitUntil: "networkidle" },
    );
    assert.ok(
      page.url().includes("/application?university=eastern-mediterranean-university"),
      `Expected /portal/applications/new redirect to /application, got ${page.url()}`,
    );

    // Verify profile prefill on Step 0
    assert.equal(await page.inputValue('input[name="applicantName"]'), "Ada Applicant");
    assert.equal(await page.inputValue('input[name="applicantEmail"]'), TEST_EMAIL);
    assert.equal(await page.inputValue('input[name="applicantPhone"]'), "+905551112233");
    assert.equal(await page.inputValue('input[name="applicantNationality"]'), "Nigeria");

    // Step 0 -> Step 1 (searchable dropdowns for destination, university, course, intake)
    await page.click("[data-application-submit-btn]");
    const intakeCombo = page.locator('[data-searchable-select="intake"] input[role="combobox"]');
    await intakeCombo.waitFor({ state: "visible" });
    await intakeCombo.click();
    await intakeCombo.fill("January");
    await page
      .locator('[data-searchable-select="intake"] [role="option"]')
      .filter({ hasText: "January 2027" })
      .first()
      .click();

    // Step 1 -> Step 2 (checklist + notes)
    await page.click("[data-application-submit-btn]");
    await page.waitForSelector('textarea[name="applicantNotes"]');
    const checkboxes = page.locator('input[type="checkbox"]');
    await checkboxes.nth(0).check();
    await checkboxes.nth(1).check();
    await page.fill('textarea[name="applicantNotes"]', "Interested in merit scholarship.");

    // Step 2 -> Step 3 (review & submit)
    await page.click("[data-application-submit-btn]");
    const submitLabel = (await page.textContent("[data-application-submit-btn]"))?.trim();
    assert.equal(
      submitLabel,
      "Submit Application",
      `Expected "Submit Application" CTA, got "${submitLabel}"`,
    );
    await page.click("[data-application-submit-btn]");

    // Verify confirmation card, FE-APP reference, and optional WhatsApp handoff
    await page.waitForSelector("[data-application-confirmation]", { timeout: 10_000 });
    const reference = (await page.textContent("[data-application-reference]"))?.trim();
    assert.equal(reference, "FE-APP-20261206-000001");
    assert.equal(mock.state().idempotencyKeysCount, 1);

    const waHref = await page.getAttribute("[data-application-whatsapp-handoff]", "href");
    assert.ok(
      waHref && waHref.includes("FE-APP-20261206-000001"),
      `Expected optional WhatsApp handoff link to carry reference, got ${waHref}`,
    );

    // 4. Click View application status -> detail page with timeline
    await page.click("[data-application-track-link]");
    await page.waitForURL((u) => u.pathname === "/portal/applications/FE-APP-20261206-000001", {
      timeout: 10_000,
    });
    await page.waitForSelector("[data-application-timeline]");
    const statusText = (await page.textContent("[data-application-detail-status]"))?.trim();
    assert.equal(statusText, "Submitted");

    // 5. Visit /portal/applications with simulated 500 error -> error state (NOT empty state) + retry succeeds
    mock.setFailApplicationsListOnce(true);
    await page.goto(`${baseUrl}/portal/applications`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-portal-applications-error]", { timeout: 10_000 });
    assert.equal(
      await page.locator("[data-portal-applications-empty]").count(),
      0,
      "API error must never display empty applications state",
    );
    await page.click("[data-portal-applications-retry]");
    await page.waitForSelector('[data-application-card="FE-APP-20261206-000001"]', {
      timeout: 10_000,
    });

    // 6. Attempt identical active duplicate submission -> inline duplicate error
    await page.goto(`${baseUrl}/application?university=eastern-mediterranean-university`, {
      waitUntil: "networkidle",
    });
    await page.click("[data-application-submit-btn]");
    const dupIntakeCombo = page.locator('[data-searchable-select="intake"] input[role="combobox"]');
    await dupIntakeCombo.waitFor({ state: "visible" });
    await dupIntakeCombo.click();
    await dupIntakeCombo.fill("January");
    await page
      .locator('[data-searchable-select="intake"] [role="option"]')
      .filter({ hasText: "January 2027" })
      .first()
      .click();
    await page.click("[data-application-submit-btn]");
    await page.waitForSelector('textarea[name="applicantNotes"]');
    await page.click("[data-application-submit-btn]");
    await page.click("[data-application-submit-btn]");
    await page.waitForSelector("[data-application-submit-error]", { timeout: 10_000 });
    const errText = (await page.textContent("[data-application-submit-error]")) ?? "";
    assert.ok(
      errText.toLowerCase().includes("already have an active application"),
      `Expected duplicate error message, got: ${errText}`,
    );

    // 7. Zero horizontal overflow across 320-1440px on list and detail pages
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      for (const routePath of [
        "/portal/applications",
        "/portal/applications/FE-APP-20261206-000001",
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

    assert.equal(consoleErrors.length, 0, `Unexpected page errors: ${consoleErrors.join("; ")}`);
    console.log(
      "PASS: student applications E2E (prefill, submit, confirmation, WhatsApp handoff, list, detail timeline, duplicate guard, 320-1440px overflow)",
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
