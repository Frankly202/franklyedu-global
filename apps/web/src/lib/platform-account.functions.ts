import { createServerFn } from "@tanstack/react-start";
import type { ApplicationAuthContext } from "./platform-account.server";
import { sanitizeAuthRedirectPath } from "./auth-redirect";
import {
  validateReferralRegistration,
  validateReferralRegistrationConsent,
} from "./referral-auth-validation";
import { validateReferralSubmissionLocale } from "./referral-submission-validation";

export const getApplicationAuthContext = createServerFn({ method: "GET" }).handler(
  async (): Promise<ApplicationAuthContext> => {
    try {
      const { loadApplicationAuthContext } = await import("./platform-account.server");
      return await loadApplicationAuthContext();
    } catch {
      return { status: "signed-out" };
    }
  },
);

export const getPlatformAccountPolicy = createServerFn({ method: "POST" })
  .validator(validateReferralSubmissionLocale)
  .handler(async ({ data }) => {
    try {
      const { loadPlatformAccountPolicy } = await import("./platform-account.server");
      return await loadPlatformAccountPolicy(data);
    } catch {
      return "unavailable" as const;
    }
  });

export const registerPlatformAccount = createServerFn({ method: "POST" })
  .validator((raw: unknown) => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new Error("Invalid registration payload.");
    }
    const record = raw as Record<string, unknown>;
    const validated = validateReferralRegistration({
      email: record["email"],
      password: record["password"],
      confirmPassword: record["confirmPassword"],
      locale: record["locale"],
      policyVersion: record["policyVersion"],
      consentAccepted: record["consentAccepted"],
    });
    const nextPath = sanitizeAuthRedirectPath(record["nextPath"]);
    return { ...validated, nextPath };
  })
  .handler(async ({ data }) => {
    try {
      const { registerPlatformAccountUser } = await import("./platform-account.server");
      return await registerPlatformAccountUser(data);
    } catch {
      return "unavailable" as const;
    }
  });

export const acceptPlatformAccountConsent = createServerFn({ method: "POST" })
  .validator(validateReferralRegistrationConsent)
  .handler(async ({ data }) => {
    try {
      const { completePlatformAccountConsent } = await import("./platform-account.server");
      return await completePlatformAccountConsent(data);
    } catch {
      return "unavailable" as const;
    }
  });
