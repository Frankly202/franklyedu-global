import { createClient } from "@supabase/supabase-js";

import { createApiApp } from "./app.js";
import { createSupabaseAdminSessionResolver } from "./admin-session.js";
import {
  createLocalAdminRead,
  createProductionAdminRead,
  createStagingAdminRead,
} from "./admin-local-read.js";
import { createAccessTokenVerifier } from "./auth.js";
import {
  createParticipantBootstrap,
  createParticipantReferralCode,
  createParticipantOverview,
  createParticipantReferrals,
  createParticipantRewards,
  createParticipantReferralSubmissionPolicy,
  createParticipantReferralSubmission,
  createParticipantRegistrationPolicy,
  createParticipantRegistrationConsent,
} from "./participant.js";
import {
  createPlatformAccountPolicyReader,
  createPlatformAccountRegistrar,
  createPlatformUserProfileReader,
  createPlatformUserProfileUpdater,
} from "./account.js";
import {
  createStudentApplicationDetailReader,
  createStudentApplicationsListReader,
  createStudentApplicationSubmitter,
} from "./applications.js";
import {
  createPlatformAuthSessionRevoker,
  createPlatformAuthSessionsReader,
  createPlatformOtherAuthSessionsRevoker,
} from "./sessions.js";
import { createSupabaseAdminPlatformOperations } from "./admin-platform.js";
import { loadConfig } from "./config.js";

try {
  const config = loadConfig();
  const supabaseOptions = {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  };
  const databaseClient = createClient(
    config.supabaseUrl.href.replace(/\/$/, ""),
    config.supabaseServiceRoleKey,
    supabaseOptions,
  );
  const supabaseUrl = config.supabaseUrl.href.replace(/\/$/, "");
  const verifyAccessToken = createAccessTokenVerifier(
    supabaseUrl,
    config.supabaseAnonKey,
  );
  const adminReadAdapters = [
    createLocalAdminRead(config),
    createStagingAdminRead(config),
    createProductionAdminRead(config),
  ].filter(
    (adapter): adapter is NonNullable<typeof adapter> => adapter !== null,
  );
  if (adminReadAdapters.length > 1) {
    throw new Error("Only one administrator database adapter may be enabled.");
  }
  const localAdminRead = adminReadAdapters[0] ?? null;

  const app = createApiApp({
    allowedOrigins: config.allowedOrigins,
    checkDatabase: async () => {
      const { data, error } = await databaseClient.rpc(
        "referral_api_health_check",
      );
      if (error) return false;
      return data === true;
    },
    verifyAccessToken,
    resolveAdminSession: createSupabaseAdminSessionResolver(
      supabaseUrl,
      config.supabaseAnonKey,
      verifyAccessToken,
      process.env,
      Boolean(localAdminRead?.settings),
      Boolean(localAdminRead?.duplicates),
      Boolean(localAdminRead?.referralReview),
      Boolean(localAdminRead?.admissionVerification),
      Boolean(localAdminRead?.rewards),
      Boolean(localAdminRead?.privacyRequests),
      Boolean(localAdminRead),
    ),
    ...(localAdminRead
      ? {
          adminReadServices: localAdminRead.services,
          adminReadCursors: localAdminRead.cursors,
          adminSettingsUpdate: localAdminRead.settings,
          adminDuplicateOperations: localAdminRead.duplicates,
          adminReferralReviewOperations: localAdminRead.referralReview,
          adminAdmissionVerificationOperations:
            localAdminRead.admissionVerification,
          adminRewardOperations: localAdminRead.rewards,
          adminPrivacyRequestOperations: localAdminRead.privacyRequests,
          adminPlatformOperations: createSupabaseAdminPlatformOperations(
            supabaseUrl,
            config.supabaseAnonKey,
          ),
        }
      : {}),
    bootstrapParticipant: createParticipantBootstrap(
      config.supabaseUrl.href.replace(/\/$/, ""),
      config.supabaseAnonKey,
    ),
    getParticipantOverview: createParticipantOverview(
      config.supabaseUrl.href.replace(/\/$/, ""),
      config.supabaseAnonKey,
    ),
    getParticipantReferralCode: createParticipantReferralCode(
      config.supabaseUrl.href.replace(/\/$/, ""),
      config.supabaseAnonKey,
    ),
    getParticipantReferrals: createParticipantReferrals(
      config.supabaseUrl.href.replace(/\/$/, ""),
      config.supabaseAnonKey,
      Boolean(localAdminRead?.admissionVerification),
    ),
    getParticipantRewards: createParticipantRewards(
      config.supabaseUrl.href.replace(/\/$/, ""),
      config.supabaseAnonKey,
      Boolean(localAdminRead?.rewards),
    ),
    getParticipantReferralSubmissionPolicy:
      createParticipantReferralSubmissionPolicy(
        config.supabaseUrl.href.replace(/\/$/, ""),
        config.supabaseAnonKey,
      ),
    getParticipantRegistrationPolicy: createParticipantRegistrationPolicy(
      config.supabaseUrl.href.replace(/\/$/, ""),
      config.supabaseAnonKey,
    ),
    registerParticipantConsent: createParticipantRegistrationConsent(
      config.supabaseUrl.href.replace(/\/$/, ""),
      config.supabaseAnonKey,
    ),
    submitParticipantReferral: createParticipantReferralSubmission(
      config.supabaseUrl.href.replace(/\/$/, ""),
      config.supabaseAnonKey,
    ),
    getPlatformAccountPolicy: createPlatformAccountPolicyReader(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    registerPlatformAccount: createPlatformAccountRegistrar(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    getPlatformUserProfile: createPlatformUserProfileReader(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    updatePlatformUserProfile: createPlatformUserProfileUpdater(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    getStudentApplications: createStudentApplicationsListReader(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    getStudentApplicationDetail: createStudentApplicationDetailReader(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    submitStudentApplication: createStudentApplicationSubmitter(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    listPlatformAuthSessions: createPlatformAuthSessionsReader(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    revokePlatformAuthSession: createPlatformAuthSessionRevoker(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    revokeOtherPlatformAuthSessions: createPlatformOtherAuthSessionsRevoker(
      supabaseUrl,
      config.supabaseAnonKey,
    ),
    log: (entry) => {
      const serialized = JSON.stringify(entry);
      if (entry["event"] === "http_error") console.error(serialized);
      else console.info(serialized);
    },
  });

  app.listen(config.port, "0.0.0.0", () => {
    console.info(JSON.stringify({ event: "api_started", port: config.port }));
  });
} catch (error) {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(JSON.stringify({ event: "api_startup_failed", errorType }));
  process.exitCode = 1;
}
