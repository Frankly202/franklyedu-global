import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";
import { createAdminProofService } from "../../api/src/admin-proof.ts";

const userId = "1d1ebd10-3f1e-4ab1-929f-44432f6600e1";
const sessionId = "e590aaf5-88b2-42de-9f1b-e70ea9405379";
const secret = "ab".repeat(32);
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = `${encode({ alg: "HS256" })}.${encode({ sub: userId, session_id: sessionId, exp: Math.floor(Date.now() / 1000) + 3600 })}.signature`;
const user = {
  id: userId,
  aud: "authenticated",
  role: "authenticated",
  email: "fixture@example.test",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
const providerSession = {
  access_token: token,
  refresh_token: "fixture-refresh-token",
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
  let role = "admin";
  let active = true;
  let timeOffset = 0;
  let failLogout = false;
  let failAuthorization = false;
  let settingsOnly = false;
  let privacyEnabled = false;
  let rejectPrivacyUpdate = true;
  const privacyRequest = {
    caseNumber: "17",
    reference: "PR-00000017",
    requestType: "account_closure",
    status: "in_progress",
    receivedAt: "2026-01-01T00:00:00.123456Z",
    assignedAdminId: userId,
    resolutionCode: null,
    identityVerified: true,
    verifiedSubjectType: "participant",
    verifiedSubjectId: userId,
    revision: "2",
  };
  let duplicateHistory = { status: "pending", revision: null, items: [], nextBefore: null };
  let referralReviewHistory = { status: "pending", revision: "0", items: [] };
  let rewardHistory = { registrationConfirmed: false, qualification: null, items: [] };
  const verificationHistory = {
    admission: { status: "unconfirmed", confirmedBy: null, confirmedAt: null },
    successfulRegistration: { status: "unconfirmed", confirmedBy: null, confirmedAt: null },
    items: [],
  };
  let studentSetting = { kind: "student_reward", amount: "170.00", currency: "EUR", revision: "1" };
  const partnerSetting = {
    kind: "partner_commission",
    amount: null,
    currency: null,
    revision: "1",
  };
  const usedRefreshTokens = new Set();
  const paths = [];
  const mock = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    paths.push(url.pathname);
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/auth/v1/token") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      if (url.searchParams.get("grant_type") === "refresh_token") {
        if (usedRefreshTokens.has(body.refresh_token)) {
          res.writeHead(400).end(JSON.stringify({ error: "invalid_grant" }));
        } else {
          usedRefreshTokens.add(body.refresh_token);
          res.end(JSON.stringify({ ...providerSession, refresh_token: "fixture-rotated-token" }));
        }
      } else if (body.password !== "fixture-password") {
        res.writeHead(400).end(JSON.stringify({ error: "invalid_grant" }));
      } else {
        res.end(JSON.stringify(providerSession));
      }
    } else if (url.pathname === "/auth/v1/user") {
      if (req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401).end(JSON.stringify({ message: "Unauthorized" }));
      } else {
        res.end(JSON.stringify(user));
      }
    } else if (url.pathname === "/auth/v1/logout") {
      if (failLogout) res.writeHead(503).end(JSON.stringify({ message: "unavailable" }));
      else res.writeHead(204).end();
    } else if (url.pathname === "/admin/session") {
      if (failAuthorization) {
        res.writeHead(503).end(JSON.stringify({ error: "unavailable" }));
        return;
      }
      const proof = req.headers.authorization?.replace(/^Bearer /, "");
      const requestNowMs = Date.now() + timeOffset;
      const verifier = createAdminProofService(
        { ADMIN_SESSION_PROOF_SECRET: secret },
        () => requestNowMs,
      );
      if (
        req.headers["x-admin-user-token"] !== token ||
        !verifier.verify(proof, { userId, sessionId }) ||
        role !== "admin" ||
        !active
      ) {
        res.writeHead(403).end(JSON.stringify({ error: "denied" }));
      } else {
        res.end(
          JSON.stringify({
            status: "authorized",
            capabilities: settingsOnly
              ? ["settings.student_reward.read"]
              : [
                  "referrals.list.read",
                  "referrals.review.record",
                  "admissions.verification.record",
                  "rewards.qualification.decide",
                  "payments.record.create",
                  "duplicates.queue.read",
                  "duplicates.review.record",
                  "dashboard.overview.read",
                  "audit.history.read",
                  "settings.student_reward.read",
                  "settings.partner_commission.read",
                  "settings.student_reward.manage",
                  "settings.partner_commission.manage",
                  ...(privacyEnabled ? ["privacy.requests.read", "privacy.requests.manage"] : []),
                ],
          }),
        );
      }
    } else if (
      [
        "/admin/v1/referrals",
        "/admin/v1/overview",
        "/admin/v1/audit",
        "/admin/v1/settings/student-reward",
        "/admin/v1/settings/partner-commission",
        "/admin/v1/duplicates",
        "/admin/v1/duplicates/9007199254740993/review",
        "/admin/v1/referrals/00000000-0000-4000-8000-000000000931/review",
        "/admin/v1/referrals/00000000-0000-4000-8000-000000000931/reward-decision",
        "/admin/v1/referrals/00000000-0000-4000-8000-000000000931/reward-payment",
        "/admin/v1/referrals/00000000-0000-4000-8000-000000000931/admission-verification",
        "/admin/v1/privacy-requests",
        "/admin/v1/privacy-requests/17/history",
        "/admin/v1/privacy-requests/17/update",
      ].includes(url.pathname)
    ) {
      const proof = req.headers.authorization?.replace(/^Bearer /, "");
      const requestNowMs = Date.now() + timeOffset;
      const verifier = createAdminProofService(
        { ADMIN_SESSION_PROOF_SECRET: secret },
        () => requestNowMs,
      );
      if (
        req.headers["x-admin-user-token"] !== token ||
        req.headers.cookie ||
        !verifier.verify(proof, { userId, sessionId }) ||
        role !== "admin" ||
        !active
      ) {
        res.writeHead(403).end(JSON.stringify({ error: "denied" }));
      } else {
        if (url.pathname === "/admin/v1/privacy-requests") {
          res.end(JSON.stringify({ items: [privacyRequest] }));
          return;
        }
        if (url.pathname === "/admin/v1/privacy-requests/17/history") {
          res.end(JSON.stringify({ request: privacyRequest, items: [], dataActions: [] }));
          return;
        }
        if (url.pathname === "/admin/v1/privacy-requests/17/update") {
          if (rejectPrivacyUpdate) {
            rejectPrivacyUpdate = false;
            res.writeHead(409).end(JSON.stringify({ code: "account_closure_unavailable" }));
          } else {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            const body = JSON.parse(raw);
            assert.equal(body.resolutionCode, "partially_fulfilled");
            privacyRequest.status = "resolved";
            privacyRequest.resolutionCode = "partially_fulfilled";
            privacyRequest.revision = "3";
            res.writeHead(204).end();
          }
          return;
        }
        if (
          url.pathname ===
          "/admin/v1/referrals/00000000-0000-4000-8000-000000000931/admission-verification"
        ) {
          if (req.method === "POST") {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            const body = JSON.parse(raw);
            const key =
              body.type === "admission"
                ? "admission"
                : body.type === "successful_registration"
                  ? "successfulRegistration"
                  : null;
            if (!key || verificationHistory[key].status !== "unconfirmed") {
              res.writeHead(409).end(JSON.stringify({ error: "conflict" }));
              return;
            }
            const confirmedAt = "2026-01-01T00:00:00.123456Z";
            verificationHistory[key] = { status: "confirmed", confirmedBy: userId, confirmedAt };
            verificationHistory.items.push({
              id: String(verificationHistory.items.length + 1),
              type: body.type,
              actorId: userId,
              confirmedAt,
            });
            if (key === "successfulRegistration") rewardHistory.registrationConfirmed = true;
            res.writeHead(204).end();
          } else res.end(JSON.stringify(verificationHistory));
          return;
        }
        if (
          url.pathname ===
          "/admin/v1/referrals/00000000-0000-4000-8000-000000000931/reward-decision"
        ) {
          if (req.method === "POST") {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            const body = JSON.parse(raw);
            if (
              !body.rationale?.trim() ||
              (body.stage === "eligibility" && rewardHistory.qualification) ||
              (body.stage === "approval" && rewardHistory.qualification?.decision !== "qualified")
            ) {
              res.writeHead(409).end(JSON.stringify({ error: "conflict" }));
              return;
            }
            if (body.stage === "eligibility")
              rewardHistory.qualification = {
                id: "00000000-0000-4000-8000-000000000950",
                decision: body.outcome,
                approvalStatus: "pending",
                amount: "170.00",
                currency: "EUR",
                paid: false,
              };
            else rewardHistory.qualification.approvalStatus = body.outcome;
            rewardHistory.items.push({
              id: String(rewardHistory.items.length + 1),
              stage: body.stage,
              outcome: body.outcome,
              rationale: body.rationale,
              actorId: userId,
              decidedAt: "2026-01-01T00:00:00.123456Z",
            });
            res.writeHead(204).end();
          } else res.end(JSON.stringify(rewardHistory));
          return;
        }
        if (
          url.pathname === "/admin/v1/referrals/00000000-0000-4000-8000-000000000931/reward-payment"
        ) {
          if (req.method === "POST") {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            const body = JSON.parse(raw);
            if (
              !body.paidAt ||
              rewardHistory.qualification?.decision !== "qualified" ||
              rewardHistory.qualification?.approvalStatus !== "approved" ||
              rewardHistory.qualification?.paid
            ) {
              res.writeHead(409).end(JSON.stringify({ error: "conflict" }));
              return;
            }
            rewardHistory.qualification.paid = true;
            res.writeHead(204).end();
          } else {
            res.writeHead(405).end();
          }
          return;
        }
        if (url.pathname === "/admin/v1/referrals/00000000-0000-4000-8000-000000000931/review") {
          if (req.method === "POST") {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            const body = JSON.parse(raw);
            if (
              body.expectedStatus !== referralReviewHistory.status ||
              body.revision !== referralReviewHistory.revision
            ) {
              res.writeHead(409).end(JSON.stringify({ error: "conflict" }));
              return;
            }
            const valid =
              (referralReviewHistory.status === "pending" && body.nextStatus === "under_review") ||
              (referralReviewHistory.status === "under_review" &&
                ["approved", "rejected"].includes(body.nextStatus));
            if (!valid || !body.rationale?.trim()) {
              res.writeHead(400).end(JSON.stringify({ error: "invalid" }));
              return;
            }
            referralReviewHistory = {
              status: body.nextStatus,
              revision: String(Number(referralReviewHistory.revision) + 1),
              items: [
                ...referralReviewHistory.items,
                {
                  id: String(9007199254740993n + BigInt(referralReviewHistory.items.length)),
                  previousStatus: referralReviewHistory.status,
                  status: body.nextStatus,
                  rationale: body.rationale,
                  actorId: userId,
                  changedAt: "2026-01-01T00:00:00.123456Z",
                },
              ],
            };
            res.writeHead(204).end();
          } else res.end(JSON.stringify(referralReviewHistory));
          return;
        }
        if (url.pathname === "/admin/v1/duplicates/9007199254740993/review") {
          if (req.method === "POST") {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            const body = JSON.parse(raw);
            if (body.revision !== duplicateHistory.revision) {
              res.writeHead(409).end(JSON.stringify({ error: "conflict" }));
              return;
            }
            const id = String(duplicateHistory.items.length + 1);
            const correction = duplicateHistory.status !== "pending";
            duplicateHistory = {
              status: body.outcome,
              revision: id,
              nextBefore: null,
              items: [
                {
                  id,
                  actorId: userId,
                  occurredAt: "2026-01-01T00:00:00.123456Z",
                  eventType: correction
                    ? "duplicate.review_corrected"
                    : body.outcome === "pending"
                      ? "duplicate.review_inconclusive"
                      : "duplicate.reviewed",
                  previousStatus: duplicateHistory.status,
                  outcome: body.outcome,
                  rationale: body.rationale,
                  reference: body.reference,
                  previousDecisionId: correction ? duplicateHistory.revision : null,
                },
                ...duplicateHistory.items,
              ],
            };
            res.writeHead(204).end();
          } else res.end(JSON.stringify(duplicateHistory));
          return;
        }
        if (url.pathname === "/admin/v1/duplicates") {
          res.end(
            JSON.stringify({
              items: [
                {
                  id: "9007199254740993",
                  createdAt: "2026-01-01T00:00:00.123456Z",
                  referralReference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
                  matchedReferralReference: "FE-BBBBBBBBBBBBBBBBBBBBBBBB",
                  earlierSubmissionReference: "FE-BBBBBBBBBBBBBBBBBBBBBBBB",
                  earlierSubmissionAt: "2026-01-01T00:00:00.000000Z",
                  status: duplicateHistory.status,
                },
              ],
              nextCursor: null,
            }),
          );
          return;
        }
        if (url.pathname === "/admin/v1/settings/student-reward") {
          if (req.method === "PUT") {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            const body = JSON.parse(raw);
            assert.equal(body.approvalReference, "fixture-approval");
            if (body.revision !== studentSetting.revision) {
              res.writeHead(409).end(JSON.stringify({ error: "conflict" }));
              return;
            }
            studentSetting = {
              kind: "student_reward",
              amount: body.amount,
              currency: body.currency,
              revision: "2",
            };
          }
          res.end(JSON.stringify(studentSetting));
          return;
        }
        if (url.pathname === "/admin/v1/settings/partner-commission") {
          res.end(JSON.stringify(partnerSetting));
          return;
        }
        if (url.pathname === "/admin/v1/overview") {
          res.end(JSON.stringify({ paidTotals: [{ currency: "EUR", amount: "340.00" }] }));
          return;
        }
        if (url.pathname === "/admin/v1/audit") {
          res.end(
            JSON.stringify({
              items: [
                {
                  id: "123",
                  occurredAt: "2026-01-01T00:00:00.123456Z",
                  eventType: "referral.created",
                  entityType: "referral",
                  entityId: "00000000-0000-4000-8000-000000000931",
                  actorId: userId,
                },
              ],
              nextCursor: null,
            }),
          );
          return;
        }
        res.end(
          JSON.stringify({
            items: [
              {
                id: "00000000-0000-4000-8000-000000000931",
                createdAt: "2026-01-01T00:00:00.123456Z",
                reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
                status: "submitted",
                reviewStatus: "pending",
                reviewRevision: "0",
              },
            ],
            nextCursor: null,
          }),
        );
      }
    } else {
      res.writeHead(404).end(JSON.stringify({ error: "not found" }));
    }
  });
  const mockOrigin = await listen(mock);
  const oldEnv = Object.fromEntries(
    [
      "SUPABASE_URL",
      "SUPABASE_ANON_KEY",
      "VITE_API_ORIGIN",
      "ADMIN_SESSION_PROOF_SECRET",
      "ADMIN_READ_LOCAL_ENABLED",
      "ADMIN_SETTINGS_LOCAL_ENABLED",
      "ADMIN_DUPLICATES_LOCAL_ENABLED",
      "ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED",
      "ADMIN_ADMISSIONS_LOCAL_ENABLED",
      "ADMIN_REWARDS_LOCAL_ENABLED",
      "ADMIN_PRIVACY_REQUESTS_LOCAL_ENABLED",
    ].map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, {
    SUPABASE_URL: mockOrigin,
    SUPABASE_ANON_KEY: "fixture-public-key",
    VITE_API_ORIGIN: mockOrigin,
    ADMIN_SESSION_PROOF_SECRET: secret,
    ADMIN_READ_LOCAL_ENABLED: "true",
    ADMIN_SETTINGS_LOCAL_ENABLED: "true",
    ADMIN_DUPLICATES_LOCAL_ENABLED: "true",
    ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED: "true",
    ADMIN_ADMISSIONS_LOCAL_ENABLED: "true",
    ADMIN_REWARDS_LOCAL_ENABLED: "true",
    ADMIN_PRIVACY_REQUESTS_LOCAL_ENABLED: "true",
  });
  const portServer = createServer();
  const reservedOrigin = await listen(portServer);
  const port = Number(new URL(reservedOrigin).port);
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
    const page = await browser.newPage();
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return url.origin === reservedOrigin ? route.continue() : route.abort();
    });
    await page
      .context()
      .addCookies([
        { name: "franklyedu-referral-auth", value: "participant-fixture", url: reservedOrigin },
      ]);
    await page.goto(`${reservedOrigin}/admin`, { waitUntil: "networkidle" });
    await page.waitForURL("**/admin/login");
    assert.equal(await page.getByRole("link", { name: "FranklyEdu Global home" }).count(), 1);
    const login = async (password = "fixture-password") => {
      await page.getByLabel("Email").fill("fixture@example.test");
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
    };
    const loginResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && response.url().startsWith(reservedOrigin),
    );
    await login("wrong-password");
    const loginResponse = await loginResponsePromise;
    const loginRequest = loginResponse.request();
    assert.equal(loginResponse.status(), 401);
    const invalidAlert = page.getByRole("alert").getByText("Sign-in was not accepted.");
    await invalidAlert.waitFor();
    assert.match((await invalidAlert.getAttribute("class")) ?? "", /bg-red-50/);
    const headers = { ...loginRequest.headers(), origin: "https://untrusted.invalid" };
    delete headers.host;
    delete headers["content-length"];
    delete headers.cookie;
    delete headers["sec-fetch-site"];
    const callsBeforeCsrf = paths.length;
    const csrf = await page.request.post(loginRequest.url(), {
      headers,
      data: loginRequest.postData(),
    });
    assert.equal(csrf.status(), 403);
    assert.equal(paths.length, callsBeforeCsrf);
    const ambiguous = await page.request.post(loginRequest.url(), {
      headers: {
        ...headers,
        origin: reservedOrigin,
        cookie: "franklyedu-admin-provider-auth=one; franklyedu-admin-provider-auth=two",
      },
      data: loginRequest.postData(),
    });
    assert.equal(ambiguous.status(), 503);
    assert.match(await ambiguous.text(), /unavailable/);
    assert.equal(paths.length, callsBeforeCsrf);
    role = "participant";
    const forbiddenResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && response.url().startsWith(reservedOrigin),
    );
    await login();
    const forbiddenResponse = await forbiddenResponsePromise;
    assert.equal(forbiddenResponse.status(), 403);
    await page.getByRole("alert").getByText("Sign-in was not accepted.").waitFor();
    assert.equal(
      (await page.context().cookies()).some((cookie) => cookie.name === "franklyedu-admin-auth"),
      false,
    );
    role = "admin";
    await login();
    await page.waitForURL((url) => url.pathname === "/admin");
    await page.getByRole("heading", { name: "Programme Overview" }).waitFor();
    assert.ok(await page.getByText("FranklyEdu", { exact: true }).first().isVisible());
    await page.getByText("€340.00", { exact: true }).waitFor();
    await page.getByText("Referral Created", { exact: true }).waitFor();
    await page.goto(`${reservedOrigin}/admin/settings`, { waitUntil: "networkidle" });
    await page.locator("#settings").getByText("€170.00 EUR", { exact: true }).waitFor();
    await page.locator("#settings").getByText("Configuration pending", { exact: true }).waitFor();
    assert.ok(paths.includes("/admin/v1/settings/student-reward"));
    assert.ok(paths.includes("/admin/v1/settings/partner-commission"));
    privacyEnabled = true;
    await page.goto(`${reservedOrigin}/admin/privacy`, { waitUntil: "networkidle" });
    const privacy = page.locator("#privacy-requests");
    await privacy.getByRole("button", { name: /PR-00000017/ }).click();
    const resolution = privacy
      .locator("form")
      .filter({ has: page.getByRole("heading", { name: "Assignment and request status" }) })
      .locator("select");
    await resolution.waitFor();
    assert.equal(
      await resolution.locator('option[value="fulfilled"]').getAttribute("disabled"),
      "",
    );
    assert.equal(await resolution.inputValue(), "fulfilled");
    assert.equal(await privacy.getByRole("button", { name: "Resolve request" }).isDisabled(), true);
    await resolution.selectOption("partially_fulfilled");
    await privacy.getByRole("button", { name: "Resolve request" }).click();
    await privacy
      .getByText("Account closure cannot be fulfilled until access deactivation is implemented.", {
        exact: true,
      })
      .waitFor();
    await privacy.getByRole("button", { name: "Resolve request" }).click();
    await privacy.getByText(/Resolution: Partially Fulfilled/).waitFor();
    privacyEnabled = false;
    await page.goto(`${reservedOrigin}/admin/settings`, { waitUntil: "networkidle" });
    const studentForm = page.locator("#settings article").filter({
      has: page.getByRole("heading", { name: "Student referral reward", exact: true }),
    });
    await studentForm.getByLabel("Approved amount").fill("invalid");
    await studentForm.getByLabel("Management approval reference").fill("fixture-approval");
    await studentForm.getByRole("button", { name: "Save approved setting" }).click();
    await studentForm.getByText(/Enter a positive amount/).waitFor();
    await studentForm.getByLabel("Approved amount").fill("175.25");
    await studentForm.getByRole("button", { name: "Save approved setting" }).click();
    await page.getByRole("button", { name: "Confirm & save setting" }).click();
    await studentForm.getByText("€175.25 EUR", { exact: true }).waitFor();
    assert.equal(studentSetting.amount, "175.25");
    settingsOnly = true;
    await page.goto(`${reservedOrigin}/admin/settings`, { waitUntil: "networkidle" });
    await page.locator("#settings").getByText("€175.25 EUR", { exact: true }).waitFor();
    assert.equal(
      await page
        .locator("#settings")
        .getByRole("heading", { name: "Partner / agent commission" })
        .count(),
      0,
    );
    settingsOnly = false;
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${reservedOrigin}/admin?view=duplicates`, { waitUntil: "networkidle" });
    assert.equal(new URL(page.url()).pathname, "/admin/duplicates");
    await page
      .getByRole("button", { name: /^Actions for / })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "View read summary" }).click();
    const review = page.getByRole("region", { name: "Duplicate investigation" });
    await review.getByText("Current outcome: Pending").waitFor();
    await review.getByText(/This system does not check existing students or prior leads/).waitFor();
    await review.getByLabel("Outcome").selectOption("pending");
    await review.getByLabel("Non-sensitive rationale").fill("More evidence is needed");
    await review.getByLabel(/I confirm this pair-only review/).check();
    const reviewRequestPromise = page.waitForRequest(
      (request) => request.method() === "POST" && request.url().startsWith(reservedOrigin),
    );
    await review.getByRole("button", { name: "Record review" }).click();
    const reviewRequest = await reviewRequestPromise;
    await review.getByText("Review recorded in the audit history.").waitFor();
    const reviewHeaders = { ...reviewRequest.headers(), origin: "https://untrusted.invalid" };
    delete reviewHeaders.host;
    delete reviewHeaders["content-length"];
    delete reviewHeaders["sec-fetch-site"];
    const reviewCount = paths.filter((path) => path.endsWith("/review")).length;
    const reviewCsrf = await page.request.post(reviewRequest.url(), {
      headers: reviewHeaders,
      data: reviewRequest.postData(),
    });
    assert.equal(reviewCsrf.status(), 403);
    assert.equal(paths.filter((path) => path.endsWith("/review")).length, reviewCount);
    await review.getByLabel("Outcome").selectOption("confirmed_duplicate");
    await review
      .getByLabel("Non-sensitive rationale")
      .fill("External records support the same person");
    await review.getByLabel("External evidence reference (if available)").fill("case-1");
    await review.getByLabel(/I reviewed the evidence required/).check();
    await review.getByLabel(/I confirm this pair-only review/).check();
    await review.getByRole("button", { name: "Record review" }).click();
    await review.getByText("Current outcome: Confirmed Duplicate").waitFor();
    await review.getByLabel("Outcome").selectOption("not_duplicate");
    await review
      .getByLabel("Non-sensitive rationale")
      .fill("Original evidence reviewed and corrected");
    await review.getByLabel(/I reviewed the original evidence/).check();
    await review.getByLabel(/I confirm this pair-only review/).check();
    await review.getByRole("button", { name: "Record review" }).click();
    await review.getByText("Current outcome: Not Duplicate").waitFor();
    await review.getByText("Rationale: External records support the same person").waitFor();
    await review.getByLabel("Outcome").selectOption("pending");
    await review.getByLabel("Non-sensitive rationale").fill("Reopen for further review");
    await review.getByLabel(/I reviewed the original evidence/).check();
    await review.getByLabel(/I confirm this pair-only review/).check();
    await review.getByRole("button", { name: "Record review" }).click();
    await review.getByText("Current outcome: Pending").waitFor();
    await review.getByLabel("Outcome").selectOption("confirmed_duplicate");
    await review.getByLabel("Non-sensitive rationale").fill("Original evidence was reviewed again");
    await review.getByLabel(/I reviewed the original evidence/).check();
    await review.getByLabel(/I confirm this pair-only review/).check();
    await review.getByRole("button", { name: "Record review" }).click();
    await review.getByText("Current outcome: Confirmed Duplicate").waitFor();
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      referralReviewHistory = { status: "pending", revision: "0", items: [] };
      verificationHistory.admission = {
        status: "unconfirmed",
        confirmedBy: null,
        confirmedAt: null,
      };
      verificationHistory.successfulRegistration = {
        status: "unconfirmed",
        confirmedBy: null,
        confirmedAt: null,
      };
      verificationHistory.items.length = 0;
      rewardHistory = { registrationConfirmed: false, qualification: null, items: [] };
      await page.goto(`${reservedOrigin}/admin/referrals`, { waitUntil: "networkidle" });
      await page
        .getByRole("button", { name: /^Actions for / })
        .first()
        .click();
      await page.getByRole("menuitem", { name: "View read summary" }).click();
      const referralReview = page.getByRole("region", { name: "Referral review" });
      await referralReview.getByText("Review status: Pending · Revision 0").waitFor();
      await referralReview
        .getByLabel("Decision rationale")
        .fill("Start a separate review of the submission");
      await referralReview.getByLabel(/I confirm this transition/).check();
      await referralReview.getByRole("button", { name: "Start review" }).click();
      await referralReview.getByText("Review status: Under Review · Revision 1").waitFor();
      await referralReview
        .getByLabel("Decision rationale")
        .fill("The submitted referral is approved");
      await referralReview.getByLabel("Approve referral submission").check();
      await referralReview.getByLabel(/I confirm this transition/).check();
      await referralReview.getByRole("button", { name: "Record final decision" }).click();
      await referralReview.getByText("Review status: Approved · Revision 2").waitFor();
      await referralReview
        .getByText("This decision applies only to referral review.", { exact: false })
        .waitFor();
      const verification = page.getByRole("region", {
        name: "Manual admission and successful-registration confirmation",
      });
      for (const [label, success] of [
        [
          "university admission",
          "University admission confirmation recorded in the audit history.",
        ],
        [
          "successful registration",
          "Successful registration confirmation recorded in the audit history.",
        ],
      ]) {
        await verification.getByRole("button", { name: `Confirm ${label}` }).click();
        const record = verification.getByRole("button", { name: "Record confirmation" });
        assert.equal(await record.isDisabled(), true);
        await verification.getByLabel(/I confirmed this outcome directly/).check();
        await record.click();
        await verification.getByText(success).waitFor();
      }
      assert.equal(verificationHistory.items.length, 2);
      await page.getByRole("button", { name: "Close summary" }).click();
      await page
        .getByRole("button", { name: /^Actions for / })
        .first()
        .click();
      await page.getByRole("menuitem", { name: "View read summary" }).click();
      const reward = page.getByRole("region", { name: "Reward decision" });
      await reward.getByText("Registration: Confirmed").waitFor();
      await reward.locator("select").selectOption("qualified");
      await reward
        .getByLabel("Non-sensitive rationale")
        .fill("Registration confirmed and reviewed");
      await reward.getByLabel(/I confirm this decision/).check();
      await reward.getByRole("button", { name: "Record decision" }).click();
      await page.getByRole("button", { name: "Confirm & record decision" }).click();
      await reward.getByText(/Eligibility: Qualified · Approval: Pending/).waitFor();
      await reward.locator("select").selectOption("approved");
      await reward.getByLabel("Non-sensitive rationale").fill("Reward approval reviewed");
      await reward.getByLabel(/I confirm this decision/).check();
      await reward.getByRole("button", { name: "Record decision" }).click();
      await page.getByRole("button", { name: "Confirm & record decision" }).click();
      await reward.getByText(/Approval: Approved.*Payment: Not recorded/).waitFor();
      await reward.getByLabel("Payment date").fill("2026-01-01");
      await reward.getByLabel("Internal reference (optional)").fill("OFFLINE-REF-001");
      await reward.getByLabel(/has already occurred/).check();
      await reward.getByRole("button", { name: "Record offline payment" }).click();
      await page.getByRole("button", { name: "Confirm & record payment" }).click();
      await reward.getByText(/Approval: Approved.*Payment: Recorded/).waitFor();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        `Referral, verification and reward workflow must not overflow at ${width}px.`,
      );
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`${reservedOrigin}/admin`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Programme Overview" }).waitFor();
    assert.equal(await page.getByText("Unavailable", { exact: true }).count(), 5);
    await page.goto(`${reservedOrigin}/admin/referrals`, { waitUntil: "networkidle" });
    await page.getByText("FE-AAAAAAAAAAAAAAAAAAAAAAAA").first().waitFor();
    await page
      .getByRole("button", { name: /^Actions for / })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "View read summary" }).click();
    await page.getByText("Local database record.", { exact: true }).waitFor();
    assert.equal(await page.getByText("Synthetic, read-only record.", { exact: false }).count(), 0);
    await page.getByRole("button", { name: "Close summary" }).click();
    assert.ok(paths.includes("/admin/v1/referrals"));
    assert.ok((await page.content()).includes("Local database"));
    assert.ok(!(await page.content()).includes(token));
    const cookies = await page.context().cookies();
    assert.ok(cookies.some((cookie) => cookie.name === "franklyedu-admin-auth" && cookie.httpOnly));
    assert.ok(
      cookies.some(
        (cookie) => cookie.name.startsWith("franklyedu-admin-provider-auth") && cookie.httpOnly,
      ),
    );
    assert.ok(
      cookies.some(
        (cookie) =>
          cookie.name === "franklyedu-referral-auth" && cookie.value === "participant-fixture",
      ),
    );
    const providerCookies = cookies
      .filter((cookie) => cookie.name.startsWith("franklyedu-admin-provider-auth"))
      .sort((a, b) => a.name.localeCompare(b.name));
    const encoded = providerCookies.map((cookie) => cookie.value).join("");
    assert.ok(encoded.startsWith("base64-"));
    const stored = JSON.parse(Buffer.from(encoded.slice(7), "base64url").toString("utf8"));
    await page.context().clearCookies({ name: /^franklyedu-admin-provider-auth(?:\.\d+)?$/ });
    await page.context().addCookies([
      {
        name: "franklyedu-admin-provider-auth",
        value: `base64-${Buffer.from(JSON.stringify({ ...stored, expires_at: 1 })).toString("base64url")}`,
        url: reservedOrigin,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    await page.goto(`${reservedOrigin}/admin/referrals`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Referrals", exact: true }).waitFor();
    await page.getByText("FE-AAAAAAAAAAAAAAAAAAAAAAAA").first().waitFor();
    assert.ok(paths.filter((path) => path === "/auth/v1/token").length >= 4);
    const refreshedCookies = (await page.context().cookies())
      .filter((cookie) => cookie.name.startsWith("franklyedu-admin-provider-auth"))
      .sort((a, b) => a.name.localeCompare(b.name));
    const refreshed = refreshedCookies.map((cookie) => cookie.value).join("");
    assert.equal(
      JSON.parse(Buffer.from(refreshed.slice(7), "base64url").toString("utf8")).refresh_token,
      "fixture-rotated-token",
    );
    await page
      .context()
      .addCookies([
        { name: "franklyedu-admin-auth", value: "forged", url: reservedOrigin, httpOnly: true },
      ]);
    await page.goto(`${reservedOrigin}/admin`, { waitUntil: "networkidle" });
    await page.waitForURL("**/admin/login");
    await login();
    await page.getByRole("heading", { name: "Programme Overview" }).waitFor();
    failAuthorization = true;
    await page.goto(`${reservedOrigin}/admin`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Admin workspace unavailable" }).waitFor();
    assert.equal(await page.locator("[data-admin-record]").count(), 0);
    failAuthorization = false;
    await page.goto(`${reservedOrigin}/admin/login`, { waitUntil: "networkidle" });
    await login();
    await page.getByRole("heading", { name: "Programme Overview" }).waitFor();
    role = "participant";
    await page.goto(`${reservedOrigin}/admin`, { waitUntil: "networkidle" });
    await page.waitForURL("**/admin/login");
    role = "admin";
    await login();
    await page.getByRole("heading", { name: "Programme Overview" }).waitFor();
    timeOffset = 305_000;
    await page.goto(`${reservedOrigin}/admin`, { waitUntil: "networkidle" });
    await page.waitForURL("**/admin/login");
    timeOffset = 0;
    await login();
    await page.getByRole("heading", { name: "Programme Overview" }).waitFor();
    active = false;
    await page.goto(`${reservedOrigin}/admin`, { waitUntil: "networkidle" });
    await page.waitForURL("**/admin/login");
    active = true;
    await login();
    await page.getByRole("heading", { name: "Programme Overview" }).waitFor();
    await page.locator("[data-admin-sidebar]").getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/admin/login");
    await page.waitForLoadState("networkidle");
    assert.ok(
      (await page.context().cookies()).some((cookie) => cookie.name === "franklyedu-referral-auth"),
    );
    assert.equal(
      (await page.context().cookies()).some((cookie) =>
        cookie.name.startsWith("franklyedu-admin-"),
      ),
      false,
    );
    await login();
    await page.getByRole("heading", { name: "Programme Overview" }).waitFor();
    failLogout = true;
    await page.locator("[data-admin-sidebar]").getByRole("button", { name: "Sign out" }).click();
    await page
      .getByRole("alert")
      .getByText(/provider sign-out could not be confirmed/)
      .waitFor();
    assert.equal(
      (await page.context().cookies()).some((cookie) =>
        cookie.name.startsWith("franklyedu-admin-"),
      ),
      false,
    );
    assert.equal(
      paths.some((path) => path.includes("participant")),
      false,
    );
    console.log(
      "Admin login, proof expiry, revocation, logout and participant isolation passed with loopback mocks.",
    );
  } catch (error) {
    console.error("Mock request paths:", paths);
    throw error;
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
