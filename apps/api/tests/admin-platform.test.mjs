import assert from "node:assert/strict";
import { createServer } from "node:http";
import { describe, it } from "node:test";
import { createApiApp } from "../dist/src/app.js";
import {
  AdminPlatformConflictError,
  AdminPlatformDeniedError,
  parseAdminApplicationStatusUpdate,
  parseAdminSessionRevokeBody,
  parseAdminUserStatusUpdate,
  parsePagination,
} from "../dist/src/admin-platform.js";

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

const adminId = "61111111-1111-4111-8111-111111111111";
const userId = "62222222-2222-4222-8222-222222222222";
const appId = "73333333-3333-4333-8333-333333333333";
const sessionId = "84444444-4444-4444-8444-444444444444";

describe("Phase 4 Admin Platform parsers", () => {
  it("enforces pagination limits and strict payload schemas", () => {
    assert.deepEqual(parsePagination({}), { limit: 25, offset: 0 });
    assert.equal(parsePagination({ limit: "101" }), null);
    assert.equal(parsePagination({ offset: "-1" }), null);

    assert.deepEqual(
      parseAdminUserStatusUpdate({ status: "suspended", reason: "Policy breach" }),
      { status: "suspended", reason: "Policy breach" },
    );
    assert.equal(
      parseAdminUserStatusUpdate({ status: "suspended", reason: "no" }),
      null,
    );
    assert.equal(
      parseAdminUserStatusUpdate({ status: "erased", reason: "Invalid" }),
      null,
    );

    assert.deepEqual(
      parseAdminApplicationStatusUpdate({
        status: "under_review",
        visibleNote: "Review started.",
        advisorNote: "Strong grades.",
      }),
      {
        status: "under_review",
        visibleNote: "Review started.",
        advisorNote: "Strong grades.",
      },
    );
    assert.equal(
      parseAdminApplicationStatusUpdate({ status: "unknown" }),
      null,
    );

    assert.deepEqual(
      parseAdminSessionRevokeBody({ reason: "Compromised device" }),
      { reason: "Compromised device" },
    );
    assert.equal(parseAdminSessionRevokeBody({ reason: "x" }), null);
  });
});

describe("Phase 4 Admin Platform routes (/admin/v1/users|applications|sessions|activity)", () => {
  function makeApp(capabilities, overrides = {}) {
    return createApiApp({
      allowedOrigins: new Set(["http://localhost:3000"]),
      checkDatabase: async () => true,
      verifyAccessToken: async (token) =>
        token === "admin-jwt" ? adminId : null,
      resolveAdminSession: async (cred) =>
        cred === "admin-proof"
          ? { actorId: adminId, userAccessToken: "admin-jwt", capabilities }
          : null,
      adminPlatformOperations: {
        listUsers: async () => ({
          items: [
            {
              userId,
              fullName: "Ada Student",
              email: "ada@example.test",
              phone: "+905551112233",
              nationality: "Nigeria",
              preferredLocale: "en",
              accountStatus: "active",
              emailVerified: true,
              referralEnrolled: false,
              referralRole: null,
              applicationCount: 1,
              privacyErasedAt: null,
              createdAt: "2026-12-06T00:00:00Z",
              updatedAt: "2026-12-06T00:00:00Z",
            },
          ],
          totalCount: 1,
          limit: 25,
          offset: 0,
        }),
        getUserDetail: async (_ctx, id) =>
          id === userId
            ? {
                userId,
                fullName: "Ada Student",
                email: "ada@example.test",
                phone: "+905551112233",
                nationality: "Nigeria",
                preferredLocale: "en",
                accountStatus: "active",
                emailVerified: true,
                referralEnrolled: false,
                referralRole: null,
                privacyErasedAt: null,
                createdAt: "2026-12-06T00:00:00Z",
                updatedAt: "2026-12-06T00:00:00Z",
                activeSessionCount: 1,
                applicationCount: 1,
                recentApplications: [],
              }
            : null,
        setUserStatus: async () => ({
          userId,
          accountStatus: "suspended",
          revokedSessions: 1,
        }),
        listApplications: async () => ({
          items: [
            {
              id: appId,
              reference: "FE-APP-20261207-ABC123",
              userId,
              destinationSlug: "northern-cyprus",
              universitySlug: "eastern-mediterranean-university",
              courseSlug: null,
              universityName: "Eastern Mediterranean University",
              courseTitle: "Computer Engineering",
              studyLevel: "bachelors",
              intake: "January 2027",
              applicantName: "Ada Student",
              applicantEmail: "ada@example.test",
              status: "submitted",
              advisorNote: null,
              locale: "en",
              createdAt: "2026-12-07T08:00:00Z",
              updatedAt: "2026-12-07T08:00:00Z",
            },
          ],
          totalCount: 1,
          limit: 25,
          offset: 0,
        }),
        getApplicationDetail: async (_ctx, id) =>
          id === appId
            ? {
                id: appId,
                reference: "FE-APP-20261207-ABC123",
                userId,
                destinationSlug: "northern-cyprus",
                universitySlug: "eastern-mediterranean-university",
                courseSlug: null,
                universityName: "Eastern Mediterranean University",
                courseTitle: "Computer Engineering",
                studyLevel: "bachelors",
                intake: "January 2027",
                applicantName: "Ada Student",
                applicantEmail: "ada@example.test",
                applicantPhone: "+905551112233",
                applicantNationality: "Nigeria",
                documentChecklist: { passport: true },
                applicantNotes: "Looking forward to Fall.",
                advisorNote: null,
                status: "submitted",
                locale: "en",
                createdAt: "2026-12-07T08:00:00Z",
                updatedAt: "2026-12-07T08:00:00Z",
                statusHistory: [],
                internalNotes: [],
              }
            : null,
        updateApplicationStatus: async () => ({
          id: appId,
          reference: "FE-APP-20261207-ABC123",
          fromStatus: "submitted",
          toStatus: "under_review",
          updatedAt: "2026-12-07T10:00:00Z",
        }),
        addApplicationInternalNote: async (_ctx, id, note) => ({
          id: 501,
          applicationId: id,
          authorUserId: adminId,
          note,
          createdAt: "2026-12-07T10:15:00Z",
        }),
        listSessions: async () => ({
          items: [
            {
              sessionId,
              userId,
              userEmail: "ada@example.test",
              userFullName: "Ada Student",
              createdAt: "2026-12-07T08:00:00Z",
              updatedAt: "2026-12-07T09:00:00Z",
              notAfter: "2026-12-14T08:00:00Z",
              userAgent: "Chrome Desktop",
              isOwnSession: false,
            },
          ],
          totalCount: 1,
          limit: 25,
          offset: 0,
        }),
        revokeSession: async () => ({
          sessionId,
          targetUserId: userId,
          revoked: true,
        }),
        listActivity: async () => ({
          items: [
            {
              id: 101,
              eventType: "application.submitted",
              entityType: "student_application",
              entityId: appId,
              actorUserId: userId,
              metadata: { reference: "FE-APP-20261207-ABC123" },
              occurredAt: "2026-12-07T08:00:00Z",
            },
          ],
          totalCount: 1,
          limit: 25,
          offset: 0,
        }),
        ...overrides,
      },
    });
  }

  it("denies access (403) when specific capability is missing", async () => {
    const app = makeApp(["dashboard.overview.read"]);
    await withServer(app, async (baseUrl) => {
      const headers = {
        Authorization: "Bearer admin-proof",
        "x-admin-user-token": "admin-jwt",
      };
      assert.equal((await fetch(`${baseUrl}/admin/v1/users`, { headers })).status, 403);
      assert.equal((await fetch(`${baseUrl}/admin/v1/applications`, { headers })).status, 403);
      assert.equal((await fetch(`${baseUrl}/admin/v1/sessions`, { headers })).status, 403);
      assert.equal((await fetch(`${baseUrl}/admin/v1/activity`, { headers })).status, 403);
    });
  });

  it("serves users, applications, sessions, and activity when capabilities are granted", async () => {
    const app = makeApp([
      "users.list.read",
      "users.status.manage",
      "applications.list.read",
      "applications.status.update",
      "sessions.list.read",
      "sessions.revoke",
      "audit.history.read",
    ]);
    await withServer(app, async (baseUrl) => {
      const headers = {
        Authorization: "Bearer admin-proof",
        "x-admin-user-token": "admin-jwt",
        "Content-Type": "application/json",
      };

      const usersRes = await fetch(`${baseUrl}/admin/v1/users`, { headers });
      assert.equal(usersRes.status, 200);
      assert.equal(usersRes.headers.get("cache-control"), "no-store");
      assert.equal((await usersRes.json()).items.length, 1);

      const userDetailRes = await fetch(`${baseUrl}/admin/v1/users/${userId}`, { headers });
      assert.equal(userDetailRes.status, 200);

      const suspendRes = await fetch(`${baseUrl}/admin/v1/users/${userId}/status`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "suspended", reason: "Compliance hold" }),
      });
      assert.equal(suspendRes.status, 200);
      assert.equal((await suspendRes.json()).revokedSessions, 1);

      const appsRes = await fetch(`${baseUrl}/admin/v1/applications`, { headers });
      assert.equal(appsRes.status, 200);
      assert.equal((await appsRes.json()).items[0].reference, "FE-APP-20261207-ABC123");

      const appStatusRes = await fetch(
        `${baseUrl}/admin/v1/applications/${appId}/status`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status: "under_review",
            visibleNote: "Documents under review.",
            advisorNote: "Applicant-visible update.",
          }),
        },
      );
      assert.equal(appStatusRes.status, 200);
      assert.equal((await appStatusRes.json()).toStatus, "under_review");

      const internalNoteRes = await fetch(
        `${baseUrl}/admin/v1/applications/${appId}/internal-notes`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ note: "Admin-only internal review note." }),
        },
      );
      assert.equal(internalNoteRes.status, 201);
      assert.equal(
        (await internalNoteRes.json()).note.note,
        "Admin-only internal review note.",
      );

      const sessRes = await fetch(`${baseUrl}/admin/v1/sessions`, { headers });
      assert.equal(sessRes.status, 200);
      const sessBody = await sessRes.json();
      assert.equal(sessBody.items[0].sessionId, sessionId);
      assert.equal("ip" in sessBody.items[0], false, "Must never expose raw IP address");

      const revokeRes = await fetch(
        `${baseUrl}/admin/v1/sessions/${sessionId}/revoke`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ reason: "Suspicious activity" }),
        },
      );
      assert.equal(revokeRes.status, 200);
      assert.equal((await revokeRes.json()).revoked, true);

      const actRes = await fetch(`${baseUrl}/admin/v1/activity`, { headers });
      assert.equal(actRes.status, 200);
      assert.equal((await actRes.json()).items[0].eventType, "application.submitted");
    });
  });

  it("maps domain conflicts (409) and self-review denials (403) safely", async () => {
    const app = makeApp(["applications.status.update", "users.status.manage"], {
      updateApplicationStatus: async () => {
        throw new AdminPlatformConflictError("Invalid application status transition.");
      },
      setUserStatus: async () => {
        throw new AdminPlatformDeniedError("Administrators cannot change their own account status.");
      },
    });
    await withServer(app, async (baseUrl) => {
      const headers = {
        Authorization: "Bearer admin-proof",
        "x-admin-user-token": "admin-jwt",
        "Content-Type": "application/json",
      };
      const conflictRes = await fetch(
        `${baseUrl}/admin/v1/applications/${appId}/status`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ status: "enrolled" }),
        },
      );
      assert.equal(conflictRes.status, 409);

      const deniedRes = await fetch(`${baseUrl}/admin/v1/users/${adminId}/status`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "suspended", reason: "Self test" }),
      });
      assert.equal(deniedRes.status, 403);
    });
  });
});
