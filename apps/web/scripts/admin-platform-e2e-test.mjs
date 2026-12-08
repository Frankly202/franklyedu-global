import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { createHmac } from "node:crypto";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";

const ADMIN_ID = "61111111-1111-4111-8111-111111111111";
const ADMIN_SESSION_ID = "f1111111-1111-4111-8111-111111111111";
const STUDENT_ID = "62222222-2222-4222-8222-222222222222";
const STUDENT_SESSION_ID = "f2222222-2222-4222-8222-222222222222";
const APP_ID = "73333333-3333-4333-8333-333333333333";
const PROOF_SECRET = "ab".repeat(32);

const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
const adminJwt = `${encode({ alg: "HS256" })}.${encode({
  sub: ADMIN_ID,
  session_id: ADMIN_SESSION_ID,
  exp: Math.floor(Date.now() / 1000) + 3600,
})}.sig`;

function issueProof(userId, sessionId) {
  const payload = encode({
    sub: userId,
    sid: sessionId,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 300,
  });
  const sig = createHmac("sha256", PROOF_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function createMockBackend() {
  let studentStatus = "active";
  let appStatus = "submitted";
  let advisorNote = null;
  const appHistory = [
    {
      id: 1,
      fromStatus: null,
      toStatus: "submitted",
      actorUserId: STUDENT_ID,
      actorRole: "student",
      visibleNote: "Application request received.",
      createdAt: "2026-12-07T08:00:00.000Z",
    },
  ];
  const internalNotes = [];
  let sessions = [
    {
      sessionId: ADMIN_SESSION_ID,
      userId: ADMIN_ID,
      userEmail: "admin@example.test",
      userFullName: "Admin User",
      createdAt: "2026-12-07T08:00:00.000Z",
      updatedAt: "2026-12-07T09:00:00.000Z",
      notAfter: "2026-12-14T08:00:00.000Z",
      userAgent: "Chrome Admin",
      isOwnSession: true,
    },
    {
      sessionId: STUDENT_SESSION_ID,
      userId: STUDENT_ID,
      userEmail: "student@example.test",
      userFullName: "Ada Student",
      createdAt: "2026-12-07T08:30:00.000Z",
      updatedAt: "2026-12-07T09:15:00.000Z",
      notAfter: "2026-12-14T08:30:00.000Z",
      userAgent: "Safari Mobile",
      isOwnSession: false,
    },
  ];
  const activity = [
    {
      id: 1,
      eventType: "application.submitted",
      entityType: "student_application",
      entityId: APP_ID,
      actorUserId: STUDENT_ID,
      metadata: { reference: "FE-APP-20261207-P40001" },
      occurredAt: "2026-12-07T08:00:00.000Z",
    },
  ];

  const capabilities = [
    "dashboard.overview.read",
    "referrals.list.read",
    "duplicates.queue.read",
    "rewards.qualification.read",
    "audit.history.read",
    "settings.student_reward.read",
    "settings.partner_commission.read",
    "users.list.read",
    "users.status.manage",
    "applications.list.read",
    "applications.status.update",
    "sessions.list.read",
    "sessions.revoke",
  ];

  const server = createHttpServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const json = (status, body) => {
        res.writeHead(status, {
          "content-type": "application/json",
          "cache-control": "no-store",
        });
        res.end(JSON.stringify(body));
      };
      const body = raw ? JSON.parse(raw) : {};

      // Supabase Auth & RPC endpoints used by admin login
      if (req.method === "POST" && url.pathname === "/auth/v1/token") {
        return json(200, {
          access_token: adminJwt,
          refresh_token: "admin-refresh",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: {
            id: ADMIN_ID,
            aud: "authenticated",
            role: "authenticated",
            email: "admin@example.test",
            email_confirmed_at: "2026-12-01T00:00:00.000Z",
          },
        });
      }
      if (req.method === "GET" && url.pathname === "/auth/v1/user") {
        return json(200, { id: ADMIN_ID, email: "admin@example.test" });
      }
      if (
        req.method === "POST" &&
        url.pathname === "/rest/v1/rpc/referral_current_session_exists"
      ) {
        return json(200, true);
      }
      if (req.method === "GET" && url.pathname === "/rest/v1/referral_participants") {
        return json(200, { role: "admin" });
      }

      // Admin API endpoints
      if (req.method === "GET" && url.pathname === "/admin/session") {
        return json(200, { status: "authorized", capabilities });
      }
      if (req.method === "GET" && url.pathname === "/admin/v1/overview") {
        return json(200, {
          pendingReviews: 0,
          openDuplicates: 0,
          qualifiedRewards: 0,
          totalReferrals: 0,
          enrolledReferrals: 0,
          paidTotalsByCurrency: {},
        });
      }
      if (req.method === "GET" && url.pathname === "/admin/v1/audit") {
        return json(200, { items: [], nextCursor: null });
      }

      // Phase 4 Users
      if (req.method === "GET" && url.pathname === "/admin/v1/users") {
        return json(200, {
          items: [
            {
              userId: STUDENT_ID,
              fullName: "Ada Student",
              email: "student@example.test",
              phone: "+905551112233",
              nationality: "Nigeria",
              preferredLocale: "en",
              accountStatus: studentStatus,
              emailVerified: true,
              referralEnrolled: false,
              referralRole: null,
              applicationCount: 1,
              privacyErasedAt: null,
              createdAt: "2026-12-06T00:00:00.000Z",
              updatedAt: "2026-12-06T00:00:00.000Z",
            },
          ],
          totalCount: 1,
          limit: 25,
          offset: 0,
        });
      }
      if (req.method === "GET" && url.pathname === `/admin/v1/users/${STUDENT_ID}`) {
        return json(200, {
          user: {
            userId: STUDENT_ID,
            fullName: "Ada Student",
            email: "student@example.test",
            phone: "+905551112233",
            nationality: "Nigeria",
            preferredLocale: "en",
            accountStatus: studentStatus,
            emailVerified: true,
            referralEnrolled: false,
            referralRole: null,
            privacyErasedAt: null,
            createdAt: "2026-12-06T00:00:00.000Z",
            updatedAt: "2026-12-06T00:00:00.000Z",
            activeSessionCount: sessions.filter((s) => s.userId === STUDENT_ID).length,
            applicationCount: 1,
            recentApplications: [],
          },
        });
      }
      if (req.method === "PATCH" && url.pathname === `/admin/v1/users/${STUDENT_ID}/status`) {
        studentStatus = body.status;
        const revoked =
          studentStatus === "suspended"
            ? sessions.filter((s) => s.userId === STUDENT_ID).length
            : 0;
        if (studentStatus === "suspended") {
          sessions = sessions.filter((s) => s.userId !== STUDENT_ID);
        }
        activity.unshift({
          id: activity.length + 1,
          eventType: studentStatus === "suspended" ? "user.suspended" : "user.reactivated",
          entityType: "participant",
          entityId: STUDENT_ID,
          actorUserId: ADMIN_ID,
          metadata: { reason: body.reason },
          occurredAt: "2026-12-07T10:00:00.000Z",
        });
        return json(200, {
          userId: STUDENT_ID,
          accountStatus: studentStatus,
          revokedSessions: revoked,
        });
      }

      // Phase 4 Applications
      if (req.method === "GET" && url.pathname === "/admin/v1/applications") {
        return json(200, {
          items: [
            {
              id: APP_ID,
              reference: "FE-APP-20261207-P40001",
              userId: STUDENT_ID,
              destinationSlug: "northern-cyprus",
              universitySlug: "eastern-mediterranean-university",
              courseSlug: null,
              universityName: "Eastern Mediterranean University",
              courseTitle: "Computer Engineering",
              studyLevel: "bachelors",
              intake: "January 2027",
              applicantName: "Ada Student",
              applicantEmail: "student@example.test",
              status: appStatus,
              advisorNote,
              locale: "en",
              createdAt: "2026-12-07T08:00:00.000Z",
              updatedAt: "2026-12-07T08:00:00.000Z",
            },
          ],
          totalCount: 1,
          limit: 25,
          offset: 0,
        });
      }
      if (req.method === "GET" && url.pathname === `/admin/v1/applications/${APP_ID}`) {
        return json(200, {
          application: {
            id: APP_ID,
            reference: "FE-APP-20261207-P40001",
            userId: STUDENT_ID,
            destinationSlug: "northern-cyprus",
            universitySlug: "eastern-mediterranean-university",
            courseSlug: null,
            universityName: "Eastern Mediterranean University",
            courseTitle: "Computer Engineering",
            studyLevel: "bachelors",
            intake: "January 2027",
            applicantName: "Ada Student",
            applicantEmail: "student@example.test",
            applicantPhone: "+905551112233",
            applicantNationality: "Nigeria",
            documentChecklist: { passport: true },
            applicantNotes: "Looking forward to studying.",
            advisorNote,
            status: appStatus,
            locale: "en",
            createdAt: "2026-12-07T08:00:00.000Z",
            updatedAt: "2026-12-07T08:00:00.000Z",
            statusHistory: appHistory,
            internalNotes,
          },
        });
      }
      if (
        req.method === "POST" &&
        url.pathname === `/admin/v1/applications/${APP_ID}/internal-notes`
      ) {
        const created = {
          id: internalNotes.length + 1,
          applicationId: APP_ID,
          authorUserId: ADMIN_ID,
          note: body.note,
          createdAt: "2026-12-07T10:35:00.000Z",
        };
        internalNotes.unshift(created);
        return json(201, { note: created });
      }
      if (req.method === "PATCH" && url.pathname === `/admin/v1/applications/${APP_ID}/status`) {
        const from = appStatus;
        appStatus = body.status;
        if (body.advisorNote) advisorNote = body.advisorNote;
        appHistory.push({
          id: appHistory.length + 1,
          fromStatus: from,
          toStatus: appStatus,
          actorUserId: ADMIN_ID,
          actorRole: "admin",
          visibleNote: body.visibleNote ?? null,
          createdAt: "2026-12-07T10:30:00.000Z",
        });
        activity.unshift({
          id: activity.length + 1,
          eventType: "application.status_updated",
          entityType: "student_application",
          entityId: APP_ID,
          actorUserId: ADMIN_ID,
          metadata: { from, to: appStatus },
          occurredAt: "2026-12-07T10:30:00.000Z",
        });
        return json(200, {
          id: APP_ID,
          reference: "FE-APP-20261207-P40001",
          fromStatus: from,
          toStatus: appStatus,
          updatedAt: "2026-12-07T10:30:00.000Z",
        });
      }

      // Phase 4 Sessions
      if (req.method === "GET" && url.pathname === "/admin/v1/sessions") {
        return json(200, { items: sessions, totalCount: sessions.length, limit: 25, offset: 0 });
      }
      if (
        req.method === "POST" &&
        url.pathname === `/admin/v1/sessions/${STUDENT_SESSION_ID}/revoke`
      ) {
        sessions = sessions.filter((s) => s.sessionId !== STUDENT_SESSION_ID);
        activity.unshift({
          id: activity.length + 1,
          eventType: "admin.session_revoked",
          entityType: "auth_session",
          entityId: STUDENT_SESSION_ID,
          actorUserId: ADMIN_ID,
          metadata: { reason: body.reason },
          occurredAt: "2026-12-07T09:45:00.000Z",
        });
        return json(200, {
          sessionId: STUDENT_SESSION_ID,
          targetUserId: STUDENT_ID,
          revoked: true,
        });
      }

      // Phase 4 Activity
      if (req.method === "GET" && url.pathname === "/admin/v1/activity") {
        const entityType = url.searchParams.get("entityType");
        const filtered = entityType
          ? activity.filter((e) => e.entityType === entityType)
          : activity;
        return json(200, { items: filtered, totalCount: filtered.length, limit: 25, offset: 0 });
      }

      return json(404, { error: "Not found" });
    });
  });

  return { server, state: () => ({ studentStatus, appStatus, sessionsCount: sessions.length }) };
}

async function run() {
  const mock = createMockBackend();
  await new Promise((resolve) => mock.server.listen(0, "127.0.0.1", resolve));
  const mockOrigin = `http://127.0.0.1:${mock.server.address().port}`;

  process.env.SUPABASE_URL = mockOrigin;
  process.env.SUPABASE_ANON_KEY = "mock-anon-key";
  process.env.REFERRAL_API_ORIGIN = mockOrigin;
  process.env.VITE_API_ORIGIN = mockOrigin;
  process.env.ADMIN_READ_LOCAL_ENABLED = "true";
  process.env.ADMIN_LOGIN_LOCAL_ENABLED = "true";
  process.env.ADMIN_SESSION_PROOF_SECRET = PROOF_SECRET;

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
    // 0. Sign in through real /admin/login flow
    await page.goto(`${baseUrl}/admin/login`, { waitUntil: "networkidle" });
    await page.getByLabel("Email").fill("admin@example.test");
    await page.getByLabel("Password").fill("AdminPass123!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((u) => u.pathname === "/admin", { timeout: 15_000 });

    // 1. Verify unified sidebar sections (Platform Management + Referral Programme + Governance)
    await page.waitForSelector('[data-admin-nav-section="platform"]');
    await page.waitForSelector('[data-admin-nav-section="referrals"]');
    await page.waitForSelector('[data-admin-nav-section="governance"]');
    const sidebarText = (await page.textContent("[data-admin-sidebar]")) ?? "";
    for (const label of [
      "Platform Management",
      "Overview",
      "Users & Accounts",
      "Student Applications",
      "Active Sessions",
      "Platform Activity",
      "Referral Programme",
      "Referrals",
      "Duplicates",
      "Verifications",
      "Rewards",
      "Payments",
      "Audit History",
      "Settings",
    ]) {
      assert.ok(sidebarText.includes(label), `Expected sidebar label "${label}" to be visible`);
    }

    // 2. Sessions page: revoke student's active session
    await page.goto(`${baseUrl}/admin/sessions`, { waitUntil: "networkidle" });
    await page.waitForSelector(`[data-admin-session-row="${STUDENT_SESSION_ID}"]`);
    await page.click(`[data-admin-session-revoke="${STUDENT_SESSION_ID}"]`);
    await page.waitForSelector("[data-admin-session-notice]", { timeout: 10_000 });
    assert.equal(mock.state().sessionsCount, 1);

    // 2. Users page: inspect student detail & suspend -> reactivate
    await page.goto(`${baseUrl}/admin/users`, { waitUntil: "networkidle" });
    await page.waitForSelector(`[data-admin-user-row="${STUDENT_ID}"]`);
    await page.click(`[data-admin-user-inspect="${STUDENT_ID}"]`);
    await page.waitForSelector("[data-admin-user-detail]");
    await page.fill("[data-admin-user-reason]", "Compliance verification hold");
    await page.click("[data-admin-user-suspend-btn]");
    await page.waitForSelector("[data-admin-user-notice]", { timeout: 10_000 });
    assert.equal(mock.state().studentStatus, "suspended");

    await page.fill("[data-admin-user-reason]", "Verification completed");
    await page.click("[data-admin-user-reactivate-btn]");
    await page.waitForFunction(() =>
      document.querySelector("[data-admin-user-notice]")?.textContent?.includes("reactivated"),
    );
    assert.equal(mock.state().studentStatus, "active");

    // 3. Applications page: review & advance status submitted -> under_review
    await page.goto(`${baseUrl}/admin/applications`, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-admin-app-row="FE-APP-20261207-P40001"]');
    await page.click('[data-admin-app-inspect="FE-APP-20261207-P40001"]');
    await page.waitForSelector("[data-admin-app-detail]");
    await page.selectOption("[data-admin-app-next-status]", "under_review");
    await page.fill("[data-admin-app-visible-note]", "Documents verified by admissions.");
    await page.fill("[data-admin-app-advisor-note]", "Strong engineering candidate.");
    await page.click("[data-admin-app-save-btn]");
    await page.waitForSelector("[data-admin-application-notice]", { timeout: 10_000 });
    assert.equal(mock.state().appStatus, "under_review");

    // 3b. Add separate admin-only internal advisor note
    await page.fill("[data-admin-internal-note-input]", "Private compliance note: check GPA.");
    await page.click("[data-admin-internal-note-btn]");
    await page.waitForFunction(() =>
      document
        .querySelector("[data-admin-internal-notes-list]")
        ?.textContent?.includes("Private compliance note: check GPA."),
    );

    // 4. Platform Activity page: verify immutable audit events
    await page.goto(`${baseUrl}/admin/activity`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-admin-activity-page]");
    assert.ok(
      (await page.locator("[data-admin-activity-row]").count()) >= 3,
      "Expected recorded platform audit events to appear in Platform Activity",
    );

    // 5. Responsive zero-overflow across 375, 768, 1024, 1440px
    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      for (const routePath of [
        "/admin/users",
        "/admin/applications",
        "/admin/sessions",
        "/admin/activity",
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

    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join("; ")}`);
    console.log(
      "PASS: Phase 4 admin platform E2E (users suspend/reactivate, applications status update, session revocation, platform activity, 375-1440px overflow)",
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
