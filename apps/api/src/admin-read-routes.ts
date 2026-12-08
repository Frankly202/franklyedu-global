import { Router, type RequestHandler } from "express";
import {
  hasAdminCapability,
  resolveAdminAuthorizationContext,
  type AdminAuthorizationContext,
  type AdminCapability,
  type AdminSessionResolver,
} from "./admin-auth.js";
import {
  auditRead,
  duplicateRead,
  referralRead,
  rewardRead,
  parseAdminReadQuery,
  validateAdminReadPage,
  validateAdminOverview,
  validateStudentRewardPolicy,
  validatePartnerCommissionPolicy,
  isBigintId,
  type AdminReadDefinition,
  type AdminReadService,
  type AdminReadServices,
} from "./admin-read.js";
import type { AdminReadCursorService } from "./admin-read-cursor.js";
import {
  parseSettingUpdate,
  SettingsConflict,
  SettingsInvalid,
  validateProgrammeSetting,
  type AdminSettingsUpdate,
  type SettingKind,
} from "./admin-settings.js";
import {
  DuplicateConflict,
  DuplicateDenied,
  DuplicateInvalid,
  isPositiveBigint,
  parseDuplicateDecision,
  validateDuplicateHistory,
  type AdminDuplicateOperations,
} from "./admin-duplicates.js";
import {
  ReferralReviewConflict,
  ReferralReviewDenied,
  ReferralReviewInvalid,
  parseReferralReviewTransition,
  validateReferralReviewHistory,
  type AdminReferralReviewOperations,
} from "./admin-referral-review.js";
import {
  AdmissionVerificationConflict,
  AdmissionVerificationDenied,
  AdmissionVerificationInvalid,
  parseManualVerificationConfirmation,
  validateManualVerificationHistory,
  type AdminAdmissionVerificationOperations,
} from "./admin-admissions-verification.js";
import {
  RewardConflict,
  RewardDenied,
  RewardInvalid,
  parseOfflinePaymentInput,
  parseRewardDecision,
  validateRewardHistory,
  type AdminRewardOperations,
} from "./admin-reward-decisions.js";
import {
  PrivacyRequestConflict,
  PrivacyRequestClosureUnavailable,
  PrivacyRequestDenied,
  PrivacyRequestInvalid,
  parsePrivacyErasure,
  parsePrivacyRequestCreate,
  parsePrivacyRequestListQuery,
  parsePrivacyRequestUpdate,
  parsePrivacyIdentityVerification,
  validatePrivacyRequestCreateResult,
  validatePrivacyDataActionResult,
  validatePrivacyRequestHistory,
  validatePrivacyRequestPage,
  type AdminPrivacyRequestOperations,
} from "./admin-privacy-requests.js";
import {
  AdminPlatformConflictError,
  AdminPlatformDeniedError,
  AdminPlatformNotFoundError,
  parseAdminAppStatusFilter,
  parseAdminApplicationStatusUpdate,
  parseAdminInternalNoteBody,
  parseAdminSessionRevokeBody,
  parseAdminUserStatusFilter,
  parseAdminUserStatusUpdate,
  parseAdminUuid,
  parsePagination,
  type AdminPlatformOperations,
} from "./admin-platform.js";

interface AdminReadRouterOptions {
  resolveAdminSession?: AdminSessionResolver;
  verifyAccessToken: (token: string) => Promise<string | null>;
  services?: AdminReadServices;
  cursors?: AdminReadCursorService;
  updateSetting?: AdminSettingsUpdate;
  duplicates?: AdminDuplicateOperations;
  referralReview?: AdminReferralReviewOperations;
  admissionVerification?: AdminAdmissionVerificationOperations;
  rewards?: AdminRewardOperations;
  privacyRequests?: AdminPrivacyRequestOperations;
  platform?: AdminPlatformOperations;
  rateLimit: RequestHandler;
  log?: (entry: Record<string, string | number>) => void;
}

export function createAdminReadRouter(options: AdminReadRouterOptions) {
  const router = Router();
  router.use(options.rateLimit);

  function privacyCaseNumber(value: string): boolean {
    return (
      /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n
    );
  }

  function privacyError(
    error: unknown,
    res: Parameters<RequestHandler>[1],
    event: string,
  ) {
    if (error instanceof PrivacyRequestDenied)
      return res
        .status(403)
        .json({ error: "Privacy request access is unavailable." });
    if (error instanceof PrivacyRequestConflict)
      return res
        .status(409)
        .json({ error: "Privacy request changed; reload it." });
    if (error instanceof PrivacyRequestClosureUnavailable)
      return res.status(409).json({
        error:
          "Account closure cannot be fulfilled until access deactivation is implemented.",
        code: "account_closure_unavailable",
      });
    if (error instanceof PrivacyRequestInvalid)
      return res.status(400).json({ error: "Invalid privacy request." });
    options.log?.({
      event,
      requestId:
        typeof res.getHeader("x-request-id") === "string"
          ? (res.getHeader("x-request-id") as string)
          : "unknown",
      errorType: error instanceof Error ? error.name : "UnknownError",
    });
    return res
      .status(503)
      .json({ error: "Privacy request service unavailable." });
  }

  async function privacyContext(
    req: Parameters<RequestHandler>[0],
    res: Parameters<RequestHandler>[1],
    capability:
      | "privacy.requests.read"
      | "privacy.requests.manage"
      | "privacy.data.erase",
  ): Promise<AdminAuthorizationContext | null> {
    const credential = req
      .get("authorization")
      ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
    if (!credential) {
      res.status(401).json({ error: "Authentication required." });
      return null;
    }
    if (!options.resolveAdminSession) {
      res
        .status(503)
        .json({ error: "Administrator authorization is unavailable." });
      return null;
    }
    const context = await resolveAdminAuthorizationContext(
      credential,
      options.resolveAdminSession,
      options.verifyAccessToken,
      req.get("x-admin-user-token"),
    );
    if (!context || !hasAdminCapability(context, capability)) {
      res.status(403).json({ error: "Privacy request access is unavailable." });
      return null;
    }
    return context;
  }

  router.get("/privacy-requests", async (req, res) => {
    try {
      const context = await privacyContext(req, res, "privacy.requests.read");
      if (!context) return;
      const query = parsePrivacyRequestListQuery(req.query);
      if (!query)
        return res
          .status(400)
          .json({ error: "Invalid privacy request query." });
      if (!options.privacyRequests)
        return res
          .status(503)
          .json({ error: "Privacy request service unavailable." });
      const page = await options.privacyRequests.list(
        context,
        query.before,
        query.limit,
      );
      return res
        .status(200)
        .json(validatePrivacyRequestPage(page, query.limit));
    } catch (error) {
      return privacyError(error, res, "admin_privacy_request_list_error");
    }
  });

  router.post("/privacy-requests", async (req, res) => {
    try {
      const context = await privacyContext(req, res, "privacy.requests.manage");
      if (!context) return;
      const requestType = parsePrivacyRequestCreate(req.body);
      if (!requestType || Object.keys(req.query).length)
        return res.status(400).json({ error: "Invalid privacy request." });
      if (!options.privacyRequests)
        return res
          .status(503)
          .json({ error: "Privacy request service unavailable." });
      const created = await options.privacyRequests.create(
        context,
        requestType,
      );
      return res.status(201).json(validatePrivacyRequestCreateResult(created));
    } catch (error) {
      return privacyError(error, res, "admin_privacy_request_create_error");
    }
  });

  router.get("/privacy-requests/:caseNumber/history", async (req, res) => {
    try {
      const context = await privacyContext(req, res, "privacy.requests.read");
      if (!context) return;
      if (
        !privacyCaseNumber(req.params.caseNumber) ||
        Object.keys(req.query).length
      )
        return res.status(400).json({ error: "Invalid privacy request." });
      if (!options.privacyRequests)
        return res
          .status(503)
          .json({ error: "Privacy request service unavailable." });
      return res
        .status(200)
        .json(
          validatePrivacyRequestHistory(
            await options.privacyRequests.history(
              context,
              req.params.caseNumber,
            ),
          ),
        );
    } catch (error) {
      return privacyError(error, res, "admin_privacy_request_history_error");
    }
  });

  router.post(
    "/privacy-requests/:caseNumber/verify-identity",
    async (req, res) => {
      try {
        const context = await privacyContext(
          req,
          res,
          "privacy.requests.manage",
        );
        if (!context) return;
        const subject = parsePrivacyIdentityVerification(req.body);
        if (
          !privacyCaseNumber(req.params.caseNumber) ||
          Object.keys(req.query).length ||
          !subject
        )
          return res.status(400).json({ error: "Invalid privacy request." });
        if (!options.privacyRequests)
          return res
            .status(503)
            .json({ error: "Privacy request service unavailable." });
        await options.privacyRequests.verifyIdentity(
          context,
          req.params.caseNumber,
          subject.subjectType,
          subject.subjectId,
        );
        return res.status(204).end();
      } catch (error) {
        return privacyError(error, res, "admin_privacy_identity_verify_error");
      }
    },
  );

  router.post("/privacy-requests/:caseNumber/update", async (req, res) => {
    try {
      const context = await privacyContext(req, res, "privacy.requests.manage");
      if (!context) return;
      const input = parsePrivacyRequestUpdate(req.body);
      if (
        !privacyCaseNumber(req.params.caseNumber) ||
        !input ||
        Object.keys(req.query).length
      )
        return res
          .status(400)
          .json({ error: "Invalid privacy request update." });
      if (!options.privacyRequests)
        return res
          .status(503)
          .json({ error: "Privacy request service unavailable." });
      await options.privacyRequests.update(
        context,
        req.params.caseNumber,
        input,
      );
      return res.status(204).end();
    } catch (error) {
      return privacyError(error, res, "admin_privacy_request_update_error");
    }
  });

  router.post("/privacy-requests/:caseNumber/erase", async (req, res) => {
    try {
      const context = await privacyContext(req, res, "privacy.data.erase");
      if (!context) return;
      const target = parsePrivacyErasure(req.body);
      if (
        !privacyCaseNumber(req.params.caseNumber) ||
        !target ||
        Object.keys(req.query).length
      )
        return res
          .status(400)
          .json({ error: "Invalid privacy erasure request." });
      if (!options.privacyRequests)
        return res
          .status(503)
          .json({ error: "Privacy request service unavailable." });
      const result = await options.privacyRequests.erase(
        context,
        req.params.caseNumber,
      );
      return res.status(200).json(validatePrivacyDataActionResult(result));
    } catch (error) {
      return privacyError(error, res, "admin_privacy_erasure_error");
    }
  });

  router.route("/referrals/:id/reward-decision").all(async (req, res) => {
    const credential = req
      .get("authorization")
      ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
    if (!credential)
      return res.status(401).json({ error: "Authentication required." });
    if (!options.resolveAdminSession)
      return res
        .status(503)
        .json({ error: "Administrator authorization is unavailable." });
    try {
      const context = await resolveAdminAuthorizationContext(
        credential,
        options.resolveAdminSession,
        options.verifyAccessToken,
        req.get("x-admin-user-token"),
      );
      if (
        !context ||
        !hasAdminCapability(context, "rewards.qualification.decide")
      )
        return res
          .status(403)
          .json({ error: "Administrator access is unavailable." });
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          req.params.id,
        ) ||
        Object.keys(req.query).length ||
        (req.method !== "GET" && req.method !== "POST")
      )
        return res
          .status(400)
          .json({ error: "Invalid reward decision request." });
      if (!options.rewards)
        return res.status(503).json({ error: "Reward decisions unavailable." });
      if (req.method === "GET")
        return res
          .status(200)
          .json(
            validateRewardHistory(
              await options.rewards.history(context, req.params.id),
            ),
          );
      const input = parseRewardDecision(req.body);
      if (!input)
        return res.status(400).json({ error: "Invalid reward decision." });
      await options.rewards.decide(context, req.params.id, input);
      return res.status(204).end();
    } catch (error) {
      if (error instanceof RewardDenied)
        return res.status(403).json({ error: "Reward decisions unavailable." });
      if (error instanceof RewardConflict)
        return res.status(409).json({
          error: "Reward decision changed or prerequisite is unavailable.",
        });
      if (error instanceof RewardInvalid)
        return res.status(400).json({ error: "Invalid reward decision." });
      options.log?.({
        event: "admin_reward_decision_error",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(503).json({ error: "Reward decisions unavailable." });
    }
  });

  router.route("/referrals/:id/reward-payment").post(async (req, res) => {
    const credential = req
      .get("authorization")
      ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
    if (!credential)
      return res.status(401).json({ error: "Authentication required." });
    if (!options.resolveAdminSession)
      return res
        .status(503)
        .json({ error: "Administrator authorization is unavailable." });
    try {
      const context = await resolveAdminAuthorizationContext(
        credential,
        options.resolveAdminSession,
        options.verifyAccessToken,
        req.get("x-admin-user-token"),
      );
      if (
        !context ||
        !hasAdminCapability(context, "payments.record.create")
      )
        return res
          .status(403)
          .json({ error: "Administrator access is unavailable." });
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          req.params.id,
        ) ||
        Object.keys(req.query).length ||
        req.method !== "POST"
      )
        return res
          .status(400)
          .json({ error: "Invalid reward payment request." });
      if (!options.rewards)
        return res.status(503).json({ error: "Reward payments unavailable." });
      const input = parseOfflinePaymentInput(req.body);
      if (!input)
        return res.status(400).json({ error: "Invalid reward payment." });
      await options.rewards.recordPayment(context, req.params.id, input);
      return res.status(204).end();
    } catch (error) {
      if (error instanceof RewardDenied)
        return res.status(403).json({ error: "Reward payments unavailable." });
      if (error instanceof RewardConflict)
        return res.status(409).json({
          error: "Reward payment is already recorded or prerequisite is unavailable.",
        });
      if (error instanceof RewardInvalid)
        return res.status(400).json({ error: "Invalid reward payment." });
      options.log?.({
        event: "admin_reward_payment_error",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(503).json({ error: "Reward payments unavailable." });
    }
  });

  router.get("/overview", async (req, res) => {
    const credential = req
      .get("authorization")
      ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
    if (!credential)
      return res.status(401).json({ error: "Authentication required." });
    if (!options.resolveAdminSession)
      return res
        .status(503)
        .json({ error: "Administrator authorization is unavailable." });
    try {
      const context = await resolveAdminAuthorizationContext(
        credential,
        options.resolveAdminSession,
        options.verifyAccessToken,
        req.get("x-admin-user-token"),
      );
      if (!context || !hasAdminCapability(context, "dashboard.overview.read"))
        return res
          .status(403)
          .json({ error: "Administrator access is unavailable." });
      if (Object.keys(req.query).length)
        return res.status(400).json({ error: "Invalid request." });
      if (!options.services?.overview)
        return res
          .status(503)
          .json({ error: "Administrator read service is unavailable." });
      return res
        .status(200)
        .json(validateAdminOverview(await options.services.overview(context)));
    } catch (error) {
      const requestId = res.getHeader("x-request-id");
      options.log?.({
        event: "admin_read_error",
        requestId: typeof requestId === "string" ? requestId : "unknown",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      return res
        .status(503)
        .json({ error: "Administrator read service is unavailable." });
    }
  });

  function registerPolicy(
    path: string,
    capability: AdminCapability,
    service:
      ((context: AdminAuthorizationContext) => Promise<unknown>) | undefined,
    validate: (value: unknown) => unknown,
  ) {
    router.get(path, async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (!context || !hasAdminCapability(context, capability))
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        if (Object.keys(req.query).length)
          return res.status(400).json({ error: "Invalid request." });
        if (!service)
          return res
            .status(503)
            .json({ error: "Administrator read service is unavailable." });
        return res.status(200).json(validate(await service(context)));
      } catch (error) {
        const requestId = res.getHeader("x-request-id");
        options.log?.({
          event: "admin_read_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Administrator read service is unavailable." });
      }
    });
  }

  registerPolicy(
    "/settings/student-reward",
    "settings.student_reward.read",
    options.services?.studentRewardPolicy,
    validateStudentRewardPolicy,
  );
  registerPolicy(
    "/settings/partner-commission",
    "settings.partner_commission.read",
    options.services?.partnerCommissionPolicy,
    validatePartnerCommissionPolicy,
  );

  function registerSettingWrite(
    path: string,
    kind: SettingKind,
    capability: AdminCapability,
  ) {
    router.put(path, async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (!context || !hasAdminCapability(context, capability))
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        const input = parseSettingUpdate(req.body, kind);
        if (!input || Object.keys(req.query).length)
          return res.status(400).json({ error: "Invalid setting." });
        if (!options.updateSetting)
          return res
            .status(503)
            .json({ error: "Administrator settings are unavailable." });
        return res
          .status(200)
          .json(
            validateProgrammeSetting(
              await options.updateSetting(context, kind, input),
              kind,
            ),
          );
      } catch (error) {
        if (error instanceof SettingsConflict)
          return res
            .status(409)
            .json({ error: "Setting changed; reload before saving." });
        if (error instanceof SettingsInvalid)
          return res.status(400).json({ error: "Invalid setting." });
        const requestId = res.getHeader("x-request-id");
        options.log?.({
          event: "admin_settings_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Administrator settings are unavailable." });
      }
    });
  }
  registerSettingWrite(
    "/settings/student-reward",
    "student_reward",
    "settings.student_reward.manage",
  );
  registerSettingWrite(
    "/settings/partner-commission",
    "partner_commission",
    "settings.partner_commission.manage",
  );

  router
    .route("/referrals/:id/admission-verification")
    .get(async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (
          !context ||
          !hasAdminCapability(context, "admissions.verification.record")
        )
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            req.params.id,
          ) ||
          Object.keys(req.query).length
        )
          return res
            .status(400)
            .json({ error: "Invalid admission verification request." });
        if (!options.admissionVerification)
          return res
            .status(503)
            .json({ error: "Admission verification unavailable." });
        return res
          .status(200)
          .json(
            validateManualVerificationHistory(
              await options.admissionVerification.history(
                context,
                req.params.id,
              ),
            ),
          );
      } catch (error) {
        if (error instanceof AdmissionVerificationDenied)
          return res
            .status(403)
            .json({ error: "Admission verification unavailable." });
        options.log?.({
          event: "admin_admission_verification_history_error",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Admission verification unavailable." });
      }
    })
    .post(async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (
          !context ||
          !hasAdminCapability(context, "admissions.verification.record")
        )
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        const type = parseManualVerificationConfirmation(req.body);
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            req.params.id,
          ) ||
          !type ||
          Object.keys(req.query).length
        )
          return res
            .status(400)
            .json({ error: "Invalid admission verification request." });
        if (!options.admissionVerification)
          return res
            .status(503)
            .json({ error: "Admission verification unavailable." });
        await options.admissionVerification.confirm(
          context,
          req.params.id,
          type,
        );
        return res.status(204).end();
      } catch (error) {
        if (error instanceof AdmissionVerificationDenied)
          return res
            .status(403)
            .json({ error: "Admission verification unavailable." });
        if (error instanceof AdmissionVerificationConflict)
          return res.status(409).json({
            error: "Confirmation already recorded; reload the record.",
          });
        if (error instanceof AdmissionVerificationInvalid)
          return res
            .status(400)
            .json({ error: "Invalid admission verification request." });
        options.log?.({
          event: "admin_admission_verification_confirm_error",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Admission verification unavailable." });
      }
    });

  router
    .route("/referrals/:id/review")
    .get(async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (!context || !hasAdminCapability(context, "referrals.review.record"))
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            req.params.id,
          ) ||
          Object.keys(req.query).length
        )
          return res.status(400).json({ error: "Invalid referral review." });
        if (!options.referralReview)
          return res
            .status(503)
            .json({ error: "Referral review unavailable." });
        return res
          .status(200)
          .json(
            validateReferralReviewHistory(
              await options.referralReview.history(context, req.params.id),
            ),
          );
      } catch (error) {
        if (error instanceof ReferralReviewDenied)
          return res
            .status(403)
            .json({ error: "Referral review unavailable." });
        options.log?.({
          event: "admin_referral_review_history_error",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(503).json({ error: "Referral review unavailable." });
      }
    })
    .post(async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (!context || !hasAdminCapability(context, "referrals.review.record"))
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        const input = parseReferralReviewTransition(req.body);
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            req.params.id,
          ) ||
          !input ||
          Object.keys(req.query).length
        )
          return res.status(400).json({ error: "Invalid referral review." });
        if (!options.referralReview)
          return res
            .status(503)
            .json({ error: "Referral review unavailable." });
        await options.referralReview.transition(context, req.params.id, input);
        return res.status(204).end();
      } catch (error) {
        if (error instanceof ReferralReviewDenied)
          return res
            .status(403)
            .json({ error: "Referral review unavailable." });
        if (error instanceof ReferralReviewConflict)
          return res
            .status(409)
            .json({ error: "Referral review changed; reload it." });
        if (error instanceof ReferralReviewInvalid)
          return res.status(400).json({ error: "Invalid referral review." });
        options.log?.({
          event: "admin_referral_review_transition_error",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(503).json({ error: "Referral review unavailable." });
      }
    });

  router
    .route("/duplicates/:id/review")
    .get(async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (
          !context ||
          !hasAdminCapability(context, "duplicates.review.record")
        )
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        const id = req.params.id;
        const before = req.query["before"];
        if (
          !isBigintId(id) ||
          Object.keys(req.query).some((key) => key !== "before") ||
          (before !== undefined && !isPositiveBigint(before))
        )
          return res.status(400).json({ error: "Invalid duplicate review." });
        if (!options.duplicates)
          return res
            .status(503)
            .json({ error: "Duplicate review unavailable." });
        return res
          .status(200)
          .json(
            validateDuplicateHistory(
              await options.duplicates.history(context, id, before ?? null),
            ),
          );
      } catch (error) {
        if (error instanceof DuplicateDenied)
          return res
            .status(403)
            .json({ error: "Duplicate review unavailable." });
        options.log?.({
          event: "admin_duplicate_history_error",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(503).json({ error: "Duplicate review unavailable." });
      }
    })
    .post(async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (
          !context ||
          !hasAdminCapability(context, "duplicates.review.record")
        )
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        const input = parseDuplicateDecision(req.body);
        if (
          !isBigintId(req.params.id) ||
          !input ||
          Object.keys(req.query).length
        )
          return res.status(400).json({ error: "Invalid duplicate review." });
        if (!options.duplicates)
          return res
            .status(503)
            .json({ error: "Duplicate review unavailable." });
        await options.duplicates.decide(context, req.params.id, input);
        return res.status(204).end();
      } catch (error) {
        if (error instanceof DuplicateDenied)
          return res
            .status(403)
            .json({ error: "Duplicate review unavailable." });
        if (error instanceof DuplicateConflict)
          return res
            .status(409)
            .json({ error: "Duplicate review changed; reload it." });
        if (error instanceof DuplicateInvalid)
          return res.status(400).json({ error: "Invalid duplicate review." });
        options.log?.({
          event: "admin_duplicate_decision_error",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res.status(503).json({ error: "Duplicate review unavailable." });
      }
    });

  function register<T, F extends string>(
    path: string,
    definition: AdminReadDefinition<T, F>,
    service?: AdminReadService<F>,
  ) {
    router.get(path, async (req, res) => {
      const credential = req
        .get("authorization")
        ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
      if (!credential)
        return res.status(401).json({ error: "Authentication required." });
      if (!options.resolveAdminSession)
        return res
          .status(503)
          .json({ error: "Administrator authorization is unavailable." });
      try {
        const context = await resolveAdminAuthorizationContext(
          credential,
          options.resolveAdminSession,
          options.verifyAccessToken,
          req.get("x-admin-user-token"),
        );
        if (!context || !hasAdminCapability(context, definition.capability))
          return res
            .status(403)
            .json({ error: "Administrator access is unavailable." });
        const query = parseAdminReadQuery(req.query, definition);
        if (!query) return res.status(400).json({ error: "Invalid request." });
        const cursors = options.cursors;
        if (!service || !cursors)
          return res
            .status(503)
            .json({ error: "Administrator read service is unavailable." });
        const cursor = req.query["cursor"];
        if (
          query.after &&
          (typeof cursor !== "string" ||
            !cursors.verify(
              cursor,
              definition.resource,
              query,
              context.actorId,
            ))
        )
          return res.status(400).json({ error: "Invalid request." });
        const result = await service(context, query);
        if (
          query.after &&
          (typeof cursor !== "string" ||
            !cursors.verify(
              cursor,
              definition.resource,
              query,
              context.actorId,
            ))
        )
          return res.status(400).json({ error: "Invalid request." });
        return res
          .status(200)
          .json(
            validateAdminReadPage(result, query, definition, (position) =>
              cursors.issue(
                definition.resource,
                query,
                position,
                context.actorId,
              ),
            ),
          );
      } catch (error) {
        const requestId = res.getHeader("x-request-id");
        options.log?.({
          event: "admin_read_error",
          requestId: typeof requestId === "string" ? requestId : "unknown",
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        return res
          .status(503)
          .json({ error: "Administrator read service is unavailable." });
      }
    });
  }

  async function platformContext(
    req: Parameters<RequestHandler>[0],
    res: Parameters<RequestHandler>[1],
    capability: AdminCapability,
  ): Promise<AdminAuthorizationContext | null> {
    const credential = req
      .get("authorization")
      ?.match(/^Bearer ([^\s,]{1,8192})$/i)?.[1];
    if (!credential) {
      res.status(401).json({ error: "Authentication required." });
      return null;
    }
    if (!options.resolveAdminSession) {
      res
        .status(503)
        .json({ error: "Administrator authorization is unavailable." });
      return null;
    }
    const context = await resolveAdminAuthorizationContext(
      credential,
      options.resolveAdminSession,
      options.verifyAccessToken,
      req.get("x-admin-user-token"),
    );
    if (!context) {
      res.status(401).json({ error: "Authentication required." });
      return null;
    }
    if (!hasAdminCapability(context, capability)) {
      res.status(403).json({ error: "Insufficient administrator permissions." });
      return null;
    }
    return context;
  }

  function platformError(
    error: unknown,
    res: Parameters<RequestHandler>[1],
    event: string,
  ) {
    if (error instanceof AdminPlatformDeniedError)
      return res.status(403).json({ error: error.message });
    if (error instanceof AdminPlatformNotFoundError)
      return res.status(404).json({ error: error.message });
    if (error instanceof AdminPlatformConflictError)
      return res.status(409).json({ error: error.message });
    const requestId = res.getHeader("x-request-id");
    options.log?.({
      event,
      requestId: typeof requestId === "string" ? requestId : "unknown",
      errorType: error instanceof Error ? error.name : "UnknownError",
    });
    return res
      .status(503)
      .json({ error: "Administrator platform service is unavailable." });
  }

  router.get("/users", async (req, res) => {
    try {
      const context = await platformContext(req, res, "users.list.read");
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const pagination = parsePagination(req.query as Record<string, unknown>);
      const status = parseAdminUserStatusFilter(req.query["status"]);
      if (!pagination || status === undefined)
        return res.status(400).json({ error: "Invalid user query." });
      const search =
        typeof req.query["search"] === "string" && req.query["search"].trim()
          ? req.query["search"].trim().slice(0, 120)
          : null;
      const result = await options.platform.listUsers(context, {
        search,
        status,
        ...pagination,
      });
      return res.status(200).json(result);
    } catch (error) {
      return platformError(error, res, "admin_users_list_error");
    }
  });

  router.get("/users/:userId", async (req, res) => {
    try {
      const context = await platformContext(req, res, "users.list.read");
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const userId = parseAdminUuid(req.params["userId"]);
      if (!userId)
        return res.status(400).json({ error: "Invalid user identifier." });
      const user = await options.platform.getUserDetail(context, userId);
      if (!user) return res.status(404).json({ error: "User not found." });
      return res.status(200).json({ user });
    } catch (error) {
      return platformError(error, res, "admin_user_detail_error");
    }
  });

  router.patch("/users/:userId/status", async (req, res) => {
    try {
      const context = await platformContext(req, res, "users.status.manage");
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const userId = parseAdminUuid(req.params["userId"]);
      const input = parseAdminUserStatusUpdate(req.body);
      if (!userId || !input)
        return res.status(400).json({ error: "Invalid user status update." });
      const updated = await options.platform.setUserStatus(
        context,
        userId,
        input,
      );
      return res.status(200).json(updated);
    } catch (error) {
      return platformError(error, res, "admin_user_status_update_error");
    }
  });

  router.get("/applications", async (req, res) => {
    try {
      const context = await platformContext(req, res, "applications.list.read");
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const pagination = parsePagination(req.query as Record<string, unknown>);
      const status = parseAdminAppStatusFilter(req.query["status"]);
      if (!pagination || status === undefined)
        return res.status(400).json({ error: "Invalid applications query." });
      const search =
        typeof req.query["search"] === "string" && req.query["search"].trim()
          ? req.query["search"].trim().slice(0, 120)
          : null;
      const result = await options.platform.listApplications(context, {
        status,
        search,
        ...pagination,
      });
      return res.status(200).json(result);
    } catch (error) {
      return platformError(error, res, "admin_applications_list_error");
    }
  });

  router.get("/applications/:applicationId", async (req, res) => {
    try {
      const context = await platformContext(req, res, "applications.list.read");
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const applicationId = parseAdminUuid(req.params["applicationId"]);
      if (!applicationId)
        return res
          .status(400)
          .json({ error: "Invalid application identifier." });
      const application = await options.platform.getApplicationDetail(
        context,
        applicationId,
      );
      if (!application)
        return res.status(404).json({ error: "Application not found." });
      return res.status(200).json({ application });
    } catch (error) {
      return platformError(error, res, "admin_application_detail_error");
    }
  });

  router.patch("/applications/:applicationId/status", async (req, res) => {
    try {
      const context = await platformContext(
        req,
        res,
        "applications.status.update",
      );
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const applicationId = parseAdminUuid(req.params["applicationId"]);
      const input = parseAdminApplicationStatusUpdate(req.body);
      if (!applicationId || !input)
        return res
          .status(400)
          .json({ error: "Invalid application status update." });
      const updated = await options.platform.updateApplicationStatus(
        context,
        applicationId,
        input,
      );
      return res.status(200).json(updated);
    } catch (error) {
      return platformError(error, res, "admin_application_status_update_error");
    }
  });

  router.post("/applications/:applicationId/internal-notes", async (req, res) => {
    try {
      const context = await platformContext(
        req,
        res,
        "applications.status.update",
      );
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const applicationId = parseAdminUuid(req.params["applicationId"]);
      const body = parseAdminInternalNoteBody(req.body);
      if (!applicationId || !body)
        return res
          .status(400)
          .json({ error: "Invalid internal advisor note." });
      const created = await options.platform.addApplicationInternalNote(
        context,
        applicationId,
        body.note,
      );
      return res.status(201).json({ note: created });
    } catch (error) {
      return platformError(error, res, "admin_application_internal_note_error");
    }
  });

  router.get("/sessions", async (req, res) => {
    try {
      const context = await platformContext(req, res, "sessions.list.read");
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const pagination = parsePagination(req.query as Record<string, unknown>);
      const rawUserId = req.query["userId"];
      const userId =
        rawUserId === undefined || rawUserId === ""
          ? null
          : parseAdminUuid(rawUserId);
      if (!pagination || (rawUserId && !userId))
        return res.status(400).json({ error: "Invalid sessions query." });
      const result = await options.platform.listSessions(context, {
        userId,
        ...pagination,
      });
      return res.status(200).json(result);
    } catch (error) {
      return platformError(error, res, "admin_sessions_list_error");
    }
  });

  router.post("/sessions/:sessionId/revoke", async (req, res) => {
    try {
      const context = await platformContext(req, res, "sessions.revoke");
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const sessionId = parseAdminUuid(req.params["sessionId"]);
      const body = parseAdminSessionRevokeBody(req.body);
      if (!sessionId || !body)
        return res.status(400).json({ error: "Invalid session revocation." });
      const result = await options.platform.revokeSession(
        context,
        sessionId,
        body.reason,
      );
      return res.status(200).json(result);
    } catch (error) {
      return platformError(error, res, "admin_session_revoke_error");
    }
  });

  router.get("/activity", async (req, res) => {
    try {
      const context = await platformContext(req, res, "audit.history.read");
      if (!context) return;
      if (!options.platform)
        return res
          .status(503)
          .json({ error: "Administrator platform service is unavailable." });
      const pagination = parsePagination(req.query as Record<string, unknown>);
      const rawActor = req.query["actorUserId"];
      const actorUserId =
        rawActor === undefined || rawActor === ""
          ? null
          : parseAdminUuid(rawActor);
      const rawFrom =
        typeof req.query["from"] === "string" && req.query["from"].trim()
          ? req.query["from"].trim()
          : null;
      const rawTo =
        typeof req.query["to"] === "string" && req.query["to"].trim()
          ? req.query["to"].trim()
          : null;
      if (
        !pagination ||
        (rawActor && !actorUserId) ||
        (rawFrom && !Number.isFinite(Date.parse(rawFrom))) ||
        (rawTo && !Number.isFinite(Date.parse(rawTo)))
      ) {
        return res.status(400).json({ error: "Invalid activity query." });
      }
      const eventType =
        typeof req.query["eventType"] === "string" &&
        req.query["eventType"].trim()
          ? req.query["eventType"].trim().slice(0, 120)
          : null;
      const entityType =
        typeof req.query["entityType"] === "string" &&
        req.query["entityType"].trim()
          ? req.query["entityType"].trim().slice(0, 64)
          : null;
      const result = await options.platform.listActivity(context, {
        eventType,
        actorUserId,
        entityType,
        from: rawFrom,
        to: rawTo,
        ...pagination,
      });
      return res.status(200).json(result);
    } catch (error) {
      return platformError(error, res, "admin_activity_list_error");
    }
  });

  register("/referrals", referralRead, options.services?.referrals);
  register("/duplicates", duplicateRead, options.services?.duplicates);
  register("/rewards", rewardRead, options.services?.rewards);
  register("/audit", auditRead, options.services?.audit);
  return router;
}
