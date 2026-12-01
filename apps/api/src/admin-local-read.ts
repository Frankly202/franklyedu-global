import { Pool } from "pg";

import { createAdminReadCursorService } from "./admin-read-cursor.js";
import { createAdminPostgresReadServices } from "./admin-postgres-read.js";
import { createAdminPostgresSettings } from "./admin-postgres-settings.js";
import { createAdminPostgresDuplicates } from "./admin-postgres-duplicates.js";
import { createAdminPostgresReferralReview } from "./admin-postgres-referral-review.js";
import { createAdminPostgresAdmissionsVerification } from "./admin-postgres-admissions-verification.js";
import { createAdminPostgresRewardDecisions } from "./admin-postgres-reward-decisions.js";
import { createAdminPostgresPrivacyRequests } from "./admin-postgres-privacy-requests.js";
import type { ApiConfig } from "./config.js";

export function createLocalAdminRead(
  config: ApiConfig,
  env: NodeJS.ProcessEnv = process.env,
) {
  const enabled = env["ADMIN_READ_LOCAL_ENABLED"];
  const settingsEnabled = env["ADMIN_SETTINGS_LOCAL_ENABLED"];
  const duplicateEnabled = env["ADMIN_DUPLICATES_LOCAL_ENABLED"];
  const referralReviewEnabled = env["ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED"];
  const admissionVerificationEnabled = env["ADMIN_ADMISSIONS_LOCAL_ENABLED"];
  const rewardEnabled = env["ADMIN_REWARDS_LOCAL_ENABLED"];
  const privacyRequestsEnabled = env["ADMIN_PRIVACY_REQUESTS_LOCAL_ENABLED"];
  if (
    privacyRequestsEnabled &&
    privacyRequestsEnabled !== "false" &&
    privacyRequestsEnabled !== "true"
  )
    throw new Error("Invalid local privacy request flag.");
  if (rewardEnabled && rewardEnabled !== "false" && rewardEnabled !== "true")
    throw new Error("Invalid local reward decision flag.");
  if (
    duplicateEnabled &&
    duplicateEnabled !== "false" &&
    duplicateEnabled !== "true"
  )
    throw new Error("Invalid local duplicate review flag.");
  if (
    referralReviewEnabled &&
    referralReviewEnabled !== "false" &&
    referralReviewEnabled !== "true"
  )
    throw new Error("Invalid local referral review flag.");
  if (
    admissionVerificationEnabled &&
    admissionVerificationEnabled !== "false" &&
    admissionVerificationEnabled !== "true"
  )
    throw new Error("Invalid local admission verification flag.");
  if (
    settingsEnabled &&
    settingsEnabled !== "false" &&
    settingsEnabled !== "true"
  )
    throw new Error("Invalid local administrator settings flag.");
  if (!enabled || enabled === "false") {
    if (settingsEnabled === "true")
      throw new Error(
        "Local administrator settings require the local read adapter.",
      );
    if (duplicateEnabled === "true")
      throw new Error(
        "Local duplicate review requires the local read adapter.",
      );
    if (referralReviewEnabled === "true")
      throw new Error("Local referral review requires the local read adapter.");
    if (admissionVerificationEnabled === "true")
      throw new Error(
        "Local admission verification requires the local read adapter.",
      );
    if (rewardEnabled === "true")
      throw new Error("Local reward decisions require the local read adapter.");
    if (privacyRequestsEnabled === "true")
      throw new Error("Local privacy requests require the local read adapter.");
    return null;
  }
  if (enabled !== "true")
    throw new Error("Invalid local administrator read setting.");
  if (
    config.nodeEnv !== "development" ||
    config.supabaseUrl.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(config.supabaseUrl.hostname)
  )
    throw new Error(
      "Administrator database reads are restricted to local development.",
    );
  const port = Number(env["ADMIN_READ_DB_PORT"]);
  const password = env["ADMIN_READ_DB_PASSWORD"];
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !password)
    throw new Error(
      "Local administrator database configuration is unavailable.",
    );
  const cursors = createAdminReadCursorService(env);
  const pool = new Pool({
    host: "127.0.0.1",
    port,
    database: "postgres",
    user: "referral_admin_read_api",
    password,
    ssl: false,
    max: 2,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
  });
  let settingsPool: Pool | undefined;
  let duplicatePool: Pool | undefined;
  let referralReviewPool: Pool | undefined;
  let admissionVerificationPool: Pool | undefined;
  let rewardPool: Pool | undefined;
  let privacyRequestsPool: Pool | undefined;
  if (settingsEnabled === "true") {
    const settingsPassword = env["ADMIN_SETTINGS_DB_PASSWORD"];
    if (!settingsPassword)
      throw new Error(
        "Local administrator settings configuration is unavailable.",
      );
    settingsPool = new Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_settings_api",
      password: settingsPassword,
      ssl: false,
      max: 2,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
  }
  if (duplicateEnabled === "true") {
    const duplicatePassword = env["ADMIN_DUPLICATES_DB_PASSWORD"];
    if (!duplicatePassword)
      throw new Error("Local duplicate review configuration is unavailable.");
    duplicatePool = new Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_duplicate_api",
      password: duplicatePassword,
      ssl: false,
      max: 2,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
  }
  if (referralReviewEnabled === "true") {
    const referralReviewPassword = env["ADMIN_REFERRAL_REVIEW_DB_PASSWORD"];
    if (!referralReviewPassword)
      throw new Error("Local referral review configuration is unavailable.");
    referralReviewPool = new Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_review_api",
      password: referralReviewPassword,
      ssl: false,
      max: 2,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
  }
  if (admissionVerificationEnabled === "true") {
    const admissionVerificationPassword = env["ADMIN_ADMISSIONS_DB_PASSWORD"];
    if (!admissionVerificationPassword)
      throw new Error(
        "Local admission verification configuration is unavailable.",
      );
    admissionVerificationPool = new Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_verification_api",
      password: admissionVerificationPassword,
      ssl: false,
      max: 2,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
  }
  if (rewardEnabled === "true") {
    const rewardPassword = env["ADMIN_REWARDS_DB_PASSWORD"];
    if (!rewardPassword)
      throw new Error("Local reward decision configuration is unavailable.");
    rewardPool = new Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_reward_api",
      password: rewardPassword,
      ssl: false,
      max: 2,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
  }
  if (privacyRequestsEnabled === "true") {
    const privacyRequestsPassword = env["ADMIN_PRIVACY_REQUESTS_DB_PASSWORD"];
    if (!privacyRequestsPassword)
      throw new Error("Local privacy request configuration is unavailable.");
    privacyRequestsPool = new Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_privacy_requests_api",
      password: privacyRequestsPassword,
      ssl: false,
      max: 2,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
  }
  return {
    services: createAdminPostgresReadServices(pool, rewardEnabled === "true"),
    cursors,
    settings: settingsPool
      ? createAdminPostgresSettings(settingsPool)
      : undefined,
    duplicates: duplicatePool
      ? createAdminPostgresDuplicates(duplicatePool)
      : undefined,
    referralReview: referralReviewPool
      ? createAdminPostgresReferralReview(referralReviewPool)
      : undefined,
    admissionVerification: admissionVerificationPool
      ? createAdminPostgresAdmissionsVerification(admissionVerificationPool)
      : undefined,
    rewards: rewardPool
      ? createAdminPostgresRewardDecisions(rewardPool)
      : undefined,
    privacyRequests: privacyRequestsPool
      ? createAdminPostgresPrivacyRequests(privacyRequestsPool)
      : undefined,
    close: async () => {
      await Promise.all([
        pool.end(),
        ...(settingsPool ? [settingsPool.end()] : []),
        ...(duplicatePool ? [duplicatePool.end()] : []),
        ...(referralReviewPool ? [referralReviewPool.end()] : []),
        ...(admissionVerificationPool ? [admissionVerificationPool.end()] : []),
        ...(rewardPool ? [rewardPool.end()] : []),
        ...(privacyRequestsPool ? [privacyRequestsPool.end()] : []),
      ]);
    },
  };
}

function parseBooleanFlag(
  value: string | undefined,
  label: string,
): boolean | undefined {
  if (value === undefined || value === "") return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`Invalid ${label} flag.`);
}

function parseRemoteSsl(
  env: NodeJS.ProcessEnv,
  label: string,
): { rejectUnauthorized: boolean; ca?: string } {
  const ca = env["ADMIN_DB_SSL_CA"]?.trim();
  const rejectUnauthorized = parseBooleanFlag(
    env["ADMIN_DB_SSL_REJECT_UNAUTHORIZED"],
    `${label} database TLS`,
  );
  if (ca) {
    return { ca, rejectUnauthorized: rejectUnauthorized ?? true };
  }
  return { rejectUnauthorized: rejectUnauthorized ?? true };
}

function createManagedPool(options: {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: { rejectUnauthorized: boolean; ca?: string };
}): Pool {
  const pool = new Pool({
    ...options,
    max: 2,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 10_000,
  });
  pool.on("error", (error) => {
    console.error(
      JSON.stringify({
        event: "admin_db_pool_error",
        errorType: error instanceof Error ? error.name : "UnknownError",
      }),
    );
  });
  return pool;
}

function createRemoteAdminRead(
  mode: "staging" | "production",
  config: ApiConfig,
  env: NodeJS.ProcessEnv = process.env,
) {
  const prefix = mode === "production" ? "ADMIN_PRODUCTION" : "ADMIN_STAGING";
  const label = mode === "production" ? "production" : "staging";
  const title = mode === "production" ? "Production" : "Staging";
  const otherPrefix =
    mode === "production" ? "ADMIN_STAGING" : "ADMIN_PRODUCTION";

  const enabled = parseBooleanFlag(
    env[`${prefix}_READ_ENABLED`],
    `${label} administrator read`,
  );
  const settingsEnabled = parseBooleanFlag(
    env[`${prefix}_SETTINGS_ENABLED`],
    `${label} administrator settings`,
  );
  const duplicateEnabled = parseBooleanFlag(
    env[`${prefix}_DUPLICATES_ENABLED`],
    `${label} duplicate review`,
  );
  const referralReviewEnabled = parseBooleanFlag(
    env[`${prefix}_REFERRAL_REVIEW_ENABLED`],
    `${label} referral review`,
  );
  const admissionVerificationEnabled = parseBooleanFlag(
    env[`${prefix}_ADMISSIONS_ENABLED`],
    `${label} admission verification`,
  );
  const rewardEnabled = parseBooleanFlag(
    env[`${prefix}_REWARDS_ENABLED`],
    `${label} reward decision`,
  );
  const privacyRequestsEnabled = parseBooleanFlag(
    env[`${prefix}_PRIVACY_REQUESTS_ENABLED`],
    `${label} privacy request`,
  );

  if (!enabled) {
    if (
      settingsEnabled ||
      duplicateEnabled ||
      referralReviewEnabled ||
      admissionVerificationEnabled ||
      rewardEnabled ||
      privacyRequestsEnabled
    ) {
      throw new Error(
        `${title} administrator features require the ${label} read adapter.`,
      );
    }
    return null;
  }

  if (
    env["ADMIN_READ_LOCAL_ENABLED"] === "true" ||
    env[`${otherPrefix}_READ_ENABLED`] === "true"
  ) {
    throw new Error(
      "Only one administrator database adapter may be enabled.",
    );
  }

  if (mode === "production" && config.nodeEnv !== "production") {
    throw new Error(
      "Production administrator database reads require NODE_ENV=production.",
    );
  }

  if (config.supabaseUrl.protocol !== "https:") {
    throw new Error(
      `${title} administrator database reads require an HTTPS Supabase URL.`,
    );
  }

  const host = env["ADMIN_DB_HOST"]?.trim();
  const port = Number(env["ADMIN_DB_PORT"] ?? "5432");
  const database = env["ADMIN_DB_NAME"]?.trim() || "postgres";
  const userSuffix = env["ADMIN_DB_USER_SUFFIX"]?.trim() || "";
  const password = env["ADMIN_READ_DB_PASSWORD"];
  if (
    !host ||
    /\s/.test(host) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !password
  ) {
    throw new Error(
      `${title} administrator database configuration is unavailable.`,
    );
  }

  const ssl = parseRemoteSsl(env, label);
  const cursors = createAdminReadCursorService(env);
  const roleUser = (role: string) => `${role}${userSuffix}`;

  const pool = createManagedPool({
    host,
    port,
    database,
    user: roleUser("referral_admin_read_api"),
    password,
    ssl,
  });

  let settingsPool: Pool | undefined;
  let duplicatePool: Pool | undefined;
  let referralReviewPool: Pool | undefined;
  let admissionVerificationPool: Pool | undefined;
  let rewardPool: Pool | undefined;
  let privacyRequestsPool: Pool | undefined;

  if (settingsEnabled) {
    const settingsPassword = env["ADMIN_SETTINGS_DB_PASSWORD"];
    if (!settingsPassword)
      throw new Error(
        `${title} administrator settings configuration is unavailable.`,
      );
    settingsPool = createManagedPool({
      host,
      port,
      database,
      user: roleUser("referral_admin_settings_api"),
      password: settingsPassword,
      ssl,
    });
  }
  if (duplicateEnabled) {
    const duplicatePassword = env["ADMIN_DUPLICATES_DB_PASSWORD"];
    if (!duplicatePassword)
      throw new Error(
        `${title} duplicate review configuration is unavailable.`,
      );
    duplicatePool = createManagedPool({
      host,
      port,
      database,
      user: roleUser("referral_admin_duplicate_api"),
      password: duplicatePassword,
      ssl,
    });
  }
  if (referralReviewEnabled) {
    const referralReviewPassword = env["ADMIN_REFERRAL_REVIEW_DB_PASSWORD"];
    if (!referralReviewPassword)
      throw new Error(`${title} referral review configuration is unavailable.`);
    referralReviewPool = createManagedPool({
      host,
      port,
      database,
      user: roleUser("referral_admin_review_api"),
      password: referralReviewPassword,
      ssl,
    });
  }
  if (admissionVerificationEnabled) {
    const admissionVerificationPassword = env["ADMIN_ADMISSIONS_DB_PASSWORD"];
    if (!admissionVerificationPassword)
      throw new Error(
        `${title} admission verification configuration is unavailable.`,
      );
    admissionVerificationPool = createManagedPool({
      host,
      port,
      database,
      user: roleUser("referral_admin_verification_api"),
      password: admissionVerificationPassword,
      ssl,
    });
  }
  if (rewardEnabled) {
    const rewardPassword = env["ADMIN_REWARDS_DB_PASSWORD"];
    if (!rewardPassword)
      throw new Error(`${title} reward decision configuration is unavailable.`);
    rewardPool = createManagedPool({
      host,
      port,
      database,
      user: roleUser("referral_admin_reward_api"),
      password: rewardPassword,
      ssl,
    });
  }
  if (privacyRequestsEnabled) {
    const privacyRequestsPassword = env["ADMIN_PRIVACY_REQUESTS_DB_PASSWORD"];
    if (!privacyRequestsPassword)
      throw new Error(`${title} privacy request configuration is unavailable.`);
    privacyRequestsPool = createManagedPool({
      host,
      port,
      database,
      user: roleUser("referral_privacy_requests_api"),
      password: privacyRequestsPassword,
      ssl,
    });
  }

  return {
    services: createAdminPostgresReadServices(pool, Boolean(rewardEnabled)),
    cursors,
    settings: settingsPool
      ? createAdminPostgresSettings(settingsPool)
      : undefined,
    duplicates: duplicatePool
      ? createAdminPostgresDuplicates(duplicatePool)
      : undefined,
    referralReview: referralReviewPool
      ? createAdminPostgresReferralReview(referralReviewPool)
      : undefined,
    admissionVerification: admissionVerificationPool
      ? createAdminPostgresAdmissionsVerification(admissionVerificationPool)
      : undefined,
    rewards: rewardPool
      ? createAdminPostgresRewardDecisions(rewardPool)
      : undefined,
    privacyRequests: privacyRequestsPool
      ? createAdminPostgresPrivacyRequests(privacyRequestsPool)
      : undefined,
    close: async () => {
      await Promise.all([
        pool.end(),
        ...(settingsPool ? [settingsPool.end()] : []),
        ...(duplicatePool ? [duplicatePool.end()] : []),
        ...(referralReviewPool ? [referralReviewPool.end()] : []),
        ...(admissionVerificationPool ? [admissionVerificationPool.end()] : []),
        ...(rewardPool ? [rewardPool.end()] : []),
        ...(privacyRequestsPool ? [privacyRequestsPool.end()] : []),
      ]);
    },
  };
}

export function createStagingAdminRead(
  config: ApiConfig,
  env: NodeJS.ProcessEnv = process.env,
) {
  return createRemoteAdminRead("staging", config, env);
}

export function createProductionAdminRead(
  config: ApiConfig,
  env: NodeJS.ProcessEnv = process.env,
) {
  return createRemoteAdminRead("production", config, env);
}
