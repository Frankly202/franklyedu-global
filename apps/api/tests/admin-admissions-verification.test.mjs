import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";

import { createApiApp } from "../dist/src/app.js";
import {
  AdmissionVerificationConflict,
  parseManualVerificationConfirmation,
  validateManualVerificationHistory,
} from "../dist/src/admin-admissions-verification.js";

const userId = "1d1ebd10-3f1e-4ab1-929f-44432f6600e1";
const referralId = "00000000-0000-4000-8000-000000000933";
const token = "verified-token";
const timestamp = "2026-11-25T10:30:00.123456Z";

function freshHistory() {
  return {
    admission: {
      status: "unconfirmed",
      confirmedBy: null,
      confirmedAt: null,
    },
    successfulRegistration: {
      status: "unconfirmed",
      confirmedBy: null,
      confirmedAt: null,
    },
    items: [],
  };
}

test("manual confirmation input accepts only distinct approved confirmation types", () => {
  assert.equal(parseManualVerificationConfirmation({ type: "admission" }), "admission");
  assert.equal(
    parseManualVerificationConfirmation({ type: "successful_registration" }),
    "successful_registration",
  );
  for (const invalid of [
    null,
    {},
    { type: "enrolled" },
    { type: "admission", rationale: "not approved" },
    { type: "successful_registration", referralStatus: "enrolled" },
  ]) {
    assert.equal(parseManualVerificationConfirmation(invalid), null);
  }
});

test("history validation preserves actor identity, microsecond timestamps, independent states, and bigint IDs", () => {
  const history = validateManualVerificationHistory({
    admission: {
      status: "confirmed",
      confirmedBy: userId,
      confirmedAt: timestamp,
    },
    successfulRegistration: {
      status: "unconfirmed",
      confirmedBy: null,
      confirmedAt: null,
    },
    items: [
      {
        id: "9007199254740993",
        type: "admission",
        actorId: userId,
        confirmedAt: timestamp,
      },
    ],
  });
  assert.equal(history.items[0].id, "9007199254740993");
  assert.equal(history.admission.confirmedAt, timestamp);
  assert.equal(history.successfulRegistration.status, "unconfirmed");
});

test("history rejects mismatched status, actor, time, order, and malformed timestamp data", () => {
  const invalidCases = [
    {
      ...freshHistory(),
      admission: { status: "confirmed", confirmedBy: userId, confirmedAt: timestamp },
    },
    {
      ...freshHistory(),
      items: [
        {
          id: "9007199254740993",
          type: "successful_registration",
          actorId: userId,
          confirmedAt: timestamp,
        },
      ],
    },
    {
      ...freshHistory(),
      admission: {
        status: "confirmed",
        confirmedBy: userId,
        confirmedAt: timestamp,
      },
      items: [
        {
          id: "1",
          type: "admission",
          actorId: userId,
          confirmedAt: "2026-11-25T10:30:00.123Z",
        },
      ],
    },
    {
      ...freshHistory(),
      items: [
        { id: "2", type: "admission", actorId: userId, confirmedAt: timestamp },
        { id: "1", type: "successful_registration", actorId: userId, confirmedAt: timestamp },
      ],
    },
  ];
  for (const invalid of invalidCases)
    assert.throws(() => validateManualVerificationHistory(invalid));
});

async function withServer(options, run) {
  const server = createServer(
    createApiApp({
      allowedOrigins: new Set(),
      checkDatabase: async () => true,
      verifyAccessToken: async (value) => (value === token ? userId : null),
      ...options,
    }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, "close");
  }
}

test("the API route authorizes each confirmation request and maps conflicts safely", async () => {
  const history = freshHistory();
  const calls = [];
  await withServer(
    {
      resolveAdminSession: async () => ({
        actorId: userId,
        userAccessToken: token,
        capabilities: ["admissions.verification.record"],
      }),
      adminAdmissionVerificationOperations: {
        history: async (_context, id) => {
          calls.push(["history", id]);
          return history;
        },
        confirm: async (_context, id, type) => {
          calls.push(["confirm", id, type]);
          throw new AdmissionVerificationConflict();
        },
      },
    },
    async (baseUrl) => {
      const path = `/admin/v1/referrals/${referralId}/admission-verification`;
      const headers = {
        authorization: "Bearer independent-admin-proof",
        "x-admin-user-token": token,
      };
      assert.equal((await fetch(`${baseUrl}${path}`)).status, 401);
      assert.equal(
        (
          await fetch(`${baseUrl}${path}`, {
            headers: {
              authorization: "Bearer independent-admin-proof",
              "x-admin-user-token": "participant-token",
            },
          })
        ).status,
        403,
      );
      const loaded = await fetch(`${baseUrl}${path}`, { headers });
      assert.equal(loaded.status, 200);
      assert.deepEqual(await loaded.json(), history);
      assert.equal(
        (
          await fetch(`${baseUrl}${path}`, {
            method: "POST",
            headers: { ...headers, "content-type": "application/json" },
            body: JSON.stringify({ type: "approved" }),
          })
        ).status,
        400,
      );
      const conflict = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ type: "admission" }),
      });
      assert.equal(conflict.status, 409);
      assert.deepEqual(calls, [
        ["history", referralId],
        ["confirm", referralId, "admission"],
      ]);
    },
  );
});
