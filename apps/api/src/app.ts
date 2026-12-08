import { randomUUID } from "node:crypto";
import express, {
  type ErrorRequestHandler,
  type RequestHandler,
} from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { createAdminReadRouter } from "./admin-read-routes.js";
import type { AdminReadServices } from "./admin-read.js";
import type { AdminReadCursorService } from "./admin-read-cursor.js";
import type { AdminSettingsUpdate } from "./admin-settings.js";
import type { AdminDuplicateOperations } from "./admin-duplicates.js";
import type { AdminReferralReviewOperations } from "./admin-referral-review.js";
import type { AdminAdmissionVerificationOperations } from "./admin-admissions-verification.js";
import type { AdminRewardOperations } from "./admin-reward-decisions.js";
import type { AdminPrivacyRequestOperations } from "./admin-privacy-requests.js";
import type { AdminPlatformOperations } from "./admin-platform.js";
import {
  resolveAdminAuthorizationContext,
  type AdminSessionResponse,
  type AdminSessionResolver,
} from "./admin-auth.js";
import {
  ParticipantRegistrationRequiredError,
  ParticipantReferralSubmissionError,
  ParticipantRegistrationPolicyChangedError,
  parseParticipantRegistrationConsent,
  parseParticipantReferralSubmission,
} from "./participant.js";
import type {
  ParticipantReferral,
  ParticipantReward,
  ParticipantOverview,
  ParticipantReferralCode,
  ParticipantReferralLocale,
  ParticipantReferralSubmissionInput,
  ParticipantReferralSubmissionPolicy,
  ParticipantReferralSubmissionResult,
  ParticipantRegistrationPolicy,
  ParticipantRegistrationConsent,
} from "./participant.js";
import {
  PlatformAccountPolicyChangedError,
  PlatformAccountSuspendedError,
  parsePlatformAccountRegistrationConsent,
  parsePlatformUserProfileInput,
} from "./account.js";
import type {
  PlatformAccountLocale,
  PlatformAccountPolicy,
  PlatformAccountRegistrationConsent,
  PlatformUserProfile,
  PlatformUserProfileInput,
} from "./account.js";
import {
  StudentApplicationAccountSuspendedError,
  StudentApplicationDuplicateError,
  StudentApplicationEmailUnverifiedError,
  StudentApplicationIdempotencyConflictError,
  StudentApplicationRateLimitedError,
  parseIdempotencyKey,
  parseStudentApplicationReference,
  parseStudentApplicationSubmission,
} from "./applications.js";
import type {
  StudentApplicationDetail,
  StudentApplicationSubmissionInput,
  StudentApplicationSubmissionResult,
  StudentApplicationSummary,
} from "./applications.js";
import {
  PlatformSessionAccountSuspendedError,
  PlatformSessionUnauthorizedError,
  parseSessionId,
} from "./sessions.js";
import type { PlatformAuthSession } from "./sessions.js";

export interface ApiAppOptions {
  allowedOrigins: ReadonlySet<string>;
  checkDatabase: () => Promise<boolean>;
  verifyAccessToken: (accessToken: string) => Promise<string | null>;
  resolveAdminSession?: AdminSessionResolver;
  adminReadServices?: AdminReadServices;
  adminReadCursors?: AdminReadCursorService;
  adminSettingsUpdate?: AdminSettingsUpdate;
  adminDuplicateOperations?: AdminDuplicateOperations;
  adminReferralReviewOperations?: AdminReferralReviewOperations;
  adminAdmissionVerificationOperations?: AdminAdmissionVerificationOperations;
  adminRewardOperations?: AdminRewardOperations;
  adminPrivacyRequestOperations?: AdminPrivacyRequestOperations;
  adminPlatformOperations?: AdminPlatformOperations;
  bootstrapParticipant?: (
    accessToken: string,
    verifiedUserId: string,
  ) => Promise<void>;
  getParticipantOverview?: (
    accessToken: string,
    verifiedUserId: string,
  ) => Promise<ParticipantOverview>;
  getParticipantReferralCode?: (
    accessToken: string,
    verifiedUserId: string,
  ) => Promise<ParticipantReferralCode>;
  getParticipantReferrals?: (
    accessToken: string,
    verifiedUserId: string,
  ) => Promise<ParticipantReferral[]>;
  getParticipantRewards?: (
    accessToken: string,
    verifiedUserId: string,
  ) => Promise<ParticipantReward[]>;
  getParticipantReferralSubmissionPolicy?: (
    accessToken: string,
    locale: ParticipantReferralLocale,
  ) => Promise<ParticipantReferralSubmissionPolicy | null>;
  getParticipantRegistrationPolicy?: (
    locale: ParticipantReferralLocale,
  ) => Promise<ParticipantRegistrationPolicy | null>;
  registerParticipantConsent?: (
    accessToken: string,
    consent: ParticipantRegistrationConsent,
  ) => Promise<void>;
  submitParticipantReferral?: (
    accessToken: string,
    input: ParticipantReferralSubmissionInput,
  ) => Promise<ParticipantReferralSubmissionResult>;
  getPlatformAccountPolicy?: (
    locale: PlatformAccountLocale,
  ) => Promise<PlatformAccountPolicy | null>;
  registerPlatformAccount?: (
    accessToken: string,
    consent: PlatformAccountRegistrationConsent,
  ) => Promise<void>;
  getPlatformUserProfile?: (
    accessToken: string,
  ) => Promise<PlatformUserProfile | null>;
  updatePlatformUserProfile?: (
    accessToken: string,
    input: PlatformUserProfileInput,
  ) => Promise<PlatformUserProfile>;
  getStudentApplications?: (
    accessToken: string,
  ) => Promise<StudentApplicationSummary[]>;
  getStudentApplicationDetail?: (
    accessToken: string,
    reference: string,
  ) => Promise<StudentApplicationDetail | null>;
  submitStudentApplication?: (
    accessToken: string,
    idempotencyKey: string,
    input: StudentApplicationSubmissionInput,
  ) => Promise<StudentApplicationSubmissionResult>;
  listPlatformAuthSessions?: (
    accessToken: string,
  ) => Promise<PlatformAuthSession[]>;
  revokePlatformAuthSession?: (
    accessToken: string,
    sessionId: string,
  ) => Promise<boolean>;
  revokeOtherPlatformAuthSessions?: (accessToken: string) => Promise<number>;
  authSessionRateLimit?: { limit: number; windowMs: number };
  referralSubmissionRateLimit?: { limit: number; windowMs: number };
  applicationSubmissionRateLimit?: { limit: number; windowMs: number };
  log?: (entry: Record<string, string | number>) => void;
}

export function createApiApp({
  allowedOrigins,
  checkDatabase,
  verifyAccessToken,
  resolveAdminSession,
  adminReadServices,
  adminReadCursors,
  adminSettingsUpdate,
  adminDuplicateOperations,
  adminReferralReviewOperations,
  adminAdmissionVerificationOperations,
  adminRewardOperations,
  adminPrivacyRequestOperations,
  adminPlatformOperations,
  bootstrapParticipant,
  getParticipantOverview,
  getParticipantReferralCode,
  getParticipantReferrals,
  getParticipantRewards,
  getParticipantReferralSubmissionPolicy,
  getParticipantRegistrationPolicy,
  registerParticipantConsent,
  submitParticipantReferral,
  getPlatformAccountPolicy,
  registerPlatformAccount,
  getPlatformUserProfile,
  updatePlatformUserProfile,
  getStudentApplications,
  getStudentApplicationDetail,
  submitStudentApplication,
  listPlatformAuthSessions,
  revokePlatformAuthSession,
  revokeOtherPlatformAuthSessions,
  authSessionRateLimit = { limit: 120, windowMs: 60_000 },
  referralSubmissionRateLimit = { limit: 5, windowMs: 15 * 60_000 },
  applicationSubmissionRateLimit = { limit: 15, windowMs: 15 * 60_000 },
  log,
}: ApiAppOptions) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use("/admin/v1", (_req, res, next) => {
    res.setHeader("cache-control", "no-store");
    next();
  });

  const requestLogger: RequestHandler = (req, res, next) => {
    const requestId = randomUUID();
    const startedAt = performance.now();
    res.setHeader("x-request-id", requestId);
    res.on("finish", () => {
      log?.({
        event: "http_request",
        requestId,
        method: req.method,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - startedAt),
      });
    });
    next();
  };
  app.use(requestLogger);

  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (!origin) {
      if (req.method === "OPTIONS") return res.sendStatus(204);
      return next();
    }

    res.vary("Origin");
    if (!allowedOrigins.has(origin)) {
      return res.status(403).json({ error: "Origin is not allowed." });
    }

    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("access-control-allow-credentials", "true");
    if (req.method === "OPTIONS") {
      res.setHeader(
        "access-control-allow-methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      );
      res.setHeader(
        "access-control-allow-headers",
        "Content-Type, Authorization, X-CSRF-Token, Idempotency-Key",
      );
      return res.sendStatus(204);
    }
    next();
  });

  app.use(express.json({ limit: "16kb", strict: true }));

  app.get("/health/live", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.get("/health/ready", async (_req, res) => {
    try {
      if (!(await checkDatabase())) throw new Error("Readiness check failed.");
      res.status(200).json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });

  const sessionRateLimit = rateLimit({
    windowMs: authSessionRateLimit.windowMs,
    limit: authSessionRateLimit.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many session checks. Try again later." },
  });
  const referralSubmissionRateLimitMiddleware = rateLimit({
    windowMs: referralSubmissionRateLimit.windowMs,
    limit: referralSubmissionRateLimit.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.setHeader("cache-control", "no-store");
      res.status(429).json({ error: "Too many submissions. Try again later." });
    },
  });

  app.use(
    "/admin/v1",
    createAdminReadRouter({
      ...(resolveAdminSession ? { resolveAdminSession } : {}),
      verifyAccessToken,
      ...(adminReadServices ? { services: adminReadServices } : {}),
      ...(adminReadCursors ? { cursors: adminReadCursors } : {}),
      ...(adminSettingsUpdate ? { updateSetting: adminSettingsUpdate } : {}),
      ...(adminDuplicateOperations
        ? { duplicates: adminDuplicateOperations }
        : {}),
      ...(adminReferralReviewOperations
        ? { referralReview: adminReferralReviewOperations }
        : {}),
      ...(adminAdmissionVerificationOperations
        ? { admissionVerification: adminAdmissionVerificationOperations }
        : {}),
      ...(adminRewardOperations ? { rewards: adminRewardOperations } : {}),
      ...(adminPrivacyRequestOperations
        ? { privacyRequests: adminPrivacyRequestOperations }
        : {}),
      ...(adminPlatformOperations ? { platform: adminPlatformOperations } : {}),
      rateLimit: rateLimit({
        windowMs: authSessionRateLimit.windowMs,
        limit: authSessionRateLimit.limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { error: "Too many administrator reads. Try again later." },
      }),
      ...(log ? { log } : {}),
    }),
  );

  app.get("/auth/session", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const authorization = req.get("authorization");
    const bearer = authorization?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });

    try {
      const userId = await verifyAccessToken(bearer);
      if (!userId)
        return res.status(401).json({ error: "Authentication required." });
      return res.status(200).json({ userId });
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "auth_verification_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });

      return res
        .status(503)
        .json({ error: "Authentication is temporarily unavailable." });
    }
  });

  app.get(
    "/admin/session",
    (_req, res, next) => {
      res.setHeader("cache-control", "no-store");
      next();
    },
    sessionRateLimit,
    async (req, res) => {
      const adminSessionCredential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!adminSessionCredential)
        return res.status(401).json({ error: "Authentication required." });
      if (!resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });

      try {
        const context = await resolveAdminAuthorizationContext(
          adminSessionCredential,
          resolveAdminSession,
          verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (!context)
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        const response: AdminSessionResponse = {
          status: "authorized",
          capabilities: context.capabilities,
        };
        return res.status(200).json(response);
      } catch (error) {
        const requestId = res.getHeader("x-request-id");
        log?.({
          event: "admin_authorization_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      }
    },
  );

  app.post("/participant/bootstrap", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!bootstrapParticipant)
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      await bootstrapParticipant(bearer, verifiedUserId);
      return res.status(200).json({ status: "ready" });
    } catch (error) {
      if (error instanceof ParticipantRegistrationRequiredError)
        return res.status(409).json({ error: "registration_required" });
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "participant_bootstrap_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    }
  });

  app.get("/participant/registration-policy", async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const locale = req.query["locale"];
    if (
      locale !== "en" &&
      locale !== "tr" &&
      locale !== "fr" &&
      locale !== "sw"
    )
      return res.status(400).json({ error: "Invalid request." });
    if (!getParticipantRegistrationPolicy)
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });

    try {
      const policy = await getParticipantRegistrationPolicy(locale);
      if (!policy) return res.status(200).json({ available: false });
      return res.status(200).json({
        available: true,
        policyVersion: policy.policyVersion,
        noticeText: policy.noticeText,
        consentText: policy.consentText,
      });
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "participant_registration_policy_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    }
  });

  app.post(
    "/participant/registration-consent",
    sessionRateLimit,
    async (req, res) => {
      res.setHeader("cache-control", "no-store");
      const bearer = req
        .get("authorization")
        ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      if (!bearer)
        return res.status(401).json({ error: "Authentication required." });
      if (!registerParticipantConsent)
        return res
          .status(503)
          .json({ error: "Participant service is unavailable." });

      const consent = parseParticipantRegistrationConsent(req.body);
      if (!consent)
        return res.status(400).json({ error: "Invalid registration consent." });

      try {
        const verifiedUserId = await verifyAccessToken(bearer);
        if (!verifiedUserId)
          return res.status(401).json({ error: "Authentication required." });
        await registerParticipantConsent(bearer, consent);
        return res.status(200).json({ status: "ready" });
      } catch (error) {
        if (error instanceof ParticipantRegistrationPolicyChangedError)
          return res.status(409).json({ error: "policy_changed" });
        const requestId = res.getHeader("x-request-id");
        log?.({
          event: "participant_registration_consent_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Participant service is unavailable." });
      }
    },
  );

  app.get("/participant/overview", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!getParticipantOverview)
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const overview = await getParticipantOverview(bearer, verifiedUserId);
      return res.status(200).json(overview);
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "participant_overview_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    }
  });

  app.get("/participant/referral-link", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!getParticipantReferralCode)
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const referralCode = await getParticipantReferralCode(
        bearer,
        verifiedUserId,
      );
      return res.status(200).json(referralCode);
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "participant_referral_link_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    }
  });

  app.get("/participant/referrals", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!getParticipantReferrals)
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const referrals = await getParticipantReferrals(bearer, verifiedUserId);
      return res.status(200).json({ referrals });
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "participant_referrals_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    }
  });

  app.get(
    "/participant/referral-submission-policy",
    sessionRateLimit,
    async (req, res) => {
      res.setHeader("cache-control", "no-store");
      const bearer = req
        .get("authorization")
        ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      if (!bearer)
        return res.status(401).json({ error: "Authentication required." });
      if (!getParticipantReferralSubmissionPolicy)
        return res
          .status(503)
          .json({ error: "Participant service is unavailable." });

      const locale = req.query["locale"];
      if (
        locale !== "en" &&
        locale !== "tr" &&
        locale !== "fr" &&
        locale !== "sw"
      )
        return res.status(400).json({ error: "Invalid request." });

      try {
        const verifiedUserId = await verifyAccessToken(bearer);
        if (!verifiedUserId)
          return res.status(401).json({ error: "Authentication required." });
        if (
          locale !== "en" &&
          locale !== "tr" &&
          locale !== "fr" &&
          locale !== "sw"
        )
          return res.status(400).json({ error: "Invalid request." });
        const policy = await getParticipantReferralSubmissionPolicy(
          bearer,
          locale,
        );
        if (!policy) return res.status(200).json({ available: false });
        return res.status(200).json({ available: true, ...policy });
      } catch (error) {
        const requestId = res.getHeader("x-request-id");
        log?.({
          event: "participant_referral_policy_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Participant service is unavailable." });
      }
    },
  );

  app.post(
    "/participant/referrals",
    referralSubmissionRateLimitMiddleware,
    async (req, res) => {
      res.setHeader("cache-control", "no-store");
      const bearer = req
        .get("authorization")
        ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      if (!bearer)
        return res.status(401).json({ error: "Authentication required." });
      if (!submitParticipantReferral)
        return res
          .status(503)
          .json({ error: "Participant service is unavailable." });

      const input = parseParticipantReferralSubmission(req.body);
      if (!input)
        return res.status(400).json({ error: "Invalid referral submission." });

      try {
        const verifiedUserId = await verifyAccessToken(bearer);
        if (!verifiedUserId)
          return res.status(401).json({ error: "Authentication required." });
        const result = await submitParticipantReferral(bearer, input);
        return res.status(201).json(result);
      } catch (error) {
        if (error instanceof ParticipantReferralSubmissionError) {
          if (error.code === "P1101")
            return res.status(409).json({ error: "submission_unavailable" });
          if (error.code === "P1102")
            return res.status(409).json({ error: "idempotency_conflict" });
          if (error.code === "P1103")
            return res.status(409).json({ error: "policy_changed" });
          if (error.code === "P1104")
            return res.status(429).json({ error: "rate_limited" });
        }

        const requestId = res.getHeader("x-request-id");
        log?.({
          event: "participant_referral_submission_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Participant referral submission is unavailable." });
      }
    },
  );

  app.get("/participant/rewards", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!getParticipantRewards)
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const rewards = await getParticipantRewards(bearer, verifiedUserId);
      return res.status(200).json({ rewards });
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "participant_rewards_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Participant service is unavailable." });
    }
  });

  app.get("/account/policy", async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const locale = req.query["locale"];
    if (
      locale !== "en" &&
      locale !== "tr" &&
      locale !== "fr" &&
      locale !== "sw"
    )
      return res.status(400).json({ error: "Invalid request." });
    if (!getPlatformAccountPolicy)
      return res
        .status(503)
        .json({ error: "Account service is unavailable." });

    try {
      const policy = await getPlatformAccountPolicy(locale);
      if (!policy) return res.status(200).json({ available: false });
      return res.status(200).json({
        available: true,
        policyVersion: policy.policyVersion,
        noticeText: policy.noticeText,
        consentText: policy.consentText,
      });
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "platform_account_policy_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Account service is unavailable." });
    }
  });

  app.post("/account/register-consent", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req
      .get("authorization")
      ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!registerPlatformAccount)
      return res
        .status(503)
        .json({ error: "Account service is unavailable." });

    const consent = parsePlatformAccountRegistrationConsent(req.body);
    if (!consent)
      return res.status(400).json({ error: "Invalid registration consent." });

    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      await registerPlatformAccount(bearer, consent);
      return res.status(200).json({ status: "ready" });
    } catch (error) {
      if (error instanceof PlatformAccountPolicyChangedError)
        return res.status(409).json({ error: "policy_changed" });
      if (error instanceof PlatformAccountSuspendedError)
        return res.status(403).json({ error: "account_suspended" });
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "platform_account_registration_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Account service is unavailable." });
    }
  });

  app.get("/account/profile", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req
      .get("authorization")
      ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!getPlatformUserProfile)
      return res
        .status(503)
        .json({ error: "Account service is unavailable." });

    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const profile = await getPlatformUserProfile(bearer);
      return res.status(200).json({ profile });
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "platform_account_profile_read_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Account service is unavailable." });
    }
  });

  app.patch("/account/profile", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req
      .get("authorization")
      ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!updatePlatformUserProfile)
      return res
        .status(503)
        .json({ error: "Account service is unavailable." });

    const input = parsePlatformUserProfileInput(req.body);
    if (!input)
      return res.status(400).json({ error: "Invalid profile details." });

    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const profile = await updatePlatformUserProfile(bearer, input);
      return res.status(200).json({ profile });
    } catch (error) {
      if (error instanceof PlatformAccountSuspendedError)
        return res.status(403).json({ error: "account_suspended" });
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "platform_account_profile_update_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Account service is unavailable." });
    }
  });

  const appSubmissionLimiter = rateLimit({
    windowMs: applicationSubmissionRateLimit.windowMs,
    limit: applicationSubmissionRateLimit.limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: "application_rate_limited" });
    },
  });

  app.get("/account/applications", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req
      .get("authorization")
      ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!getStudentApplications)
      return res
        .status(503)
        .json({ error: "Application service is unavailable." });

    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const applications = await getStudentApplications(bearer);
      return res.status(200).json({ applications });
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "student_applications_list_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Application service is unavailable." });
    }
  });

  app.get(
    "/account/applications/:reference",
    sessionRateLimit,
    async (req, res) => {
      res.setHeader("cache-control", "no-store");
      const bearer = req
        .get("authorization")
        ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      if (!bearer)
        return res.status(401).json({ error: "Authentication required." });
      if (!getStudentApplicationDetail)
        return res
          .status(503)
          .json({ error: "Application service is unavailable." });

      const reference = parseStudentApplicationReference(
        req.params["reference"],
      );
      if (!reference)
        return res.status(400).json({ error: "Invalid application reference." });

      try {
        const verifiedUserId = await verifyAccessToken(bearer);
        if (!verifiedUserId)
          return res.status(401).json({ error: "Authentication required." });
        const application = await getStudentApplicationDetail(
          bearer,
          reference,
        );
        if (!application)
          return res.status(404).json({ error: "Application not found." });
        return res.status(200).json({ application });
      } catch (error) {
        const requestId = res.getHeader("x-request-id");
        log?.({
          event: "student_application_detail_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Application service is unavailable." });
      }
    },
  );

  app.post("/account/applications", appSubmissionLimiter, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req
      .get("authorization")
      ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!submitStudentApplication)
      return res
        .status(503)
        .json({ error: "Application service is unavailable." });

    const idempotencyKey = parseIdempotencyKey(req.get("idempotency-key"));
    if (!idempotencyKey)
      return res
        .status(400)
        .json({ error: "A valid Idempotency-Key header is required." });

    const input = parseStudentApplicationSubmission(req.body);
    if (!input)
      return res
        .status(400)
        .json({ error: "Invalid application submission details." });

    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const result = await submitStudentApplication(
        bearer,
        idempotencyKey,
        input,
      );
      return res
        .status(result.idempotentReplay ? 200 : 201)
        .json({ application: result });
    } catch (error) {
      if (error instanceof StudentApplicationDuplicateError)
        return res
          .status(409)
          .json({ error: "duplicate_active_application" });
      if (error instanceof StudentApplicationIdempotencyConflictError)
        return res.status(409).json({ error: "idempotency_conflict" });
      if (error instanceof StudentApplicationRateLimitedError)
        return res.status(429).json({ error: "application_rate_limited" });
      if (error instanceof StudentApplicationEmailUnverifiedError)
        return res.status(403).json({ error: "email_verification_required" });
      if (error instanceof StudentApplicationAccountSuspendedError)
        return res.status(403).json({ error: "account_suspended" });
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "student_application_submit_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Application service is unavailable." });
    }
  });

  app.get("/account/sessions", sessionRateLimit, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const bearer = req
      .get("authorization")
      ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!bearer)
      return res.status(401).json({ error: "Authentication required." });
    if (!listPlatformAuthSessions)
      return res
        .status(503)
        .json({ error: "Session service is unavailable." });

    try {
      const verifiedUserId = await verifyAccessToken(bearer);
      if (!verifiedUserId)
        return res.status(401).json({ error: "Authentication required." });
      const sessions = await listPlatformAuthSessions(bearer);
      return res.status(200).json({ sessions });
    } catch (error) {
      if (error instanceof PlatformSessionUnauthorizedError)
        return res.status(401).json({ error: "Authentication required." });
      if (error instanceof PlatformSessionAccountSuspendedError)
        return res.status(403).json({ error: "account_suspended" });
      const requestId = res.getHeader("x-request-id");
      log?.({
        event: "platform_sessions_list_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Session service is unavailable." });
    }
  });

  app.post(
    "/account/sessions/revoke-others",
    sessionRateLimit,
    async (req, res) => {
      res.setHeader("cache-control", "no-store");
      const bearer = req
        .get("authorization")
        ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      if (!bearer)
        return res.status(401).json({ error: "Authentication required." });
      if (!revokeOtherPlatformAuthSessions)
        return res
          .status(503)
          .json({ error: "Session service is unavailable." });

      try {
        const verifiedUserId = await verifyAccessToken(bearer);
        if (!verifiedUserId)
          return res.status(401).json({ error: "Authentication required." });
        const revokedCount = await revokeOtherPlatformAuthSessions(bearer);
        return res.status(200).json({ revokedCount });
      } catch (error) {
        if (error instanceof PlatformSessionUnauthorizedError)
          return res.status(401).json({ error: "Authentication required." });
        if (error instanceof PlatformSessionAccountSuspendedError)
          return res.status(403).json({ error: "account_suspended" });
        const requestId = res.getHeader("x-request-id");
        log?.({
          event: "platform_sessions_revoke_others_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Session service is unavailable." });
      }
    },
  );

  app.delete(
    "/account/sessions/:sessionId",
    sessionRateLimit,
    async (req, res) => {
      res.setHeader("cache-control", "no-store");
      const bearer = req
        .get("authorization")
        ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      if (!bearer)
        return res.status(401).json({ error: "Authentication required." });
      if (!revokePlatformAuthSession)
        return res
          .status(503)
          .json({ error: "Session service is unavailable." });

      const sessionId = parseSessionId(req.params["sessionId"]);
      if (!sessionId)
        return res.status(400).json({ error: "Invalid session identifier." });

      try {
        const verifiedUserId = await verifyAccessToken(bearer);
        if (!verifiedUserId)
          return res.status(401).json({ error: "Authentication required." });
        const revoked = await revokePlatformAuthSession(bearer, sessionId);
        if (!revoked)
          return res.status(404).json({ error: "Session not found." });
        return res.status(200).json({ revoked: true });
      } catch (error) {
        if (error instanceof PlatformSessionUnauthorizedError)
          return res.status(401).json({ error: "Authentication required." });
        if (error instanceof PlatformSessionAccountSuspendedError)
          return res.status(403).json({ error: "account_suspended" });
        const requestId = res.getHeader("x-request-id");
        log?.({
          event: "platform_session_revoke_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Session service is unavailable." });
      }
    },
  );

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  const errorHandler: ErrorRequestHandler = (
    error: unknown,
    _req,
    res,
    _next,
  ) => {
    void _next;
    const requestId = res.getHeader("x-request-id");
    log?.({
      event: "http_error",
      requestId: typeof requestId === "string" ? requestId : "unknown",
      errorType: error instanceof Error ? error.name : "UnknownError",
    });
    if (res.headersSent) return;
    const status =
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      (error.status === 400 || error.status === 413)
        ? error.status
        : 500;
    const message =
      status === 413
        ? "Request body is too large."
        : status === 400
          ? "Invalid request."
          : "Internal server error.";
    res.status(status).json({ error: message });
  };
  app.use(errorHandler);

  return app;
}
