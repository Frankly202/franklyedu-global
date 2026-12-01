import assert from "node:assert/strict";
import test from "node:test";

import {
  createLocalAdminRead,
  createProductionAdminRead,
  createStagingAdminRead,
} from "../dist/src/admin-local-read.js";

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

test("staging database reads are disabled by default and validate staging configuration", async () => {
  const stagingConfig = {
    nodeEnv: "production",
    supabaseUrl: new URL("https://example.supabase.co"),
  };
  const stagingEnv = {
    ADMIN_STAGING_READ_ENABLED: "true",
    ADMIN_DB_HOST: "aws-0-eu-west-1.pooler.supabase.com",
    ADMIN_DB_PORT: "5432",
    ADMIN_DB_USER_SUFFIX: ".example",
    ADMIN_READ_DB_PASSWORD: "fixture-staging-read",
    ADMIN_SESSION_PROOF_SECRET: "b2".repeat(32),
  };

  assert.equal(createStagingAdminRead(stagingConfig, {}), null);
  assert.equal(
    createStagingAdminRead(stagingConfig, {
      ADMIN_STAGING_READ_ENABLED: "false",
    }),
    null,
  );
  assert.throws(() =>
    createStagingAdminRead(stagingConfig, {
      ADMIN_STAGING_READ_ENABLED: "yes",
    }),
  );
  assert.throws(() =>
    createStagingAdminRead(stagingConfig, {
      ADMIN_STAGING_SETTINGS_ENABLED: "true",
    }),
  );
  assert.throws(() =>
    createStagingAdminRead(
      { ...stagingConfig, supabaseUrl: new URL("http://127.0.0.1:54321") },
      stagingEnv,
    ),
  );
  assert.throws(() =>
    createStagingAdminRead(stagingConfig, {
      ...stagingEnv,
      ADMIN_READ_LOCAL_ENABLED: "true",
    }),
  );
  assert.throws(() =>
    createStagingAdminRead(stagingConfig, { ...stagingEnv, ADMIN_DB_HOST: "" }),
  );
  assert.throws(() =>
    createStagingAdminRead(stagingConfig, {
      ...stagingEnv,
      ADMIN_DB_PORT: "0",
    }),
  );
  assert.throws(() =>
    createStagingAdminRead(stagingConfig, {
      ...stagingEnv,
      ADMIN_READ_DB_PASSWORD: "",
    }),
  );
  assert.throws(() =>
    createStagingAdminRead(stagingConfig, {
      ...stagingEnv,
      ADMIN_SESSION_PROOF_SECRET: "",
    }),
  );

  const reads = createStagingAdminRead(stagingConfig, {
    ...stagingEnv,
    ADMIN_STAGING_SETTINGS_ENABLED: "true",
    ADMIN_SETTINGS_DB_PASSWORD: "fixture-settings",
    ADMIN_STAGING_DUPLICATES_ENABLED: "true",
    ADMIN_DUPLICATES_DB_PASSWORD: "fixture-duplicates",
    ADMIN_STAGING_REFERRAL_REVIEW_ENABLED: "true",
    ADMIN_REFERRAL_REVIEW_DB_PASSWORD: "fixture-review",
    ADMIN_STAGING_ADMISSIONS_ENABLED: "true",
    ADMIN_ADMISSIONS_DB_PASSWORD: "fixture-admissions",
    ADMIN_STAGING_REWARDS_ENABLED: "true",
    ADMIN_REWARDS_DB_PASSWORD: "fixture-rewards",
  });
  assert.ok(reads);
  assert.equal(typeof reads.services.referrals, "function");
  assert.equal(typeof reads.settings, "function");
  assert.equal(typeof reads.duplicates.decide, "function");
  assert.equal(typeof reads.referralReview.transition, "function");
  assert.equal(typeof reads.admissionVerification.confirm, "function");
  assert.equal(typeof reads.rewards.recordPayment, "function");
  assert.equal(reads.privacyRequests, undefined);
  await reads.close();
});

test("production database reads are disabled by default and enforce strict production checks", async () => {
  const productionConfig = {
    nodeEnv: "production",
    supabaseUrl: new URL("https://example.supabase.co"),
  };
  const productionEnv = {
    ADMIN_PRODUCTION_READ_ENABLED: "true",
    ADMIN_DB_HOST: "aws-0-eu-west-1.pooler.supabase.com",
    ADMIN_DB_PORT: "5432",
    ADMIN_DB_USER_SUFFIX: ".example",
    ADMIN_READ_DB_PASSWORD: "fixture-prod-read",
    ADMIN_SESSION_PROOF_SECRET: "c3".repeat(32),
  };

  assert.equal(createProductionAdminRead(productionConfig, {}), null);
  assert.equal(
    createProductionAdminRead(productionConfig, {
      ADMIN_PRODUCTION_READ_ENABLED: "false",
    }),
    null,
  );
  assert.throws(() =>
    createProductionAdminRead(productionConfig, {
      ADMIN_PRODUCTION_READ_ENABLED: "yes",
    }),
  );
  assert.throws(() =>
    createProductionAdminRead(productionConfig, {
      ADMIN_PRODUCTION_SETTINGS_ENABLED: "true",
    }),
  );
  assert.throws(() =>
    createProductionAdminRead(
      { ...productionConfig, nodeEnv: "development" },
      productionEnv,
    ),
  );
  assert.throws(() =>
    createProductionAdminRead(
      { ...productionConfig, supabaseUrl: new URL("http://127.0.0.1:54321") },
      productionEnv,
    ),
  );
  assert.throws(() =>
    createProductionAdminRead(productionConfig, {
      ...productionEnv,
      ADMIN_READ_LOCAL_ENABLED: "true",
    }),
  );
  assert.throws(() =>
    createProductionAdminRead(productionConfig, {
      ...productionEnv,
      ADMIN_STAGING_READ_ENABLED: "true",
    }),
  );
  assert.throws(() =>
    createStagingAdminRead(productionConfig, {
      ADMIN_STAGING_READ_ENABLED: "true",
      ADMIN_PRODUCTION_READ_ENABLED: "true",
      ADMIN_DB_HOST: "aws-0-eu-west-1.pooler.supabase.com",
      ADMIN_READ_DB_PASSWORD: "fixture-read",
      ADMIN_SESSION_PROOF_SECRET: "c3".repeat(32),
    }),
  );
  assert.throws(() =>
    createProductionAdminRead(productionConfig, {
      ...productionEnv,
      ADMIN_DB_HOST: "",
    }),
  );
  assert.throws(() =>
    createProductionAdminRead(productionConfig, {
      ...productionEnv,
      ADMIN_DB_PORT: "0",
    }),
  );
  assert.throws(() =>
    createProductionAdminRead(productionConfig, {
      ...productionEnv,
      ADMIN_READ_DB_PASSWORD: "",
    }),
  );
  assert.throws(() =>
    createProductionAdminRead(productionConfig, {
      ...productionEnv,
      ADMIN_SESSION_PROOF_SECRET: "",
    }),
  );

  const reads = createProductionAdminRead(productionConfig, {
    ...productionEnv,
    ADMIN_PRODUCTION_SETTINGS_ENABLED: "true",
    ADMIN_SETTINGS_DB_PASSWORD: "fixture-settings",
    ADMIN_PRODUCTION_DUPLICATES_ENABLED: "true",
    ADMIN_DUPLICATES_DB_PASSWORD: "fixture-duplicates",
    ADMIN_PRODUCTION_REFERRAL_REVIEW_ENABLED: "true",
    ADMIN_REFERRAL_REVIEW_DB_PASSWORD: "fixture-review",
    ADMIN_PRODUCTION_ADMISSIONS_ENABLED: "true",
    ADMIN_ADMISSIONS_DB_PASSWORD: "fixture-admissions",
    ADMIN_PRODUCTION_REWARDS_ENABLED: "true",
    ADMIN_REWARDS_DB_PASSWORD: "fixture-rewards",
    ADMIN_PRODUCTION_PRIVACY_REQUESTS_ENABLED: "true",
    ADMIN_PRIVACY_REQUESTS_DB_PASSWORD: "fixture-privacy",
  });
  assert.ok(reads);
  assert.equal(typeof reads.services.referrals, "function");
  assert.equal(typeof reads.settings, "function");
  assert.equal(typeof reads.duplicates.decide, "function");
  assert.equal(typeof reads.referralReview.transition, "function");
  assert.equal(typeof reads.admissionVerification.confirm, "function");
  assert.equal(typeof reads.rewards.recordPayment, "function");
  assert.equal(typeof reads.privacyRequests.list, "function");
  await reads.close();
});
