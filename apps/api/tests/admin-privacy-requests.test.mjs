import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createApiApp } from "../dist/src/app.js";
import {
  PrivacyRequestConflict,
  PrivacyRequestClosureUnavailable,
  parsePrivacyErasure,
  parsePrivacyRequestCreate,
  parsePrivacyRequestListQuery,
  parsePrivacyRequestUpdate,
  parsePrivacyIdentityVerification,
  validatePrivacyDataActionResult,
  validatePrivacyRequestHistory,
  validatePrivacyRequestPage,
} from "../dist/src/admin-privacy-requests.js";
import { createAdminPostgresPrivacyRequests } from "../dist/src/admin-postgres-privacy-requests.js";

const managerId = "11111111-1111-4111-8111-111111111111";
const technicalId = "22222222-2222-4222-8222-222222222222";
const caseNumber = "17";
const participantId = "33333333-3333-4333-8333-333333333333";
const proof = "synthetic-admin-session";
const token = "synthetic-verified-user-jwt";
const baseHeaders = {
  authorization: `Bearer ${proof}`,
  "x-admin-user-token": token,
};
const receivedAt = "2026-11-25T10:00:00.123456Z";

function summary(overrides = {}) {
  return {
    caseNumber,
    reference: "PR-00000017",
    requestType: "erasure",
    status: "in_progress",
    receivedAt,
    assignedAdminId: managerId,
    resolutionCode: null,
    identityVerified: true,
    verifiedSubjectType: "participant",
    verifiedSubjectId: participantId,
    revision: "2",
    ...overrides,
  };
}

function history(overrides = {}) {
  return {
    request: summary(),
    items: [
      {
        id: "1",
        eventType: "created",
        previousStatus: null,
        status: "received",
        previousAssignedAdminId: null,
        assignedAdminId: null,
        resolutionCode: null,
        actorId: managerId,
        occurredAt: receivedAt,
      },
      {
        id: "2",
        eventType: "identity_verified",
        previousStatus: "received",
        status: "received",
        previousAssignedAdminId: null,
        assignedAdminId: null,
        resolutionCode: null,
        actorId: managerId,
        occurredAt: receivedAt,
      },
      {
        id: "3",
        eventType: "updated",
        previousStatus: "received",
        status: "in_progress",
        previousAssignedAdminId: null,
        assignedAdminId: technicalId,
        resolutionCode: null,
        actorId: managerId,
        occurredAt: receivedAt,
      },
    ],
    dataActions: [],
    ...overrides,
  };
}

function requestPage(items) {
  return { items };
}

async function withServer(run) {
  let actorId = managerId;
  let capabilities = ["privacy.requests.read", "privacy.requests.manage"];
  let closureUnavailable = false;
  const calls = [];
  const operations = {
    list: async (context, before, limit) => {
      calls.push({
        operation: "list",
        actorId: context.actorId,
        before,
        limit,
      });
      return requestPage([
        summary({ caseNumber: "18", reference: "PR-00000018" }),
        summary({ caseNumber: "17", reference: "PR-00000017" }),
        summary({ caseNumber: "16", reference: "PR-00000016" }),
      ]);
    },
    history: async (context, id) => {
      calls.push({ operation: "history", actorId: context.actorId, id });
      return history();
    },
    create: async (context, type) => {
      calls.push({ operation: "create", actorId: context.actorId, type });
      return {
        caseNumber: "19",
        reference: "PR-00000019",
        status: "received",
        revision: "0",
      };
    },
    verifyIdentity: async (context, id, subjectType, subjectId) => {
      calls.push({
        operation: "verify",
        actorId: context.actorId,
        id,
        subjectType,
        subjectId,
      });
    },
    update: async (context, id, input) => {
      calls.push({ operation: "update", actorId: context.actorId, id, input });
      if (closureUnavailable) throw new PrivacyRequestClosureUnavailable();
      if (input.expectedRevision !== "2") throw new PrivacyRequestConflict();
    },
    erase: async (context, id) => {
      calls.push({ operation: "erase", actorId: context.actorId, id });
      return {
        actionId: "7",
        subjectType: "participant",
        changedFields: ["referred_student_name", "referred_student_email"],
        occurredAt: receivedAt,
      };
    },
  };
  const server = createServer(
    createApiApp({
      allowedOrigins: new Set(),
      checkDatabase: async () =>
        assert.fail("This test must not use a database."),
      verifyAccessToken: async (value) => (value === token ? actorId : null),
      resolveAdminSession: async (value) =>
        value === proof
          ? { actorId, userAccessToken: token, capabilities }
          : null,
      adminPrivacyRequestOperations: operations,
      authSessionRateLimit: { limit: 1000, windowMs: 60_000 },
    }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    await run(`http://127.0.0.1:${address.port}/admin/v1`, {
      calls,
      setActor(id, assignedCapabilities) {
        actorId = id;
        capabilities = assignedCapabilities;
      },
      setClosureUnavailable(value) {
        closureUnavailable = value;
      },
    });
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, "close");
  }
}

test("closure guard errors are exposed distinctly without bypassing authorization", async () => {
  await withServer(async (base, state) => {
    state.setClosureUnavailable(true);
    const body = {
      expectedRevision: "2",
      nextStatus: "resolved",
      assignedAdminId: technicalId,
      resolutionCode: "fulfilled",
    };
    const response = await fetch(`${base}/privacy-requests/17/update`, {
      method: "POST",
      headers: { ...baseHeaders, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
      error:
        "Account closure cannot be fulfilled until access deactivation is implemented.",
      code: "account_closure_unavailable",
    });
    state.setActor(technicalId, ["privacy.requests.read"]);
    assert.equal(
      (
        await fetch(`${base}/privacy-requests/17/update`, {
          method: "POST",
          headers: { ...baseHeaders, "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      ).status,
      403,
    );
    assert.equal(
      state.calls.filter((call) => call.operation === "update").length,
      1,
    );
  });
});

test("postgres adapter maps the closure guard and rolls back the transaction", async () => {
  const statements = [];
  let released = false;
  const client = {
    async query(statement) {
      statements.push(statement);
      if (statement.includes("referral_privacy_request_update")) {
        const error = new Error("Synthetic closure guard");
        error.code = "P1202";
        throw error;
      }
      return { rows: [] };
    },
    release() {
      released = true;
    },
  };
  const claims = Buffer.from(
    JSON.stringify({ sub: managerId, session_id: technicalId }),
  ).toString("base64url");
  const operations = createAdminPostgresPrivacyRequests({
    connect: async () => client,
  });
  await assert.rejects(
    () =>
      operations.update(
        { actorId: managerId, userAccessToken: `a.${claims}.b` },
        caseNumber,
        {
          expectedRevision: "2",
          nextStatus: "resolved",
          assignedAdminId: technicalId,
          resolutionCode: "fulfilled",
        },
      ),
    PrivacyRequestClosureUnavailable,
  );
  assert.equal(statements.at(-1), "rollback");
  assert.equal(released, true);
});

test("privacy request parsers reject PII fields, invalid transitions and unsafe cursors", () => {
  assert.equal(
    parsePrivacyRequestCreate({ requestType: "erasure" }),
    "erasure",
  );
  assert.equal(
    parsePrivacyRequestCreate({
      requestType: "erasure",
      email: "private@example.test",
    }),
    null,
  );
  assert.deepEqual(parsePrivacyRequestListQuery({ limit: "25", before: "9" }), {
    before: "9",
    limit: 25,
  });
  for (const invalid of [
    { limit: "0" },
    { limit: "101" },
    { before: "0" },
    { limit: "5", actorId: managerId },
    { limit: ["5"] },
  ])
    assert.equal(parsePrivacyRequestListQuery(invalid), null);
  const update = {
    expectedRevision: "2",
    nextStatus: "in_progress",
    assignedAdminId: technicalId,
    resolutionCode: null,
  };
  assert.deepEqual(parsePrivacyRequestUpdate(update), update);
  assert.equal(parsePrivacyRequestUpdate({ ...update, note: "PII" }), null);
  assert.equal(
    parsePrivacyRequestUpdate({ ...update, expectedRevision: "-1" }),
    null,
  );
  assert.equal(parsePrivacyErasure({}), true);
  assert.deepEqual(
    parsePrivacyIdentityVerification({
      subjectType: "participant",
      subjectId: participantId,
    }),
    {
      subjectType: "participant",
      subjectId: participantId,
    },
  );
  assert.equal(
    parsePrivacyIdentityVerification({
      subjectType: "participant",
      subjectId: "bad",
    }),
    null,
  );
  assert.equal(
    parsePrivacyErasure({
      subjectType: "participant",
      subjectId: participantId,
    }),
    null,
  );
  assert.equal(parsePrivacyErasure({ unexpected: true }), null);
  assert.equal(
    parsePrivacyIdentityVerification({
      subjectType: "referral",
      subjectId: "bad",
    }),
    null,
  );
});

test("privacy request validators enforce ordered pages, minimal history and auditable actions", () => {
  assert.deepEqual(
    validatePrivacyRequestPage(
      requestPage([
        summary({ caseNumber: "18", reference: "PR-00000018" }),
        summary({ caseNumber: "17", reference: "PR-00000017" }),
        summary({ caseNumber: "16", reference: "PR-00000016" }),
      ]),
      2,
    ),
    {
      items: [
        summary({ caseNumber: "18", reference: "PR-00000018" }),
        summary({ caseNumber: "17", reference: "PR-00000017" }),
      ],
      nextBefore: "17",
    },
  );
  assert.throws(() =>
    validatePrivacyRequestPage(
      requestPage([summary(), summary({ caseNumber: "18" })]),
      10,
    ),
  );
  const erased = history({
    request: summary({
      status: "resolved",
      resolutionCode: "fulfilled",
      revision: "3",
    }),
    items: [
      ...history().items,
      {
        id: "4",
        eventType: "personal_data_erased",
        previousStatus: "in_progress",
        status: "in_progress",
        previousAssignedAdminId: technicalId,
        assignedAdminId: technicalId,
        resolutionCode: null,
        actorId: technicalId,
        occurredAt: receivedAt,
      },
      {
        id: "5",
        eventType: "updated",
        previousStatus: "in_progress",
        status: "resolved",
        previousAssignedAdminId: technicalId,
        assignedAdminId: technicalId,
        resolutionCode: "fulfilled",
        actorId: managerId,
        occurredAt: receivedAt,
      },
    ],
    dataActions: [
      {
        id: "7",
        subjectType: "referral",
        actionType: "personal_data_anonymized",
        changedFields: ["referred_student_name", "referred_student_email"],
        actorId: technicalId,
        occurredAt: receivedAt,
      },
    ],
  });
  assert.equal(validatePrivacyRequestHistory(erased).dataActions.length, 1);
  assert.deepEqual(
    validatePrivacyDataActionResult({
      actionId: "7",
      subjectType: "participant",
      changedFields: ["auth.users.email"],
      occurredAt: receivedAt,
    }),
    {
      actionId: "7",
      subjectType: "participant",
      changedFields: ["auth.users.email"],
      occurredAt: receivedAt,
    },
  );
  assert.throws(() =>
    validatePrivacyRequestHistory({
      ...erased,
      request: summary({
        status: "archived",
        resolutionCode: "fulfilled",
        verifiedSubjectType: null,
        verifiedSubjectId: null,
      }),
    }),
  );
  assert.throws(() =>
    validatePrivacyRequestHistory({
      ...erased,
      dataActions: [
        { ...erased.dataActions[0], privateEmail: "private@example.test" },
      ],
    }),
  );
});

test("privacy request API separates management and technical capabilities", async () => {
  await withServer(async (base, state) => {
    const get = (path, headers = baseHeaders) =>
      fetch(`${base}${path}`, { headers });
    const post = (path, body, headers = baseHeaders) =>
      fetch(`${base}${path}`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify(body),
      });

    assert.equal((await get("/privacy-requests", {})).status, 401);
    state.setActor(managerId, [
      "privacy.requests.read",
      "privacy.requests.manage",
    ]);
    assert.deepEqual(await (await get("/privacy-requests?limit=2")).json(), {
      items: [
        summary({ caseNumber: "18", reference: "PR-00000018" }),
        summary({ caseNumber: "17", reference: "PR-00000017" }),
      ],
      nextBefore: "17",
    });
    assert.equal(
      (await get("/privacy-requests?limit=2&email=private%40example.test"))
        .status,
      400,
    );
    assert.equal(
      (await post("/privacy-requests", { requestType: "erasure" })).status,
      201,
    );
    assert.equal(
      (
        await post("/privacy-requests/17/verify-identity", {
          subjectType: "participant",
          subjectId: participantId,
        })
      ).status,
      204,
    );
    assert.deepEqual(
      state.calls.find((call) => call.operation === "verify"),
      {
        operation: "verify",
        actorId: managerId,
        id: "17",
        subjectType: "participant",
        subjectId: participantId,
      },
    );
    assert.equal(
      (
        await post("/privacy-requests/17/verify-identity", {
          subjectType: "participant",
          subjectId: "invalid",
        })
      ).status,
      400,
    );
    const update = {
      expectedRevision: "2",
      nextStatus: "in_progress",
      assignedAdminId: technicalId,
      resolutionCode: null,
    };
    assert.equal(
      (await post("/privacy-requests/17/update", update)).status,
      204,
    );
    assert.equal((await post("/privacy-requests/17/erase", {})).status, 403);

    state.setActor(technicalId, [
      "privacy.requests.read",
      "privacy.data.erase",
    ]);
    assert.equal((await get("/privacy-requests/17/history")).status, 200);
    assert.equal(
      (await post("/privacy-requests", { requestType: "erasure" })).status,
      403,
    );
    assert.equal(
      (
        await post("/privacy-requests/17/verify-identity", {
          subjectType: "participant",
          subjectId: participantId,
        })
      ).status,
      403,
    );
    assert.equal(
      (await post("/privacy-requests/17/update", update)).status,
      403,
    );
    assert.equal((await post("/privacy-requests/17/erase", {})).status, 200);

    state.setActor(managerId, [
      "privacy.requests.read",
      "privacy.requests.manage",
    ]);
    assert.equal(
      (
        await post("/privacy-requests/17/update", {
          ...update,
          expectedRevision: "1",
        })
      ).status,
      409,
    );
    state.setActor(managerId, ["dashboard.overview.read"]);
    assert.equal((await get("/privacy-requests")).status, 403);
    assert.equal((await get("/privacy-requests/17/history")).status, 403);
  });
});
