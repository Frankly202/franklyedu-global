import assert from "node:assert/strict";
import test from "node:test";

import {
  ADMIN_CAPABILITIES,
  hasAdminCapability,
  parseAdminAuthorizationContext,
  resolveAdminAuthorizationContext,
} from "../dist/src/admin-auth.js";

const actorId = "1d1ebd10-3f1e-4ab1-929f-44432f6600e1";

function context(capabilities) {
  return {
    actorId,
    userAccessToken: "synthetic-user-jwt",
    capabilities,
  };
}

test("the capability catalog is explicit and grants nothing by default", () => {
  assert.ok(ADMIN_CAPABILITIES.length > 0);
  assert.equal(hasAdminCapability(null, "referrals.list.read"), false);
  assert.equal(hasAdminCapability(context([]), "referrals.list.read"), false);
});

test("synthetic capability matrix grants only explicitly assigned capabilities", () => {
  const cases = [
    {
      principal: "participant",
      assigned: [],
      allowed: [],
    },
    {
      principal: "referral-operator",
      assigned: ["referrals.list.read", "referrals.detail.read"],
      allowed: ["referrals.list.read", "referrals.detail.read"],
    },
    {
      principal: "duplicate-reviewer",
      assigned: ["duplicates.queue.read", "duplicates.review.record"],
      allowed: ["duplicates.queue.read", "duplicates.review.record"],
    },
    {
      principal: "payment-recorder",
      assigned: ["payments.record.read", "payments.record.create"],
      allowed: ["payments.record.read", "payments.record.create"],
    },
  ];

  for (const entry of cases) {
    const principal = context(entry.assigned);
    for (const capability of ADMIN_CAPABILITIES) {
      assert.equal(
        hasAdminCapability(principal, capability),
        entry.allowed.includes(capability),
        `${entry.principal} capability ${capability}`,
      );
    }
  }
});

test("invalid context, duplicate capabilities, and unlisted permissions fail closed", () => {
  assert.equal(
    parseAdminAuthorizationContext({
      ...context(["referrals.list.read"]),
      role: "admin",
    }),
    null,
  );
  assert.equal(
    parseAdminAuthorizationContext(
      context(["referrals.list.read", "referrals.list.read"]),
    ),
    null,
  );
  assert.equal(
    parseAdminAuthorizationContext(context(["unlisted.permission"])),
    null,
  );
  assert.equal(
    parseAdminAuthorizationContext({
      ...context(["referrals.list.read"]),
      actorId: "client-controlled",
    }),
    null,
  );
  assert.equal(
    parseAdminAuthorizationContext({
      ...context(["referrals.list.read"]),
      userAccessToken: "token with spaces",
    }),
    null,
  );
});

test("admin session credentials cannot be the same bearer token as the user JWT", async () => {
  const calls = [];
  const result = await resolveAdminAuthorizationContext(
    "synthetic-user-jwt",
    async (credential) => {
      calls.push(credential);
      return context(["referrals.list.read"]);
    },
    async () => actorId,
  );

  assert.equal(result, null);
  assert.deepEqual(calls, ["synthetic-user-jwt"]);
});

test("malformed credentials never reach the trusted resolver or JWT verifier", async () => {
  for (const credential of [
    "",
    "x".repeat(8193),
    "two words",
    "bad\u0000token",
    "bad\u007ftoken",
  ]) {
    const result = await resolveAdminAuthorizationContext(
      credential,
      async () =>
        assert.fail("Malformed credentials must not reach the resolver."),
      async () =>
        assert.fail("Malformed credentials must not reach JWT verification."),
    );
    assert.equal(result, null);
  }
});

test("invalid resolver output never reaches JWT verification", async () => {
  for (const resolved of [
    null,
    [],
    {},
    { ...context(["referrals.list.read"]), capabilities: "*" },
    context(["*"]),
    context([null]),
    context([1]),
    context([]),
    { ...context(["referrals.list.read"]), actorId: null },
    { ...context(["referrals.list.read"]), userAccessToken: "" },
  ]) {
    assert.equal(
      await resolveAdminAuthorizationContext(
        "synthetic-admin-session",
        async () => resolved,
        async () =>
          assert.fail("Invalid contexts must not reach JWT verification."),
      ),
      null,
    );
  }
});
