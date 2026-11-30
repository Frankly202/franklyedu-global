import assert from "node:assert/strict";
import test from "node:test";

import { createLocalAdminRead } from "../dist/src/admin-local-read.js";

const config = {
  nodeEnv: "development",
  supabaseUrl: new URL("http://127.0.0.1:54321"),
};
const env = {
  ADMIN_READ_LOCAL_ENABLED: "true",
  ADMIN_READ_DB_PORT: "54322",
  ADMIN_READ_DB_PASSWORD: "fixture-only",
  ADMIN_SESSION_PROOF_SECRET: "a1".repeat(32),
};

test("local database reads are disabled by default and reject non-local configuration", () => {
  assert.equal(createLocalAdminRead(config, {}), null);
  assert.equal(
    createLocalAdminRead(config, { ADMIN_READ_LOCAL_ENABLED: "false" }),
    null,
  );
  assert.throws(() =>
    createLocalAdminRead(config, { ADMIN_READ_LOCAL_ENABLED: "yes" }),
  );
  assert.throws(() =>
    createLocalAdminRead({ ...config, nodeEnv: "production" }, env),
  );
  assert.throws(() =>
    createLocalAdminRead(
      { ...config, supabaseUrl: new URL("https://example.test") },
      env,
    ),
  );
  assert.throws(() =>
    createLocalAdminRead(config, { ...env, ADMIN_READ_DB_PORT: "0" }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, { ...env, ADMIN_READ_DB_PASSWORD: "" }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, { ...env, ADMIN_SESSION_PROOF_SECRET: "" }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, { ADMIN_SETTINGS_LOCAL_ENABLED: "true" }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, {
      ...env,
      ADMIN_SETTINGS_LOCAL_ENABLED: "true",
    }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, {
      ...env,
      ADMIN_SETTINGS_LOCAL_ENABLED: "yes",
    }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, { ADMIN_DUPLICATES_LOCAL_ENABLED: "true" }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, {
      ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED: "true",
    }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, {
      ...env,
      ADMIN_DUPLICATES_LOCAL_ENABLED: "true",
    }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, {
      ...env,
      ADMIN_DUPLICATES_LOCAL_ENABLED: "yes",
    }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, {
      ...env,
      ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED: "yes",
    }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, {
      ...env,
      ADMIN_ADMISSIONS_LOCAL_ENABLED: "yes",
    }),
  );
  assert.throws(() =>
    createLocalAdminRead(config, {
      ...env,
      ADMIN_ADMISSIONS_LOCAL_ENABLED: "true",
    }),
  );
});

test("the explicit local opt-in prepares bounded read services", async () => {
  const reads = createLocalAdminRead(config, env);
  assert.ok(reads);
  assert.equal(typeof reads.services.referrals, "function");
  assert.equal(typeof reads.services.duplicates, "function");
  assert.equal(typeof reads.services.rewards, "function");
  assert.equal(typeof reads.services.audit, "function");
  assert.equal(reads.settings, undefined);
  assert.equal(reads.duplicates, undefined);
  await reads.close();
  const settings = createLocalAdminRead(config, {
    ...env,
    ADMIN_SETTINGS_LOCAL_ENABLED: "true",
    ADMIN_SETTINGS_DB_PASSWORD: "fixture-settings",
  });
  assert.equal(typeof settings.settings, "function");
  await settings.close();
  const duplicates = createLocalAdminRead(config, {
    ...env,
    ADMIN_DUPLICATES_LOCAL_ENABLED: "true",
    ADMIN_DUPLICATES_DB_PASSWORD: "fixture-duplicates",
  });
  assert.equal(typeof duplicates.duplicates.history, "function");
  assert.equal(typeof duplicates.duplicates.decide, "function");
  await duplicates.close();
  const referralReview = createLocalAdminRead(config, {
    ...env,
    ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED: "true",
    ADMIN_REFERRAL_REVIEW_DB_PASSWORD: "fixture-review",
  });
  assert.equal(typeof referralReview.referralReview.history, "function");
  assert.equal(typeof referralReview.referralReview.transition, "function");
  await referralReview.close();
  const admissionVerification = createLocalAdminRead(config, {
    ...env,
    ADMIN_ADMISSIONS_LOCAL_ENABLED: "true",
    ADMIN_ADMISSIONS_DB_PASSWORD: "fixture-admissions",
  });
  assert.equal(
    typeof admissionVerification.admissionVerification.history,
    "function",
  );
  assert.equal(
    typeof admissionVerification.admissionVerification.confirm,
    "function",
  );
  await admissionVerification.close();
});
