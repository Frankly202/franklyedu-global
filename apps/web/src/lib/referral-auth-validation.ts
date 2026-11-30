import {
  validateReferralSubmissionLocale,
  type ReferralSubmissionLocale,
} from "./referral-submission-validation";

export interface ReferralLoginCredentials {
  email: string;
  password: string;
}

export interface ReferralRegistrationInput extends ReferralLoginCredentials {
  locale: ReferralSubmissionLocale;
  policyVersion: string;
  consentAccepted: true;
}

export function validateReferralPassword(password: unknown, confirmPassword: unknown): string {
  if (
    typeof password !== "string" ||
    password.length < 6 ||
    new TextEncoder().encode(password).length > 72 ||
    confirmPassword !== password
  ) {
    throw new Error("Invalid password request.");
  }
  return password;
}

export function validateReferralRegistration(value: unknown): ReferralRegistrationInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Invalid registration request.");
  }
  if (
    !("email" in value) ||
    !("password" in value) ||
    !("confirmPassword" in value) ||
    !("locale" in value) ||
    !("policyVersion" in value) ||
    !("consentAccepted" in value) ||
    Object.keys(value).some(
      (key) =>
        ![
          "email",
          "password",
          "confirmPassword",
          "locale",
          "policyVersion",
          "consentAccepted",
        ].includes(key),
    )
  ) {
    throw new Error("Invalid registration request.");
  }
  const credentials = validateReferralLoginCredentials({
    email: value.email,
    password: value.password,
  });
  // Supabase Auth's configured local minimum is six characters; provider policy stays authoritative.
  if (value.consentAccepted !== true) {
    throw new Error("Invalid registration request.");
  }
  validateReferralPassword(credentials.password, value.confirmPassword);
  const locale = validateReferralSubmissionLocale(value.locale);
  const policyVersion = typeof value.policyVersion === "string" ? value.policyVersion.trim() : "";
  if (!policyVersion || policyVersion.length > 80) {
    throw new Error("Invalid registration request.");
  }
  return { ...credentials, locale, policyVersion, consentAccepted: true };
}

export function validateReferralRegistrationConsent(
  value: unknown,
): Omit<ReferralRegistrationInput, "email" | "password"> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Invalid registration consent.");
  }
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).length !== 3 ||
    Object.keys(input).some(
      (key) => !["locale", "policyVersion", "consentAccepted"].includes(key),
    ) ||
    input["consentAccepted"] !== true
  ) {
    throw new Error("Invalid registration consent.");
  }
  const locale = validateReferralSubmissionLocale(input["locale"]);
  const policyVersion =
    typeof input["policyVersion"] === "string" ? input["policyVersion"].trim() : "";
  if (!policyVersion || policyVersion.length > 80) {
    throw new Error("Invalid registration consent.");
  }
  return { locale, policyVersion, consentAccepted: true };
}

export function validateReferralLoginCredentials(value: unknown): ReferralLoginCredentials {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Invalid login request.");
  }

  const credentials = value as Record<string, unknown>;
  const email = typeof credentials["email"] === "string" ? credentials["email"].trim() : "";
  if (
    Object.keys(credentials).some((key) => key !== "email" && key !== "password") ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof credentials["password"] !== "string" ||
    email.length > 254 ||
    credentials["password"].length === 0 ||
    credentials["password"].length > 256
  ) {
    throw new Error("Invalid login request.");
  }

  return { email, password: credentials["password"] };
}
