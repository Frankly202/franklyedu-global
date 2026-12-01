import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { createAdminProofService } from "../dist/src/admin-proof.js";

const secret = "ab".repeat(32);
const env = { ADMIN_SESSION_PROOF_SECRET: secret };
const binding = {
  userId: "1d1ebd10-3f1e-4ab1-929f-44432f6600e1",
  sessionId: "e590aaf5-88b2-42de-9f1b-e70ea9405379",
};
const start = 1_800_000_000_000;

test("valid proofs are bound to a verified user and provider session", () => {
  const service = createAdminProofService(env, () => start);
  const proof = service.issue(binding);
  assert.equal(service.verify(proof, binding), true);
  assert.equal(
    service.verify(proof, {
      ...binding,
      userId: "5b2ca949-fb21-4efb-9e9d-77ed55744349",
    }),
    false,
  );
  assert.equal(
    service.verify(proof, {
      ...binding,
      sessionId: "5b2ca949-fb21-4efb-9e9d-77ed55744349",
    }),
    false,
  );
  assert.equal(service.verify(proof, { ...binding, role: "admin" }), false);
});

test("proofs expire after five minutes and are not valid before issuance", () => {
  let now = start;
  const service = createAdminProofService(env, () => now);
  const proof = service.issue(binding);
  now = start - 1000;
  assert.equal(service.verify(proof, binding), false);
  now = start + 299_000;
  assert.equal(service.verify(proof, binding), true);
  now = start + 300_000;
  assert.equal(service.verify(proof, binding), false);
});

test("tampered proofs and signatures from another key fail", () => {
  const service = createAdminProofService(env, () => start);
  const proof = service.issue(binding);
  const [prefix, payload, signature] = proof.split(".");
  const modifiedPayload = `${payload[0] === "A" ? "B" : "A"}${payload.slice(1)}`;
  const modifiedSignature = `${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;
  assert.equal(
    service.verify(`${prefix}.${modifiedPayload}.${signature}`, binding),
    false,
  );
  assert.equal(
    service.verify(`${prefix}.${payload}.${modifiedSignature}`, binding),
    false,
  );
  const anotherKey = createAdminProofService(
    { ADMIN_SESSION_PROOF_SECRET: "cd".repeat(32) },
    () => start,
  );
  assert.equal(anotherKey.verify(proof, binding), false);
});

test("malformed proofs and bindings fail closed", () => {
  const service = createAdminProofService(env, () => start);
  const proof = service.issue(binding);
  for (const invalid of [
    null,
    {},
    "",
    "x".repeat(1025),
    proof + ".",
    "a.b.c",
    `${proof}=`,
    `${proof}\n`,
  ]) {
    assert.equal(service.verify(invalid, binding), false);
  }
  for (const invalid of [
    null,
    {},
    { ...binding, sessionId: "not-a-uuid" },
    { ...binding, capabilities: ["*"] },
  ]) {
    assert.equal(service.verify(proof, invalid), false);
    assert.throws(() => service.issue(invalid), /Invalid admin proof binding/);
  }

  const prefix = "franklyedu-admin-proof-v1";
  function signedPayload(value) {
    const payload = Buffer.from(value).toString("base64url");
    const signed = `${prefix}.${payload}`;
    const signature = createHmac("sha256", Buffer.from(secret, "hex"))
      .update(signed)
      .digest("base64url");
    return `${signed}.${signature}`;
  }
  assert.equal(service.verify(signedPayload("{"), binding), false);
  assert.equal(
    service.verify(
      signedPayload(
        JSON.stringify({
          ...binding,
          iat: start / 1000,
          exp: start / 1000 + 300,
          role: "admin",
        }),
      ),
      binding,
    ),
    false,
  );
  assert.equal(
    service.verify(
      signedPayload(
        JSON.stringify({
          ...binding,
          iat: start / 1000,
          exp: start / 1000 + 301,
        }),
      ),
      binding,
    ),
    false,
  );
});

test("missing and invalid signing configuration prevents proof service creation", () => {
  for (const invalid of [
    undefined,
    "",
    "a".repeat(63),
    "g".repeat(64),
    "a".repeat(65),
  ]) {
    assert.throws(
      () => createAdminProofService({ ADMIN_SESSION_PROOF_SECRET: invalid }),
      /ADMIN_SESSION_PROOF_SECRET must be configured/,
    );
  }
});
