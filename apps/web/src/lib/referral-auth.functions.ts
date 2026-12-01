import { createServerFn } from "@tanstack/react-start";
import {
  classifyReferralAuthFailure,
  type ReferralAuthFailureSource,
} from "./referral-auth-errors";
import {
  validateReferralLoginCredentials,
  validateReferralRegistration,
  validateReferralRegistrationConsent,
} from "./referral-auth-validation";
import { validateRecoveryEmail } from "./referral-recovery-validation";
import {
  validateReferralSubmission,
  validateReferralSubmissionLocale,
} from "./referral-submission-validation";

function reportAuthFailure(
  stage: string,
  error: unknown,
  source: ReferralAuthFailureSource = "unknown",
) {
  console.error(
    JSON.stringify({
      event: "referral_auth_failure",
      stage,
      category: classifyReferralAuthFailure(error, source),
      errorType: error instanceof Error ? error.name : "UnknownError",
    }),
  );
}

export const getReferralAuthState = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { loadReferralAuthState } = await import("./referral-auth.server");
    const state = await loadReferralAuthState();
    return state === "registration-required" ? "unavailable" : state;
  } catch (error) {
    reportAuthFailure("load_auth_state", error);
    return "unavailable" as const;
  }
});

export const getParticipantFoundation = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const { loadParticipantFoundation } = await import("./referral-auth.server");
    return await loadParticipantFoundation();
  } catch (error) {
    reportAuthFailure("participant_foundation", error, "api");
    return "unavailable" as const;
  }
});

export const getParticipantRegistrationPolicy = createServerFn({ method: "POST" })
  .validator(validateReferralSubmissionLocale)
  .handler(async ({ data }) => {
    try {
      const { loadParticipantRegistrationPolicy } = await import("./referral-auth.server");
      return await loadParticipantRegistrationPolicy(data);
    } catch (error) {
      reportAuthFailure("registration_policy", error, "api");
      return "unavailable" as const;
    }
  });

export const getParticipantDashboard = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const { loadParticipantDashboard } = await import("./referral-auth.server");
    return await loadParticipantDashboard();
  } catch (error) {
    reportAuthFailure("participant_dashboard", error, "api");
    return "unavailable" as const;
  }
});

export const getParticipantReferralSubmissionPolicy = createServerFn({ method: "POST" })
  .validator(validateReferralSubmissionLocale)
  .handler(async ({ data }) => {
    try {
      const { loadParticipantReferralSubmissionPolicy } = await import("./referral-auth.server");
      return await loadParticipantReferralSubmissionPolicy(data);
    } catch (error) {
      reportAuthFailure("participant_referral_policy", error, "api");
      return "unavailable" as const;
    }
  });

export const submitParticipantReferral = createServerFn({ method: "POST" })
  .validator(validateReferralSubmission)
  .handler(async ({ data }) => {
    try {
      const { submitParticipantReferral: submit } = await import("./referral-auth.server");
      return await submit(data);
    } catch (error) {
      reportAuthFailure("participant_referral_submission", error, "api");
      return { status: "unavailable" } as const;
    }
  });

export const logInReferral = createServerFn({ method: "POST" })
  .validator(validateReferralLoginCredentials)
  .handler(async ({ data }) => {
    try {
      const { logInReferralUser } = await import("./referral-auth.server");
      return await logInReferralUser(data);
    } catch (error) {
      reportAuthFailure("login_handler", error);
      return "unavailable" as const;
    }
  });

export const logOutReferral = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const { logOutReferralUser } = await import("./referral-auth.server");
    return await logOutReferralUser();
  } catch (error) {
    reportAuthFailure("logout_handler", error);
    return "unavailable" as const;
  }
});

export const registerReferralAccount = createServerFn({ method: "POST" })
  .validator(validateReferralRegistration)
  .handler(async ({ data }) => {
    try {
      const { registerReferralUser } = await import("./referral-auth.server");
      return await registerReferralUser(data);
    } catch (error) {
      reportAuthFailure("registration_handler", error);
      return "unavailable" as const;
    }
  });

export const acceptReferralRegistrationConsent = createServerFn({ method: "POST" })
  .validator(validateReferralRegistrationConsent)
  .handler(async ({ data }) => {
    try {
      const { acceptReferralRegistrationConsent: accept } = await import("./referral-auth.server");
      return await accept(data);
    } catch (error) {
      reportAuthFailure("registration_consent_handler", error);
      return "unavailable" as const;
    }
  });

export const requestReferralAccountRecovery = createServerFn({ method: "POST" })
  .validator(validateRecoveryEmail)
  .handler(async ({ data }) => {
    const { requestRecovery } = await import("./referral-recovery.server");
    return requestRecovery(data.email);
  });
