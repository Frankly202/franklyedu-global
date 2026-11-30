import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createApiApp } from "../dist/src/app.js";
import {
  ReferralReviewConflict,
  ReferralReviewDenied,
  parseReferralReviewTransition,
  validateReferralReviewHistory,
} from "../dist/src/admin-referral-review.js";

const actorId = "11111111-1111-4111-8111-111111111111";
const referralId = "22222222-2222-4222-8222-222222222222";
const proof = "synthetic-admin-session";
const token = "synthetic-verified-user-jwt";
const headers = {
  authorization: `Bearer ${proof}`,
  "x-admin-user-token": token,
};

function history(status = "pending", revision = "0", items = []) {
  return { status, revision, items };
}

async function withServer(overrides, run) {
  const server = createServer(
    createApiApp({
      allowedOrigins: new Set(),
      checkDatabase: async () =>
        assert.fail("This test must not use a database."),
      verifyAccessToken: async (value) => (value === token ? actorId : null),
      resolveAdminSession: async (value) =>
        value === proof
          ? {
              actorId,
              userAccessToken: token,
              capabilities: ["referrals.review.record"],
            }
          : null,
      adminReferralReviewOperations: {
        history: async () => history(),
        transition: async () => {},
      },
      authSessionRateLimit: { limit: 1000, windowMs: 60_000 },
      ...overrides,
    }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    await run(`http://127.0.0.1:${address.port}/admin/v1`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("referral transition parser allows only rationale-bearing adjacent transitions", () => {
  const start = {
    expectedStatus: "pending",
    nextStatus: "under_review",
    revision: "0",
    rationale: "Submission is ready for review",
  };
  assert.deepEqual(parseReferralReviewTransition(start), start);
  assert.deepEqual(
    parseReferralReviewTransition({
      expectedStatus: "under_review",
      nextStatus: "approved",
      revision: "1",
      rationale: "The submitted referral meets the review criteria",
    }),
    {
      expectedStatus: "under_review",
      nextStatus: "approved",
      revision: "1",
      rationale: "The submitted referral meets the review criteria",
    },
  );
  for (const invalid of [
    { ...start, nextStatus: "approved" },
    { ...start, expectedStatus: "approved", nextStatus: "rejected" },
    { ...start, rationale: " " },
    { ...start, revision: "01" },
    { ...start, actorId },
    { ...start, rationale: "x".repeat(1001) },
  ])
    assert.equal(parseReferralReviewTransition(invalid), null);
});

test("history validator enforces a separate, contiguous referral-review lifecycle", () => {
  const first = {
    id: "9223372036854775807",
    previousStatus: "pending",
    status: "under_review",
    rationale: "Review started",
    actorId,
    changedAt: "2026-11-24T12:00:00.123456Z",
  };
  assert.deepEqual(
    validateReferralReviewHistory(history("under_review", "1", [first])),
    history("under_review", "1", [first]),
  );
  assert.throws(() =>
    validateReferralReviewHistory(history("approved", "1", [first])),
  );
  assert.throws(() =>
    validateReferralReviewHistory(
      history("rejected", "2", [
        first,
        { ...first, id: "1", previousStatus: "pending", status: "rejected" },
      ]),
    ),
  );
  assert.deepEqual(validateReferralReviewHistory(history()), history());
});

test("referral review routes enforce auth, capability, validation and conflict semantics", async () => {
  const calls = [];
  let capabilities = ["referrals.review.record"];
  let stored = history();
  await withServer(
    {
      resolveAdminSession: async (value) =>
        value === proof
          ? {
              actorId,
              userAccessToken: token,
              capabilities,
            }
          : null,
      adminReferralReviewOperations: {
        history: async (_context, id) => {
          if (id === "33333333-3333-4333-8333-333333333333")
            throw new ReferralReviewDenied();
          assert.equal(id, referralId);
          return stored;
        },
        transition: async (_context, id, input) => {
          calls.push({ id, input });
          if (input.revision !== stored.revision)
            throw new ReferralReviewConflict();
          if (id === "33333333-3333-4333-8333-333333333333")
            throw new ReferralReviewDenied();
          stored = history(
            input.nextStatus,
            String(Number(stored.revision) + 1),
            [
              {
                id:
                  stored.revision === "0"
                    ? "9007199254740993"
                    : "9007199254740994",
                previousStatus: input.expectedStatus,
                status: input.nextStatus,
                rationale: input.rationale,
                actorId,
                changedAt: "2026-11-24T12:00:00.123456Z",
              },
            ],
          );
        },
      },
    },
    async (base) => {
      const get = (id = referralId, requestHeaders = headers) =>
        fetch(`${base}/referrals/${id}/review`, { headers: requestHeaders });
      const post = (body, id = referralId, requestHeaders = headers) =>
        fetch(`${base}/referrals/${id}/review`, {
          method: "POST",
          headers: { ...requestHeaders, "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      assert.equal((await get(referralId, {})).status, 401);
      assert.equal(
        (await get(referralId, { authorization: "Bearer participant" })).status,
        403,
      );
      assert.equal((await get("not-a-uuid")).status, 400);
      assert.deepEqual(await (await get()).json(), history());
      assert.equal(
        (await post({ ...history(), nextStatus: "approved" })).status,
        400,
      );
      const transition = {
        expectedStatus: "pending",
        nextStatus: "under_review",
        revision: "0",
        rationale: "Begin independent review",
      };
      assert.equal((await post(transition)).status, 204);
      assert.equal(
        (
          await post({
            expectedStatus: "under_review",
            nextStatus: "approved",
            revision: "0",
            rationale: "Stale decision",
          })
        ).status,
        409,
      );
      assert.equal(
        (
          await post(
            {
              expectedStatus: "under_review",
              nextStatus: "approved",
              revision: "1",
              rationale: "Owner must not review",
            },
            "33333333-3333-4333-8333-333333333333",
          )
        ).status,
        403,
      );
      capabilities = [];
      assert.equal((await get()).status, 403);
      assert.equal((await post(transition)).status, 403);
      assert.equal(calls.length, 3);
    },
  );
});
