import assert from "node:assert/strict";
import { createServer } from "node:http";
import { describe, it } from "node:test";
import { createApiApp } from "../dist/src/app.js";
import {
  StudentApplicationAccountSuspendedError,
  StudentApplicationDuplicateError,
  StudentApplicationEmailUnverifiedError,
  StudentApplicationIdempotencyConflictError,
  StudentApplicationRateLimitedError,
  hashStudentApplicationSubmission,
  parseIdempotencyKey,
  parseStudentApplicationReference,
  parseStudentApplicationSubmission,
} from "../dist/src/applications.js";

async function withServer(app, fn) {
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const validPayload = {
  destinationSlug: "turkey",
  universitySlug: "istanbul-medipol-university",
  courseSlug: "computer-engineering",
  universityName: "Istanbul Medipol University",
  courseTitle: "Computer Engineering",
  studyLevel: "bachelors",
  intake: "Fall 2026",
  applicantName: "Ada Student",
  applicantPhone: "+905551112233",
  applicantNationality: "Nigeria",
  documentChecklist: {
    passport: true,
    transcript: true,
    diploma: false,
  },
  applicantNotes: "Looking for English-taught option.",
  locale: "en",
};

describe("Student application parsers & hashing", () => {
  it("validates idempotency keys and references strictly", () => {
    assert.equal(parseIdempotencyKey("idem-key-123456"), "idem-key-123456");
    assert.equal(parseIdempotencyKey("short"), null);
    assert.equal(parseIdempotencyKey("has spaces here"), null);
    assert.equal(
      parseStudentApplicationReference("fe-app-20261206-abc123"),
      "FE-APP-20261206-ABC123",
    );
    assert.equal(parseStudentApplicationReference("INVALID-REF"), null);
  });

  it("parses valid submissions and rejects unknown keys or invalid checklist values", () => {
    const parsed = parseStudentApplicationSubmission(validPayload);
    assert.ok(parsed);
    assert.equal(parsed.destinationSlug, "turkey");
    assert.equal(parsed.studyLevel, "bachelors");

    assert.equal(
      parseStudentApplicationSubmission({ ...validPayload, extra: "nope" }),
      null,
    );
    assert.equal(
      parseStudentApplicationSubmission({
        ...validPayload,
        documentChecklist: { passport: "yes" },
      }),
      null,
    );
    assert.equal(
      parseStudentApplicationSubmission({
        ...validPayload,
        studyLevel: "postdoc",
      }),
      null,
    );
  });

  it("hashes equivalent payloads deterministically regardless of checklist key order", () => {
    const a = parseStudentApplicationSubmission({
      ...validPayload,
      documentChecklist: { transcript: true, passport: true },
    });
    const b = parseStudentApplicationSubmission({
      ...validPayload,
      documentChecklist: { passport: true, transcript: true },
    });
    assert.ok(a && b);
    assert.equal(
      hashStudentApplicationSubmission(a),
      hashStudentApplicationSubmission(b),
    );
  });
});

describe("Account student applications endpoints", () => {
  const sampleSummary = {
    id: "app-1",
    reference: "FE-APP-20261206-AB12CD",
    destinationSlug: "turkey",
    universitySlug: "istanbul-medipol-university",
    courseSlug: "computer-engineering",
    universityName: "Istanbul Medipol University",
    courseTitle: "Computer Engineering",
    studyLevel: "bachelors",
    intake: "Fall 2026",
    status: "submitted",
    advisorNote: null,
    locale: "en",
    createdAt: "2026-12-06T12:00:00Z",
    updatedAt: "2026-12-06T12:00:00Z",
  };

  const sampleDetail = {
    ...sampleSummary,
    applicantName: "Ada Student",
    applicantEmail: "ada@example.test",
    applicantPhone: "+905551112233",
    applicantNationality: "Nigeria",
    documentChecklist: { passport: true, transcript: true },
    applicantNotes: "Looking for English-taught option.",
    statusHistory: [
      {
        id: 1,
        fromStatus: null,
        toStatus: "submitted",
        actorRole: "student",
        visibleNote: "Application request received.",
        createdAt: "2026-12-06T12:00:00Z",
      },
    ],
  };

  function makeApp(overrides = {}) {
    return createApiApp({
      allowedOrigins: new Set(["http://localhost:3000"]),
      checkDatabase: async () => true,
      verifyAccessToken: async (token) =>
        token === "valid-token" ? "user-123" : null,
      getStudentApplications: async () => [sampleSummary],
      getStudentApplicationDetail: async (_token, ref) =>
        ref === sampleDetail.reference ? sampleDetail : null,
      submitStudentApplication: async () => ({
        id: "app-1",
        reference: "FE-APP-20261206-AB12CD",
        status: "submitted",
        createdAt: "2026-12-06T12:00:00Z",
        idempotentReplay: false,
      }),
      ...overrides,
    });
  }

  it("requires authentication for list, detail, and submit endpoints", async () => {
    await withServer(makeApp(), async (baseUrl) => {
      assert.equal((await fetch(`${baseUrl}/account/applications`)).status, 401);
      assert.equal(
        (await fetch(`${baseUrl}/account/applications/FE-APP-20261206-AB12CD`))
          .status,
        401,
      );
      const submitRes = await fetch(`${baseUrl}/account/applications`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "idem-key-000001",
        },
        body: JSON.stringify(validPayload),
      });
      assert.equal(submitRes.status, 401);
    });
  });

  it("lists applications and returns detail with status history for authenticated user", async () => {
    await withServer(makeApp(), async (baseUrl) => {
      const listRes = await fetch(`${baseUrl}/account/applications`, {
        headers: { Authorization: "Bearer valid-token" },
      });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.headers.get("cache-control"), "no-store");
      const listBody = await listRes.json();
      assert.equal(listBody.applications.length, 1);
      assert.equal(listBody.applications[0].reference, "FE-APP-20261206-AB12CD");

      const detailRes = await fetch(
        `${baseUrl}/account/applications/FE-APP-20261206-AB12CD`,
        { headers: { Authorization: "Bearer valid-token" } },
      );
      assert.equal(detailRes.status, 200);
      const detailBody = await detailRes.json();
      assert.equal(detailBody.application.statusHistory.length, 1);

      const missingRes = await fetch(
        `${baseUrl}/account/applications/FE-APP-20261206-999999`,
        { headers: { Authorization: "Bearer valid-token" } },
      );
      assert.equal(missingRes.status, 404);

      const invalidRefRes = await fetch(
        `${baseUrl}/account/applications/bad-ref`,
        { headers: { Authorization: "Bearer valid-token" } },
      );
      assert.equal(invalidRefRes.status, 400);
    });
  });

  it("requires Idempotency-Key and returns 201 on create / 200 on idempotent replay", async () => {
    await withServer(makeApp(), async (baseUrl) => {
      const missingKeyRes = await fetch(`${baseUrl}/account/applications`, {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(validPayload),
      });
      assert.equal(missingKeyRes.status, 400);

      const createRes = await fetch(`${baseUrl}/account/applications`, {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-token",
          "Content-Type": "application/json",
          "Idempotency-Key": "idem-key-create-1",
        },
        body: JSON.stringify(validPayload),
      });
      assert.equal(createRes.status, 201);
      const createBody = await createRes.json();
      assert.equal(createBody.application.reference, "FE-APP-20261206-AB12CD");
    });

    const replayApp = makeApp({
      submitStudentApplication: async () => ({
        id: "app-1",
        reference: "FE-APP-20261206-AB12CD",
        status: "submitted",
        createdAt: "2026-12-06T12:00:00Z",
        idempotentReplay: true,
      }),
    });
    await withServer(replayApp, async (baseUrl) => {
      const replayRes = await fetch(`${baseUrl}/account/applications`, {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-token",
          "Content-Type": "application/json",
          "Idempotency-Key": "idem-key-create-1",
        },
        body: JSON.stringify(validPayload),
      });
      assert.equal(replayRes.status, 200);
      const replayBody = await replayRes.json();
      assert.equal(replayBody.application.idempotentReplay, true);
    });
  });

  it("maps domain errors to exact HTTP statuses and error codes", async () => {
    const cases = [
      [new StudentApplicationDuplicateError(), 409, "duplicate_active_application"],
      [new StudentApplicationIdempotencyConflictError(), 409, "idempotency_conflict"],
      [new StudentApplicationRateLimitedError(), 429, "application_rate_limited"],
      [new StudentApplicationEmailUnverifiedError(), 403, "email_verification_required"],
      [new StudentApplicationAccountSuspendedError(), 403, "account_suspended"],
    ];

    for (const [err, expectedStatus, expectedError] of cases) {
      const app = makeApp({
        submitStudentApplication: async () => {
          throw err;
        },
      });
      await withServer(app, async (baseUrl) => {
        const res = await fetch(`${baseUrl}/account/applications`, {
          method: "POST",
          headers: {
            Authorization: "Bearer valid-token",
            "Content-Type": "application/json",
            "Idempotency-Key": "idem-key-err-test",
          },
          body: JSON.stringify(validPayload),
        });
        assert.equal(res.status, expectedStatus);
        const body = await res.json();
        assert.equal(body.error, expectedError);
      });
    }
  });
});
