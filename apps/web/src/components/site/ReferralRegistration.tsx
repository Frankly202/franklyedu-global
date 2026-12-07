import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, CircleHelp, Eye, EyeOff, Loader2, X } from "lucide-react";
import { useTranslations } from "@/data/translations";
import {
  acceptReferralRegistrationConsent,
  getParticipantRegistrationPolicy,
  registerReferralAccount,
} from "@/lib/referral-auth.functions";
import {
  acceptPlatformAccountConsent,
  getPlatformAccountPolicy,
  registerPlatformAccount,
} from "@/lib/platform-account.functions";
import type {
  ParticipantRegistrationPolicy,
  ParticipantRegistrationPolicyState,
} from "@/lib/referral-auth.server";
import { PageHero, Section } from "./Section";

type PolicyState = "loading" | "unavailable" | "closed" | ParticipantRegistrationPolicy;
type RegistrationMessage =
  | "invalid"
  | "policy-changed"
  | "rate-limited"
  | "unavailable"
  | "consent-required"
  | "password-too-short"
  | "password-too-long"
  | "password-mismatch"
  | "confirmation-required";

export function ReferralRegistration({
  initialAuthState,
  nextPath,
}: {
  initialAuthState: "signed-in" | "signed-out" | "unavailable";
  nextPath?: string | undefined;
}) {
  const { common, referral, locale } = useTranslations();
  const navigate = useNavigate();
  const [policyState, setPolicyState] = useState<PolicyState>("loading");
  const [policyRetryAttempt, setPolicyRetryAttempt] = useState(0);
  const [message, setMessage] = useState<RegistrationMessage | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(initialAuthState === "signed-in");
  useEffect(() => {
    setIsSignedIn(initialAuthState === "signed-in");
  }, [initialAuthState]);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const submissionLock = useRef(false);
  const privacyDialog = useRef<HTMLDialogElement>(null);
  const isPlatformSignup = Boolean(
    nextPath?.startsWith("/application") || nextPath?.startsWith("/portal"),
  );
  const getReferralPolicy = useServerFn(getParticipantRegistrationPolicy);
  const getPlatformPolicy = useServerFn(getPlatformAccountPolicy);
  const registerReferral = useServerFn(registerReferralAccount);
  const registerPlatform = useServerFn(registerPlatformAccount);
  const acceptReferralConsent = useServerFn(acceptReferralRegistrationConsent);
  const acceptPlatformConsent = useServerFn(acceptPlatformAccountConsent);

  useEffect(() => {
    let active = true;
    setPolicyState("loading");
    setConsentAccepted(false);
    const loadPolicy = isPlatformSignup ? getPlatformPolicy : getReferralPolicy;
    void loadPolicy({ data: locale })
      .then((result: ParticipantRegistrationPolicyState | "unavailable") => {
        if (!active) return;
        if (result === "unavailable") {
          setPolicyState("unavailable");
        } else if (result.status === "closed") {
          setPolicyState("closed");
        } else {
          setPolicyState(result.policy);
        }
      })
      .catch(() => {
        if (active) setPolicyState("unavailable");
      });
    return () => {
      active = false;
    };
  }, [getPlatformPolicy, getReferralPolicy, isPlatformSignup, locale, policyRetryAttempt]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typeof policyState !== "object" || submissionLock.current) return;

    const formData = new FormData(event.currentTarget);
    if (!isSignedIn) {
      if (password.length < 6) {
        setMessage("password-too-short");
        return;
      }
      if (new TextEncoder().encode(password).length > 72) {
        setMessage("password-too-long");
        return;
      }
      if (password !== confirmPassword) {
        setMessage("password-mismatch");
        return;
      }
    }
    if (!consentAccepted || formData.get("consentAccepted") !== "on") {
      setMessage("consent-required");
      return;
    }

    setMessage(null);
    submissionLock.current = true;
    setIsSubmitting(true);
    try {
      const result = isSignedIn
        ? await (isPlatformSignup ? acceptPlatformConsent : acceptReferralConsent)({
            data: {
              locale,
              policyVersion: policyState.policyVersion,
              consentAccepted: true,
            },
          })
        : isPlatformSignup
          ? await registerPlatform({
              data: {
                email: String(formData.get("email") ?? ""),
                password: String(formData.get("password") ?? ""),
                confirmPassword: String(formData.get("confirmPassword") ?? ""),
                locale,
                policyVersion: policyState.policyVersion,
                consentAccepted: true,
                nextPath,
              },
            })
          : await registerReferral({
              data: {
                email: String(formData.get("email") ?? ""),
                password: String(formData.get("password") ?? ""),
                confirmPassword: String(formData.get("confirmPassword") ?? ""),
                locale,
                policyVersion: policyState.policyVersion,
                consentAccepted: true,
              },
            });

      if (result === "signed-in") {
        if (nextPath) {
          window.location.assign(nextPath);
        } else {
          await navigate({ to: "/participant", replace: true });
        }
      } else if (result === "confirmation-required") {
        setMessage("confirmation-required");
      } else if (result === "policy-changed") {
        setMessage("policy-changed");
        setConsentAccepted(false);
        setPolicyState("loading");
        const loadPolicy = isPlatformSignup ? getPlatformPolicy : getReferralPolicy;
        const refreshed = await loadPolicy({ data: locale });
        if (refreshed === "unavailable") setPolicyState("unavailable");
        else if (refreshed.status === "closed") setPolicyState("closed");
        else setPolicyState(refreshed.policy);
      } else if (result === "consent-required") {
        setIsSignedIn(true);
        setMessage("unavailable");
      } else if (result === "rate-limited") {
        setMessage("rate-limited");
      } else if (result === "invalid") {
        setIsSignedIn(false);
        setMessage("invalid");
      } else {
        setMessage("unavailable");
      }
    } catch {
      setIsSignedIn((current) => current || initialAuthState === "signed-in");
      setMessage("unavailable");
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  }

  const registrationMessage =
    message === "invalid"
      ? referral.registration.validationError
      : message === "consent-required"
        ? referral.registration.consentRequired
        : message === "password-too-short"
          ? referral.registration.passwordTooShort
          : message === "password-too-long"
            ? referral.registration.passwordTooLong
            : message === "password-mismatch"
              ? referral.registration.passwordMismatch
              : message === "policy-changed"
                ? referral.registration.policyChanged
                : message === "rate-limited"
                  ? referral.registration.rateLimited
                  : message === "unavailable"
                    ? referral.registration.unavailable
                    : null;

  return (
    <>
      <PageHero
        breadcrumbs={[{ label: common.nav.signup }]}
        eyebrow={referral.landing.eyebrow}
        title={referral.authUnavailable.signupTitle}
        subtitle={referral.registration.description}
      />
      <Section className="py-8 sm:py-12 lg:py-16">
        <div
          data-referral-panel
          className="mx-auto w-full max-w-3xl rounded-3xl border border-border bg-white p-5 shadow-panel sm:p-8 lg:p-10"
        >
          {policyState === "loading" ? (
            <p role="status" className="text-sm leading-relaxed text-muted-foreground">
              {referral.registration.loadingPolicy}
            </p>
          ) : policyState === "unavailable" || policyState === "closed" ? (
            <div
              data-referral-registration-closed={policyState === "closed" ? "" : undefined}
              data-referral-registration-unavailable={
                policyState === "unavailable" ? "" : undefined
              }
              role="status"
              className="flex flex-col gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-relaxed text-amber-950 sm:p-6"
            >
              <div className="flex items-start gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-amber-800 shadow-xs">
                  <CircleHelp aria-hidden="true" className="h-5 w-5" />
                </span>
                <span>{referral.registration.policyUnavailable}</span>
              </div>
              {policyState === "unavailable" && (
                <div>
                  <button
                    type="button"
                    className="btn btn-outline-dark min-h-11 bg-white"
                    onClick={() => setPolicyRetryAttempt((attempt) => attempt + 1)}
                  >
                    {referral.participant.retry}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form
              className="grid gap-5"
              onSubmit={handleSubmit}
              onChange={() => setMessage(null)}
              aria-busy={isSubmitting}
              data-referral-registration
            >
              {!isSignedIn && (
                <>
                  <label
                    htmlFor="referral-registration-email"
                    className="grid gap-2 text-sm font-medium"
                  >
                    {referral.registration.email}
                    <input
                      id="referral-registration-email"
                      autoComplete="email"
                      className="min-h-11 w-full min-w-0 rounded-lg border border-border px-3 text-base"
                      maxLength={254}
                      name="email"
                      required
                      type="email"
                    />
                  </label>
                  <div className="grid gap-2 text-sm font-medium">
                    <label htmlFor="referral-registration-password">
                      {referral.registration.password}
                    </label>
                    <span className="relative block">
                      <input
                        id="referral-registration-password"
                        aria-describedby="referral-password-requirements"
                        autoComplete="new-password"
                        className="min-h-11 w-full min-w-0 rounded-lg border border-border px-3 pr-12 text-base"
                        maxLength={256}
                        minLength={6}
                        name="password"
                        onChange={(event) => setPassword(event.currentTarget.value)}
                        required
                        type={passwordVisible ? "text" : "password"}
                        value={password}
                      />
                      <button
                        type="button"
                        aria-label={
                          passwordVisible
                            ? referral.authForm.hidePassword
                            : referral.authForm.showPassword
                        }
                        aria-pressed={passwordVisible}
                        aria-controls="referral-registration-password"
                        className="absolute inset-y-0 right-0 inline-flex min-h-11 w-11 items-center justify-center rounded-r-lg text-muted-foreground hover:text-navy"
                        onClick={() => setPasswordVisible((visible) => !visible)}
                      >
                        {passwordVisible ? (
                          <EyeOff aria-hidden="true" className="h-5 w-5" />
                        ) : (
                          <Eye aria-hidden="true" className="h-5 w-5" />
                        )}
                      </button>
                    </span>
                    <p
                      id="referral-password-requirements"
                      aria-live="polite"
                      className={`text-xs leading-relaxed ${
                        password.length >= 6 && new TextEncoder().encode(password).length <= 72
                          ? "text-emerald-700"
                          : "text-muted-foreground"
                      }`}
                    >
                      {!password
                        ? referral.registration.passwordRequirements
                        : new TextEncoder().encode(password).length > 72
                          ? referral.registration.passwordTooLong
                          : password.length < 6
                            ? referral.registration.passwordTooShort
                            : referral.registration.passwordMeetsRequirements}
                    </p>
                  </div>
                  <div className="grid gap-2 text-sm font-medium">
                    <label htmlFor="referral-registration-confirm-password">
                      {referral.registration.confirmPassword}
                    </label>
                    <span className="relative block">
                      <input
                        id="referral-registration-confirm-password"
                        aria-describedby="referral-password-confirmation"
                        autoComplete="new-password"
                        className="min-h-11 w-full min-w-0 rounded-lg border border-border px-3 pr-12 text-base"
                        maxLength={256}
                        minLength={6}
                        name="confirmPassword"
                        onChange={(event) => setConfirmPassword(event.currentTarget.value)}
                        required
                        type={confirmPasswordVisible ? "text" : "password"}
                        value={confirmPassword}
                      />
                      <button
                        type="button"
                        aria-label={
                          confirmPasswordVisible
                            ? referral.authForm.hidePassword
                            : referral.authForm.showPassword
                        }
                        aria-pressed={confirmPasswordVisible}
                        aria-controls="referral-registration-confirm-password"
                        className="absolute inset-y-0 right-0 inline-flex min-h-11 w-11 items-center justify-center rounded-r-lg text-muted-foreground hover:text-navy"
                        onClick={() => setConfirmPasswordVisible((visible) => !visible)}
                      >
                        {confirmPasswordVisible ? (
                          <EyeOff aria-hidden="true" className="h-5 w-5" />
                        ) : (
                          <Eye aria-hidden="true" className="h-5 w-5" />
                        )}
                      </button>
                    </span>
                    {confirmPassword && (
                      <p
                        id="referral-password-confirmation"
                        aria-live="polite"
                        className={`text-xs leading-relaxed ${
                          confirmPassword === password ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {confirmPassword === password
                          ? referral.registration.passwordsMatch
                          : referral.registration.passwordMismatch}
                      </p>
                    )}
                  </div>
                </>
              )}
              <section
                aria-labelledby="registration-consent-heading"
                className="rounded-xl border border-border p-4"
              >
                <h2 id="registration-consent-heading" className="font-semibold text-navy">
                  {referral.registration.consentHeading}
                </h2>
                <div className="mt-3 flex items-start gap-3 text-sm leading-relaxed">
                  <input
                    id="referral-registration-consent"
                    checked={consentAccepted}
                    className="mt-1 h-4 w-4 shrink-0 accent-navy"
                    name="consentAccepted"
                    onChange={(event) => setConsentAccepted(event.currentTarget.checked)}
                    required
                    type="checkbox"
                  />
                  <p className="min-w-0">
                    <label htmlFor="referral-registration-consent">
                      {referral.registration.consentLabel}
                    </label>{" "}
                    <button
                      type="button"
                      data-open-privacy-notice
                      className="font-semibold text-sky underline underline-offset-4"
                      onClick={() => privacyDialog.current?.showModal()}
                    >
                      {referral.registration.readMore}
                    </button>
                  </p>
                </div>
              </section>
              {registrationMessage && (
                <p
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-800"
                  role="alert"
                >
                  {registrationMessage}
                </p>
              )}
              <button
                type="submit"
                className="btn btn-primary min-h-12 w-full justify-center gap-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:hover:bg-slate-200"
                disabled={isSubmitting || !consentAccepted}
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      data-registration-spinner
                      className="h-4 w-4 animate-spin"
                    />
                    {referral.registration.submitting}
                  </>
                ) : (
                  <>
                    {isSignedIn ? referral.registration.continue : referral.registration.submit}
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          )}
          {message === "confirmation-required" && (
            <p role="status" className="mt-4 rounded-xl border border-sky/30 bg-sky/5 p-4 text-sm">
              {referral.registration.confirmationRequired}
            </p>
          )}
          <div className="mt-6 grid gap-3 border-t border-border pt-6 sm:flex sm:flex-wrap">
            <Link
              to="/login"
              className="btn btn-primary min-h-12 w-full justify-center gap-2 sm:w-auto"
            >
              {referral.landing.login}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <Link
              to="/referrals"
              className="btn btn-outline-dark min-h-12 w-full justify-center sm:w-auto"
            >
              {referral.authUnavailable.returnToProgramme}
            </Link>
          </div>
        </div>
        <dialog
          ref={privacyDialog}
          aria-labelledby="registration-privacy-dialog-title"
          aria-modal="true"
          data-privacy-notice-dialog
          className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-3xl bg-white p-0 text-navy backdrop:bg-navy/70"
          onClick={(event) => {
            if (event.target === event.currentTarget) privacyDialog.current?.close();
          }}
        >
          <div className="flex max-h-[85dvh] flex-col">
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border p-5 sm:p-7">
              <h2
                id="registration-privacy-dialog-title"
                className="text-xl font-bold text-navy-deep sm:text-2xl"
              >
                {referral.registration.noticeHeading}
              </h2>
              <button
                type="button"
                aria-label={referral.registration.closeNotice}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-slate-100 hover:text-navy"
                onClick={() => privacyDialog.current?.close()}
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </header>
            {typeof policyState === "object" && (
              <div className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-7">
                <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                  {policyState.noticeText}
                </p>
                <section
                  aria-labelledby="registration-privacy-consent-title"
                  className="mt-6 border-t border-border pt-5"
                >
                  <h3
                    id="registration-privacy-consent-title"
                    className="font-semibold text-navy-deep"
                  >
                    {referral.registration.consentHeading}
                  </h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                    {policyState.consentText}
                  </p>
                </section>
              </div>
            )}
          </div>
        </dialog>
      </Section>
    </>
  );
}
