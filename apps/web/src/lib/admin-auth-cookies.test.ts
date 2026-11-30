import assert from "node:assert/strict";
import { test } from "node:test";
import { serializeCookieHeader } from "@supabase/ssr";
import { getReferralCookieOptions } from "./referral-auth-cookies";
import {
  getAdminCookieOptions,
  getAdminProviderCookieOptions,
  readAdminSessionCredential,
} from "./admin-auth-cookies.server";

test("admin session cookies are distinct and host-only, HttpOnly, and secure in production", () => {
  const adminOptions = getAdminCookieOptions(true);
  const participantOptions = getReferralCookieOptions(true);
  const header = serializeCookieHeader(adminOptions.name, "synthetic", adminOptions);

  assert.notEqual(adminOptions.name, participantOptions.name);
  assert.ok(adminOptions.name.startsWith("__Host-"));
  assert.match(header, /HttpOnly/);
  assert.match(header, /Secure/);
  assert.match(header, /SameSite=Lax/);
  assert.match(header, /Path=\//);
  assert.doesNotMatch(header.toLowerCase(), /domain=/);
});

test("only the dedicated admin cookie yields an admin session credential", () => {
  const participantCookie = serializeCookieHeader(
    getReferralCookieOptions(false).name,
    "participant-session",
    getReferralCookieOptions(false),
  );
  const adminCookie = serializeCookieHeader(
    getAdminCookieOptions(false).name,
    "admin-session",
    getAdminCookieOptions(false),
  );

  assert.equal(readAdminSessionCredential(participantCookie, false), null);
  assert.equal(readAdminSessionCredential(adminCookie, false), "admin-session");
  assert.equal(readAdminSessionCredential(`${adminCookie}; ${adminCookie}`, false), null);
});

test("malformed and oversized admin session credentials are rejected", () => {
  const cookieName = getAdminCookieOptions(false).name;

  assert.equal(readAdminSessionCredential(`${cookieName}=bad%00token`, false), null);
  assert.equal(readAdminSessionCredential(`${cookieName}=${"x".repeat(8193)}`, false), null);
});

test("production ignores development cookies and rejects differently encoded duplicate values", () => {
  const productionName = getAdminCookieOptions(true).name;
  const developmentName = getAdminCookieOptions(false).name;
  assert.equal(readAdminSessionCredential(`${developmentName}=synthetic`, true), null);
  assert.equal(
    readAdminSessionCredential(`${productionName}=one; ${productionName}=%74wo`, true),
    null,
  );
  assert.equal(readAdminSessionCredential(`${productionName}=bad%20token`, true), null);
  assert.equal(readAdminSessionCredential(`${productionName}=`, true), null);
});

test("cookie extraction does not authenticate or verify the signature of a credential", () => {
  const cookieName = getAdminCookieOptions(true).name;
  assert.equal(readAdminSessionCredential(`${cookieName}=forged-value`, true), "forged-value");
});

test("admin provider cookies are isolated from the participant session and admin proof", () => {
  for (const isProduction of [false, true]) {
    const provider = getAdminProviderCookieOptions(isProduction);
    const proof = getAdminCookieOptions(isProduction);
    const participant = getReferralCookieOptions(isProduction);
    const header = serializeCookieHeader(provider.name, "provider-session", provider);

    assert.notEqual(provider.name, proof.name);
    assert.notEqual(provider.name, participant.name);
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Lax/);
    assert.match(header, /Path=\//);
    assert.doesNotMatch(header.toLowerCase(), /domain=/);
    if (isProduction) {
      assert.ok(provider.name.startsWith("__Host-"));
      assert.match(header, /Secure/);
    }

    assert.equal(readAdminSessionCredential(header, isProduction), null);
    assert.equal(
      readAdminSessionCredential(
        `${provider.name}.0=part-one; ${provider.name}.1=part-two`,
        isProduction,
      ),
      null,
    );
  }
});
