import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApiApp } from "../dist/src/app.js";
import {
  PlatformAccountPolicyChangedError,
  PlatformAccountSuspendedError,
} from "../dist/src/account.js";

describe("Platform account API endpoints (/account/*)", () => {
  let server;
  let baseUrl;
  let registerBehavior = "ok";
  let updateBehavior = "ok";
  let storedProfile = {
    userId: "11111111-1111-4111-8111-111111111111",
    fullName: "Student Alpha",
    phone: "+905551112233",
    nationality: "Nigeria",
    preferredLocale: "en",
    accountStatus: "active",
    createdAt: "2026-12-05T00:00:00.000Z",
    updatedAt: "2026-12-05T00:00:00.000Z",
  };

  before(async () => {
    const app = createApiApp({
      allowedOrigins: new Set(["http://localhost:3000"]),
      checkDatabase: async () => true,
      verifyAccessToken: async (token) =>
        token === "valid-student-token"
          ? "11111111-1111-4111-8111-111111111111"
          : null,
      getPlatformAccountPolicy: async (locale) => ({
        policyVersion: "platform-account-v1.0",
        noticeText: `Notice for ${locale}`,
        consentText: `Consent for ${locale}`,
      }),
      registerPlatformAccount: async () => {
        if (registerBehavior === "policy_changed")
          throw new PlatformAccountPolicyChangedError();
        if (registerBehavior === "suspended")
          throw new PlatformAccountSuspendedError();
      },
      getPlatformUserProfile: async () => storedProfile,
      updatePlatformUserProfile: async (_token, input) => {
        if (updateBehavior === "suspended")
          throw new PlatformAccountSuspendedError();
        storedProfile = {
          ...storedProfile,
          ...input,
          updatedAt: "2026-12-05T01:00:00.000Z",
        };
        return storedProfile;
      },
    });
    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  it("returns localized platform account policy and rejects unsupported locales", async () => {
    const ok = await fetch(`${baseUrl}/account/policy?locale=en`);
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.available, true);
    assert.equal(body.policyVersion, "platform-account-v1.0");

    const bad = await fetch(`${baseUrl}/account/policy?locale=de`);
    assert.equal(bad.status, 400);
  });

  it("enforces auth, validation, policy-change, and suspension on POST /account/register-consent", async () => {
    const unauth = await fetch(`${baseUrl}/account/register-consent`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        locale: "en",
        policyVersion: "platform-account-v1.0",
        consentAccepted: true,
      }),
    });
    assert.equal(unauth.status, 401);

    const invalid = await fetch(`${baseUrl}/account/register-consent`, {
      method: "POST",
      headers: {
        authorization: "Bearer valid-student-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        locale: "en",
        policyVersion: "platform-account-v1.0",
        consentAccepted: false,
      }),
    });
    assert.equal(invalid.status, 400);

    registerBehavior = "policy_changed";
    const conflict = await fetch(`${baseUrl}/account/register-consent`, {
      method: "POST",
      headers: {
        authorization: "Bearer valid-student-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        locale: "en",
        policyVersion: "platform-account-v1.0",
        consentAccepted: true,
      }),
    });
    assert.equal(conflict.status, 409);

    registerBehavior = "suspended";
    const suspended = await fetch(`${baseUrl}/account/register-consent`, {
      method: "POST",
      headers: {
        authorization: "Bearer valid-student-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        locale: "en",
        policyVersion: "platform-account-v1.0",
        consentAccepted: true,
      }),
    });
    assert.equal(suspended.status, 403);

    registerBehavior = "ok";
    const ok = await fetch(`${baseUrl}/account/register-consent`, {
      method: "POST",
      headers: {
        authorization: "Bearer valid-student-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        locale: "en",
        policyVersion: "platform-account-v1.0",
        consentAccepted: true,
        fullName: "Student Alpha",
      }),
    });
    assert.equal(ok.status, 200);
  });

  it("reads and updates profile while rejecting privilege-escalation fields and suspended accounts", async () => {
    const getRes = await fetch(`${baseUrl}/account/profile`, {
      headers: { authorization: "Bearer valid-student-token" },
    });
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.profile.fullName, "Student Alpha");

    // Reject unknown/privileged fields like accountStatus
    const badPatch = await fetch(`${baseUrl}/account/profile`, {
      method: "PATCH",
      headers: {
        authorization: "Bearer valid-student-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        fullName: "Hacker",
        accountStatus: "active",
      }),
    });
    assert.equal(badPatch.status, 400);

    updateBehavior = "suspended";
    const suspendedPatch = await fetch(`${baseUrl}/account/profile`, {
      method: "PATCH",
      headers: {
        authorization: "Bearer valid-student-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        fullName: "Student Beta",
        preferredLocale: "fr",
      }),
    });
    assert.equal(suspendedPatch.status, 403);

    updateBehavior = "ok";
    const okPatch = await fetch(`${baseUrl}/account/profile`, {
      method: "PATCH",
      headers: {
        authorization: "Bearer valid-student-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        fullName: "Student Beta",
        phone: "+905559998877",
        nationality: "Ghana",
        preferredLocale: "fr",
      }),
    });
    assert.equal(okPatch.status, 200);
    const okBody = await okPatch.json();
    assert.equal(okBody.profile.fullName, "Student Beta");
    assert.equal(okBody.profile.preferredLocale, "fr");
  });
});
