import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { createApiApp } from "../dist/src/app.js";
import {
  RewardConflict,
  RewardDenied,
  RewardInvalid,
  parseOfflinePaymentInput,
  parseRewardDecision,
  validateRewardHistory,
} from "../dist/src/admin-reward-decisions.js";

const userId = "1d1ebd10-3f1e-4ab1-929f-44432f6600e1";
const referralId = "00000000-0000-4000-8000-000000000931";
const token = "verified-token";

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

test("reward decisions reject mixed stages, missing rationales and extra fields", () => {
  assert.deepEqual(
    parseRewardDecision({
      stage: "eligibility",
      outcome: "qualified",
      rationale: "  reviewed  ",
    }),
    { stage: "eligibility", outcome: "qualified", rationale: "reviewed" },
  );
  assert.equal(
    parseRewardDecision({
      stage: "approval",
      outcome: "qualified",
      rationale: "x",
    }),
    null,
  );
  assert.equal(
    parseRewardDecision({
      stage: "approval",
      outcome: "approved",
      rationale: " ",
    }),
    null,
  );
  assert.equal(
    parseRewardDecision({
      stage: "approval",
      outcome: "approved",
      rationale: "x",
      amount: 170,
    }),
    null,
  );
});

test("reward history preserves separate decisions and fails closed on inconsistent records", () => {
  const history = {
    registrationConfirmed: true,
    qualification: {
      id: "00000000-0000-4000-8000-000000000001",
      decision: "qualified",
      approvalStatus: "approved",
      amount: "170.00",
      currency: "EUR",
      paid: false,
    },
    items: [
      {
        id: "9007199254740993",
        stage: "eligibility",
        outcome: "qualified",
        rationale: "reviewed",
        actorId: "00000000-0000-4000-8000-000000000002",
        decidedAt: "2026-01-01T00:00:00.123456Z",
      },
      {
        id: "9007199254740994",
        stage: "approval",
        outcome: "approved",
        rationale: "approved",
        actorId: "00000000-0000-4000-8000-000000000002",
        decidedAt: "2026-01-01T00:00:00.123457Z",
      },
    ],
  };
  assert.deepEqual(validateRewardHistory(history), history);
  assert.throws(() =>
    validateRewardHistory({ ...history, items: history.items.slice(0, 1) }),
  );
  assert.throws(() =>
    validateRewardHistory({
      ...history,
      qualification: {
        ...history.qualification,
        approvalStatus: "pending",
        paid: true,
      },
      items: history.items.slice(0, 1),
    }),
  );
  assert.throws(() =>
    validateRewardHistory({ ...history, items: [...history.items].reverse() }),
  );
  assert.deepEqual(
    validateRewardHistory({
      registrationConfirmed: false,
      qualification: null,
      items: [],
    }),
    { registrationConfirmed: false, qualification: null, items: [] },
  );
});

test("offline payment input validates dates, reference lengths, and rejects extraneous fields", () => {
  assert.deepEqual(
    parseOfflinePaymentInput({
      paidAt: "2026-11-20T10:00:00.000Z",
    }),
    { paidAt: "2026-11-20T10:00:00.000Z" },
  );
  assert.deepEqual(
    parseOfflinePaymentInput({
      paidAt: "2026-11-20",
      internalReference: "  TX-REF-1234  ",
    }),
    { paidAt: "2026-11-20T00:00:00.000Z", internalReference: "TX-REF-1234" },
  );
  assert.deepEqual(
    parseOfflinePaymentInput({
      paidAt: "2026-11-20",
      internalReference: "",
    }),
    { paidAt: "2026-11-20T00:00:00.000Z" },
  );
  assert.deepEqual(
    parseOfflinePaymentInput({
      paidAt: "2026-11-20",
      internalReference: null,
    }),
    { paidAt: "2026-11-20T00:00:00.000Z" },
  );

  // Invalid cases
  assert.equal(parseOfflinePaymentInput(null), null);
  assert.equal(parseOfflinePaymentInput({}), null);
  assert.equal(parseOfflinePaymentInput({ paidAt: "not-a-date" }), null);
  assert.equal(parseOfflinePaymentInput({ paidAt: "2099-01-01" }), null); // future
  assert.equal(parseOfflinePaymentInput({ paidAt: "2020-01-01" }), null); // before 2026
  assert.equal(
    parseOfflinePaymentInput({
      paidAt: "2026-11-20",
      internalReference: "a".repeat(121),
    }),
    null,
  );
  assert.equal(
    parseOfflinePaymentInput({
      paidAt: "2026-11-20",
      internalReference: "ref\u0000bad",
    }),
    null,
  );
  assert.equal(
    parseOfflinePaymentInput({
      paidAt: "2026-11-20",
      amount: 170,
    }),
    null,
  );
  assert.equal(
    parseOfflinePaymentInput({
      paidAt: "2026-11-20",
      currency: "EUR",
    }),
    null,
  );
});

test("the reward payment API route enforces authorization, capability and error mapping", async () => {
  const calls = [];
  let failureMode = null;

  await withServer(
    {
      resolveAdminSession: async () => ({
        actorId: userId,
        userAccessToken: token,
        capabilities: ["rewards.qualification.decide", "payments.record.create"],
      }),
      adminRewardOperations: {
        history: async () => ({
          registrationConfirmed: true,
          qualification: null,
          items: [],
        }),
        decide: async () => {},
        recordPayment: async (_context, id, input) => {
          calls.push([id, input]);
          if (failureMode === "denied") throw new RewardDenied();
          if (failureMode === "conflict") throw new RewardConflict();
          if (failureMode === "invalid") throw new RewardInvalid();
        },
      },
    },
    async (baseUrl) => {
      const path = `/admin/v1/referrals/${referralId}/reward-payment`;
      const headers = {
        authorization: "Bearer independent-admin-proof",
        "x-admin-user-token": token,
        "content-type": "application/json",
      };

      // Unauthenticated
      assert.equal(
        (
          await fetch(`${baseUrl}${path}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ paidAt: "2026-11-20" }),
          })
        ).status,
        401,
      );

      // Invalid referral ID
      assert.equal(
        (
          await fetch(`${baseUrl}/admin/v1/referrals/invalid-id/reward-payment`, {
            method: "POST",
            headers,
            body: JSON.stringify({ paidAt: "2026-11-20" }),
          })
        ).status,
        400,
      );

      // Invalid input
      assert.equal(
        (
          await fetch(`${baseUrl}${path}`, {
            method: "POST",
            headers,
            body: JSON.stringify({ paidAt: "invalid" }),
          })
        ).status,
        400,
      );

      // Conflict error
      failureMode = "conflict";
      assert.equal(
        (
          await fetch(`${baseUrl}${path}`, {
            method: "POST",
            headers,
            body: JSON.stringify({ paidAt: "2026-11-20" }),
          })
        ).status,
        409,
      );

      // Denied error (e.g. self-referral)
      failureMode = "denied";
      assert.equal(
        (
          await fetch(`${baseUrl}${path}`, {
            method: "POST",
            headers,
            body: JSON.stringify({ paidAt: "2026-11-20" }),
          })
        ).status,
        403,
      );

      // Successful recording
      failureMode = null;
      const successResponse = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ paidAt: "2026-11-20", internalReference: "BANK-998" }),
      });
      assert.equal(successResponse.status, 204);
      assert.equal(calls.length, 3);
      assert.equal(calls[2][0], referralId);
      assert.equal(calls[2][1].paidAt, "2026-11-20T00:00:00.000Z");
      assert.equal(calls[2][1].internalReference, "BANK-998");
    },
  );
});

test("the reward payment route denies access when payments.record.create is missing", async () => {
  await withServer(
    {
      resolveAdminSession: async () => ({
        actorId: userId,
        userAccessToken: token,
        capabilities: ["rewards.qualification.decide"], // missing payments.record.create
      }),
      adminRewardOperations: {
        history: async () => ({}),
        decide: async () => {},
        recordPayment: async () => {},
      },
    },
    async (baseUrl) => {
      const path = `/admin/v1/referrals/${referralId}/reward-payment`;
      const response = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          authorization: "Bearer independent-admin-proof",
          "x-admin-user-token": token,
          "content-type": "application/json",
        },
        body: JSON.stringify({ paidAt: "2026-11-20" }),
      });
      assert.equal(response.status, 403);
    },
  );
});
