import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Award,
  Check,
  Copy,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PortalFormSkeleton } from "@/components/portal/PortalSkeletons";
import { useTranslations } from "@/data/translations";
import {
  acceptReferralRegistrationConsent,
  getParticipantDashboard,
  getParticipantRegistrationPolicy,
} from "@/lib/referral-auth.functions";
import type {
  ParticipantDashboard,
  ParticipantRegistrationPolicyState,
} from "@/lib/referral-auth.server";

export const Route = createFileRoute("/portal/referrals")({
  loader: () => getParticipantDashboard(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 120,
  pendingMinMs: 250,
  pendingComponent: PortalFormSkeleton,
  component: PortalReferralsPage,
});

function PortalReferralsPage() {
  const { locale } = useTranslations();
  const router = useRouter();
  const initialDashboard = Route.useLoaderData();

  const [dashboard, setDashboard] = useState(initialDashboard);
  const [policyState, setPolicyState] = useState<ParticipantRegistrationPolicyState | "loading">(
    "loading",
  );
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDashboard(initialDashboard);
  }, [initialDashboard]);

  const needsEnrollment = dashboard === "registration-required";

  useEffect(() => {
    if (!needsEnrollment) return;
    let active = true;
    setPolicyState("loading");
    void getParticipantRegistrationPolicy({ data: locale }).then((res) => {
      if (active) setPolicyState(res);
    });
    return () => {
      active = false;
    };
  }, [needsEnrollment, locale]);

  async function handleOptIn(e: React.FormEvent) {
    e.preventDefault();
    if (
      enrolling ||
      typeof policyState !== "object" ||
      policyState.status !== "available" ||
      !consentAccepted
    ) {
      return;
    }
    setEnrolling(true);
    setEnrollError(null);
    try {
      const result = await acceptReferralRegistrationConsent({
        data: {
          locale,
          policyVersion: policyState.policy.policyVersion,
          consentAccepted: true,
        },
      });
      if (result === "signed-in") {
        const refreshed = await getParticipantDashboard();
        setDashboard(refreshed);
        await router.invalidate();
      } else if (result === "policy-changed") {
        const latest = await getParticipantRegistrationPolicy({ data: locale });
        setPolicyState(latest);
        setConsentAccepted(false);
        setEnrollError("The referral programme notice was updated. Please review and try again.");
      } else {
        setEnrollError("We could not complete referral programme enrolment right now.");
      }
    } catch {
      setEnrollError("We could not complete referral programme enrolment right now.");
    } finally {
      setEnrolling(false);
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }

  if (dashboard === "unavailable" || dashboard === "signed-out") {
    return (
      <div className="rounded-2xl border border-border bg-white p-6">
        <h1 className="text-xl font-bold text-navy">Referral Programme unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Please refresh the page or try again in a moment.
        </p>
      </div>
    );
  }

  if (needsEnrollment) {
    return (
      <div data-portal-referral-optin className="grid max-w-2xl gap-6">
        <div>
          <p className="text-xs font-semibold tracking-wider text-sky uppercase">
            Optional Programme
          </p>
          <h1 className="mt-1 text-2xl font-bold text-navy">Join the Student Referral Programme</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your FranklyEdu Global account is not yet enrolled in the Student Referral Programme.
            Opt in below to receive your personal referral code, submit student referrals, and track
            eligible rewards.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleOptIn(e)}
          className="grid gap-4 rounded-2xl border border-border bg-white p-6"
        >
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky/10 text-sky">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-navy">Programme privacy &amp; consent</h2>
              {policyState === "loading" ? (
                <p className="mt-1 text-xs text-muted-foreground">Loading programme notice...</p>
              ) : typeof policyState === "object" && policyState.status === "available" ? (
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {policyState.policy.noticeText}
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-rose-700">
                  Referral programme enrolment is currently unavailable.
                </p>
              )}
            </div>
          </div>

          {typeof policyState === "object" && policyState.status === "available" && (
            <>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-slate-50 p-3.5 text-xs leading-relaxed text-navy">
                <input
                  type="checkbox"
                  name="referralOptInConsent"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border text-sky focus:ring-sky"
                  required
                />
                <span>{policyState.policy.consentText}</span>
              </label>

              {enrollError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
                >
                  <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{enrollError}</span>
                </div>
              )}

              <div>
                <button
                  type="submit"
                  disabled={enrolling || !consentAccepted}
                  data-portal-referral-optin-btn
                  className="btn btn-primary min-h-11 gap-2 px-5 text-sm font-semibold disabled:opacity-60"
                >
                  <span>{enrolling ? "Enrolling..." : "Join Referral Programme"}</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    );
  }

  const enrolled = dashboard as ParticipantDashboard;
  const referralCode = enrolled.referralCode || null;
  const totalReferrals = enrolled.totalReferrals;
  const enrolledCount = enrolled.enrolledReferrals;
  const rewardCount = enrolled.rewards.length;

  return (
    <div data-portal-referrals-enrolled className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-sky uppercase">Student Portal</p>
          <h1 className="mt-1 text-2xl font-bold text-navy">Referral Programme</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your referral code, submit student referrals, and track reward eligibility.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/participant/refer"
            className="btn btn-primary min-h-10 gap-2 px-4 text-xs font-semibold sm:text-sm"
          >
            <Send aria-hidden="true" className="h-4 w-4" />
            <span>Submit Referral</span>
          </Link>
          <Link
            to="/participant/rewards"
            className="btn btn-outline-dark min-h-10 gap-2 px-4 text-xs font-semibold sm:text-sm"
          >
            <Award aria-hidden="true" className="h-4 w-4" />
            <span>View Rewards</span>
          </Link>
        </div>
      </div>

      {referralCode && (
        <section className="rounded-2xl border border-border bg-white p-6">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Your referral code
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <code
              data-portal-referral-code
              className="rounded-xl bg-slate-100 px-4 py-2 font-mono text-sm font-bold break-all text-navy"
            >
              {referralCode}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyCode(referralCode)}
              className="btn btn-outline-dark min-h-10 gap-1.5 px-3.5 text-xs font-semibold"
            >
              {copied ? (
                <>
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Copy code</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="text-xs font-medium text-muted-foreground">Total referrals</p>
          <p className="mt-2 text-2xl font-bold text-navy">{totalReferrals}</p>
        </div>
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="text-xs font-medium text-muted-foreground">Enrolled students</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{enrolledCount}</p>
        </div>
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="text-xs font-medium text-muted-foreground">Reward records</p>
          <p className="mt-2 text-2xl font-bold text-navy">{rewardCount}</p>
        </div>
      </div>

      <section className="rounded-2xl border border-border bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users aria-hidden="true" className="h-4 w-4 text-sky" />
            <h2 className="text-base font-bold text-navy">Full referral workspace</h2>
          </div>
          <Link
            to="/participant/referrals"
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky hover:underline"
          >
            <span>Open full referral table</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          All existing referral records, submission history, and reward statuses remain intact and
          accessible across both the unified Student Portal and legacy participant routes.
        </p>
      </section>
    </div>
  );
}
