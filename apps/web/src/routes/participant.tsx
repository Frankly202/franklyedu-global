import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CircleX,
  Check,
  Clock3,
  Copy,
  Globe2,
  GraduationCap,
  Handshake,
  Headphones,
  List,
  ShieldCheck,
  Sparkles,
  Trophy,
  UsersRound,
} from "lucide-react";
import { Section } from "@/components/site/Section";
import { useTranslations } from "@/data/translations";
import { siteUrl } from "@/data/site";
import { getParticipantDashboard, logOutReferral } from "@/lib/referral-auth.functions";
import { useServerFn } from "@tanstack/react-start";
import { getParticipantActivity } from "@/lib/participant-activity";
import type {
  ParticipantDashboard,
  ParticipantDashboardReferralStatus,
} from "@/lib/referral-auth.server";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/participant")({
  loader: async () => {
    const state = await getParticipantDashboard();
    if (state === "signed-out") throw redirect({ to: "/login" });
    if (state === "registration-required") throw redirect({ to: "/signup" });
    return state;
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  pendingMs: 200,
  pendingComponent: ParticipantLoading,
  head: () =>
    pageMeta("Participant dashboard", "Protected, read-only participant overview.", {
      noindex: true,
    }),
  component: ParticipantPage,
});

function ParticipantPage() {
  const state = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const logout = useServerFn(logOutReferral);
  const [logoutError, setLogoutError] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const onSignedOut = useCallback(() => {
    void navigate({ to: "/login", replace: true }).catch(() => {
      console.error(JSON.stringify({ event: "participant_dashboard_redirect_failed" }));
    });
  }, [navigate]);
  const onRegistrationRequired = useCallback(() => {
    void navigate({ to: "/signup", replace: true }).catch(() => {
      console.error(JSON.stringify({ event: "participant_registration_redirect_failed" }));
    });
  }, [navigate]);
  const onLogout = useCallback(async () => {
    setLogoutError(false);
    setIsLoggingOut(true);
    try {
      if ((await logout()) === "signed-out") {
        await navigate({ to: "/login", replace: true });
      } else {
        setLogoutError(true);
      }
    } catch {
      setLogoutError(true);
    } finally {
      setIsLoggingOut(false);
    }
  }, [logout, navigate]);
  return (
    <ParticipantDashboardLive
      initialState={state}
      load={loadParticipantDashboard}
      onSignedOut={onSignedOut}
      onRegistrationRequired={onRegistrationRequired}
      onLogout={onLogout}
      logoutError={logoutError}
      isLoggingOut={isLoggingOut}
    />
  );
}

type DashboardState =
  ParticipantDashboard | "signed-in" | "signed-out" | "registration-required" | "unavailable";
const refreshIntervalMs = 60_000;
const refreshTimeoutMs = 90_000;
const maxRefreshBackoffMs = 600_000;

function loadParticipantDashboard(signal: AbortSignal) {
  return getParticipantDashboard({ signal });
}

export function ParticipantDashboardLive({
  initialState,
  load,
  onSignedOut,
  onRegistrationRequired,
  onLogout,
  logoutError = false,
  isLoggingOut = false,
}: {
  initialState: DashboardState;
  load: (signal: AbortSignal) => Promise<DashboardState>;
  onSignedOut: () => void;
  onRegistrationRequired?: () => void;
  onLogout?: () => void;
  logoutError?: boolean;
  isLoggingOut?: boolean;
}) {
  const [state, setState] = useState<DashboardState | "loading">(initialState);
  const refreshTiming = useRef({ nextRefreshAt: 0, failures: 0 });
  const request = useRef<AbortController | undefined>(undefined);
  const schedule = useRef<(() => void) | undefined>(undefined);
  const retry = useCallback(() => {
    refreshTiming.current.failures = 0;
    refreshTiming.current.nextRefreshAt = 0;
    setState("loading");
    schedule.current?.();
  }, []);

  useEffect(() => {
    let active = true;
    let expired = initialState === "signed-out";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timing = refreshTiming.current;
    if (!timing.nextRefreshAt) {
      timing.failures = initialState === "unavailable" ? 1 : 0;
      timing.nextRefreshAt =
        Date.now() + (timing.failures ? refreshIntervalMs * 2 : refreshIntervalMs);
    }
    setState(initialState);

    const recordFailure = () => {
      timing.failures = Math.min(timing.failures + 1, 4);
      timing.nextRefreshAt =
        Date.now() + Math.min(refreshIntervalMs * 2 ** timing.failures, maxRefreshBackoffMs);
    };

    const scheduleRefresh = () => {
      clearTimeout(timer);
      if (!active || expired || request.current || document.visibilityState !== "visible") return;
      timer = setTimeout(() => void refresh(), Math.max(0, timing.nextRefreshAt - Date.now()));
    };

    const refresh = async () => {
      if (!active || expired || request.current || document.visibilityState !== "visible") return;
      if (Date.now() < timing.nextRefreshAt) {
        scheduleRefresh();
        return;
      }
      const current = new AbortController();
      request.current = current;
      timing.nextRefreshAt = Date.now() + refreshIntervalMs;
      const timeout = setTimeout(() => {
        if (active && !current.signal.aborted) {
          console.error(JSON.stringify({ event: "participant_dashboard_refresh_timeout" }));
          setState("unavailable");
          recordFailure();
          current.abort();
        }
      }, refreshTimeoutMs);
      try {
        const result = await load(current.signal);
        if (!active || current.signal.aborted) return;
        if (result === "signed-out") {
          expired = true;
          setState("signed-out");
          onSignedOut();
        } else if (result === "registration-required") {
          expired = true;
          setState("registration-required");
          onRegistrationRequired?.();
        } else if (typeof result === "object") {
          timing.failures = 0;
          timing.nextRefreshAt = Date.now() + refreshIntervalMs;
          setState(result);
        } else {
          recordFailure();
          setState("unavailable");
        }
      } catch {
        if (active && !current.signal.aborted) {
          console.error(JSON.stringify({ event: "participant_dashboard_refresh_failed" }));
          recordFailure();
          setState("unavailable");
        }
      } finally {
        clearTimeout(timeout);
        if (request.current === current) request.current = undefined;
        schedule.current?.();
      }
    };

    const onVisibilityChange = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") {
        request.current?.abort();
      } else if (!expired) {
        setState((previous) => (previous === "unavailable" ? previous : "loading"));
        scheduleRefresh();
      }
    };
    schedule.current = scheduleRefresh;
    document.addEventListener("visibilitychange", onVisibilityChange);
    scheduleRefresh();
    return () => {
      active = false;
      clearTimeout(timer);
      schedule.current = undefined;
      request.current?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [initialState, load, onSignedOut, onRegistrationRequired]);

  return state === "loading" ? (
    <ParticipantLoading />
  ) : (
    <ParticipantDashboardView
      state={state}
      {...(onLogout ? { onLogout } : {})}
      logoutError={logoutError}
      isLoggingOut={isLoggingOut}
      onRetry={retry}
    />
  );
}

export function ParticipantDashboardView({
  state,
  onLogout,
  onRetry,
  logoutError = false,
  isLoggingOut = false,
}: {
  state: DashboardState;
  onLogout?: () => void;
  onRetry?: () => void;
  logoutError?: boolean;
  isLoggingOut?: boolean;
}) {
  const { referral, locale } = useTranslations();
  const overview = typeof state === "object" ? state : null;
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(null);
  const copyStatusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const referralUrl = overview
    ? new URL(`/referrals?ref=${encodeURIComponent(overview.referralCode)}`, siteUrl).toString()
    : null;
  const dateLocale = {
    en: "en-GB",
    tr: "tr-TR",
    fr: "fr-FR",
    sw: "sw-KE",
  }[locale];
  const formatReferralDate = (value: string) =>
    new Intl.DateTimeFormat(dateLocale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(value));
  const formatRewardAmount = (amount: number, currency: string) =>
    new Intl.NumberFormat(dateLocale, {
      style: "currency",
      currency,
    }).format(amount);
  const referralStatus = (status: ParticipantDashboardReferralStatus) =>
    referral.participant.referralStatuses[
      status === "application_in_progress"
        ? "applicationInProgress"
        : status === "not_eligible"
          ? "notEligible"
          : status
    ];
  const formatActivityDate = (value: string) => {
    const date = new Date(value);
    const formattedDate = new Intl.DateTimeFormat(dateLocale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(date);
    const formattedTime = new Intl.DateTimeFormat(dateLocale, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    }).format(date);
    return `${formattedDate}, ${formattedTime}`;
  };
  const dashboard = referral.participant.dashboard;
  useEffect(
    () => () => {
      clearTimeout(copyStatusTimer.current);
    },
    [],
  );
  const copyReferralLink = async () => {
    if (!referralUrl) return;
    clearTimeout(copyStatusTimer.current);
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
    copyStatusTimer.current = setTimeout(() => setCopyStatus(null), 2500);
  };
  const activity = overview ? getParticipantActivity(overview) : [];
  const countsConsistent =
    overview !== null &&
    overview.enrolledReferrals <= overview.totalReferrals &&
    overview.referrals.length <= overview.totalReferrals &&
    overview.rewards.length <= overview.totalReferrals;
  const metrics = overview
    ? [
        {
          label: referral.participant.totalReferrals,
          value: countsConsistent ? overview.totalReferrals : dashboard.metricUnavailable,
          icon: UsersRound,
        },
        {
          label: referral.participant.enrolledReferrals,
          value: countsConsistent ? overview.enrolledReferrals : dashboard.metricUnavailable,
          icon: GraduationCap,
        },
        { label: dashboard.pendingReferrals, value: dashboard.metricUnavailable, icon: Clock3 },
        {
          label: dashboard.rejectedReferrals,
          value: dashboard.metricUnavailable,
          icon: CircleX,
        },
        { label: dashboard.earnedRewards, value: dashboard.metricUnavailable, icon: Trophy },
        { label: dashboard.pendingRewards, value: dashboard.metricUnavailable, icon: Clock3 },
      ]
    : [];
  return (
    <>
      <ParticipantHero />
      <Section className="bg-cream-deep py-6 sm:py-10">
        <div data-referral-panel className="mx-auto w-full max-w-7xl">
          {overview ? (
            <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="min-w-0 space-y-6 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-3 text-2xl font-bold text-navy-deep">
                    <UsersRound aria-hidden="true" className="h-7 w-7 shrink-0 text-navy" />
                    {referral.participant.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      role="status"
                      className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground"
                    >
                      {dashboard.verificationUnavailable}
                    </p>
                    {onLogout && (
                      <button
                        type="button"
                        className="btn min-h-11 border border-border bg-white px-4 text-sm text-navy hover:bg-slate-50"
                        disabled={isLoggingOut}
                        onClick={onLogout}
                      >
                        {isLoggingOut ? referral.authForm.signingOut : referral.authForm.signOut}
                      </button>
                    )}
                  </div>
                </div>
                {logoutError && (
                  <p role="alert" className="text-sm text-red-800">
                    {referral.authForm.unavailable}
                  </p>
                )}
                <div data-participant-metrics className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {metrics.map(({ label, value, icon: Icon }) => (
                    <article
                      key={label}
                      className="min-w-0 rounded-xl border border-border bg-cream-deep p-4"
                    >
                      <Icon aria-hidden="true" className="h-6 w-6 text-navy" />
                      <h3 className="mt-3 text-sm font-medium text-muted-foreground">{label}</h3>
                      <p className="mt-1 break-words text-xl font-bold tabular-nums text-navy-deep">
                        {value}
                      </p>
                    </article>
                  ))}
                </div>
                {countsConsistent && overview.totalReferrals === 0 && (
                  <p className="rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-muted-foreground">
                    {referral.participant.empty}
                  </p>
                )}
                <section data-participant-activity>
                  <h2 className="flex items-center gap-2 text-xl font-bold text-navy-deep">
                    <List aria-hidden="true" className="h-5 w-5 text-navy" />
                    {dashboard.activityTitle}
                  </h2>
                  <p className="mt-3 rounded-xl border border-border bg-cream-deep p-4 text-sm leading-relaxed text-muted-foreground">
                    {dashboard.activityUnavailable}
                  </p>
                  {activity.length > 0 && (
                    <div
                      role="region"
                      aria-label={dashboard.activityTitle}
                      tabIndex={0}
                      className="mt-3 overflow-x-auto rounded-xl border border-border"
                    >
                      <table className="w-full min-w-[36rem] text-left text-sm">
                        <thead className="bg-cream-deep text-muted-foreground">
                          <tr>
                            <th scope="col" className="p-3">
                              {referral.participant.referralDateLabel} (UTC)
                            </th>
                            <th scope="col" className="p-3">
                              {dashboard.activityType}
                            </th>
                            <th scope="col" className="p-3">
                              {dashboard.currentStatus}
                            </th>
                            <th scope="col" className="p-3">
                              {referral.participant.referralReferenceLabel}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {activity.map((item) => (
                            <tr
                              key={`${item.kind}:${item.reference}`}
                              className="border-t border-border"
                            >
                              <td className="p-3">
                                <time dateTime={item.date}>{formatActivityDate(item.date)}</time>
                              </td>
                              <td className="p-3">
                                {item.kind === "referral"
                                  ? dashboard.referralRecorded
                                  : item.kind === "reward-created"
                                    ? dashboard.rewardCreated
                                    : item.kind === "reward-reviewed"
                                      ? dashboard.rewardReviewed
                                      : dashboard.rewardPaid}
                              </td>
                              <td className="p-3">
                                {item.kind === "referral"
                                  ? referralStatus(item.status)
                                  : referral.participant.rewardDecisions[item.status]}
                              </td>
                              <td className="break-all p-3 font-mono">{item.reference}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                <section
                  data-participant-referral-submission
                  className="rounded-xl border border-sky/30 bg-cream/70 p-5"
                >
                  <h2 className="font-semibold text-navy">
                    {referral.participant.submission.startTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {referral.participant.submission.startDescription}
                  </p>
                  <Link
                    to="/participant/refer"
                    className="btn btn-primary mt-4 min-h-11 w-full justify-center sm:w-auto"
                  >
                    {referral.participant.submission.startCta}
                  </Link>
                </section>
                {referralUrl && (
                  <section
                    data-participant-referral-link
                    className="rounded-xl border border-border bg-slate-50 p-5"
                  >
                    <h2 className="font-semibold text-navy">
                      {referral.participant.referralLinkTitle}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {referral.participant.referralLinkDescription}
                    </p>
                    <p className="mt-3 text-xs font-medium text-muted-foreground">
                      {referral.participant.referralCodeLabel}
                    </p>
                    <code className="mt-1 block break-all rounded bg-white p-3 text-sm text-navy">
                      {overview.referralCode}
                    </code>
                    <div className="mt-3 flex min-w-0 flex-wrap items-start gap-3">
                      <a
                        href={referralUrl}
                        className="min-w-0 flex-1 break-all text-sm font-medium text-sky underline underline-offset-4"
                      >
                        {referralUrl}
                      </a>
                      <button
                        type="button"
                        data-copy-referral-link
                        className="btn btn-outline-dark min-h-11 shrink-0 justify-center gap-2 px-4 text-sm"
                        onClick={copyReferralLink}
                      >
                        {copyStatus === "copied" ? (
                          <Check aria-hidden="true" className="h-4 w-4" />
                        ) : (
                          <Copy aria-hidden="true" className="h-4 w-4" />
                        )}
                        {referral.participant.copyLink}
                      </button>
                    </div>
                    {copyStatus && (
                      <p
                        data-referral-copy-status
                        role="status"
                        aria-live="polite"
                        className={`mt-2 text-sm ${
                          copyStatus === "copied" ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {copyStatus === "copied"
                          ? referral.participant.linkCopied
                          : referral.participant.linkCopyFailed}
                      </p>
                    )}
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                      {referral.participant.referralLinkNotice}
                    </p>
                  </section>
                )}
                <section data-participant-referrals>
                  <h2 className="font-semibold text-navy">
                    {referral.participant.myReferralsTitle}
                  </h2>
                  {overview.referrals.length > 0 &&
                    overview.referrals.length < overview.totalReferrals && (
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {dashboard.referralResultsNotice}
                      </p>
                    )}
                  {overview.referrals.length === 0 ? (
                    <p className="mt-3 rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-muted-foreground">
                      {countsConsistent && overview.totalReferrals === 0
                        ? referral.participant.myReferralsEmpty
                        : dashboard.referralResultsEmpty}
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {overview.referrals.map((item) => (
                        <li
                          key={item.reference}
                          className={`grid gap-3 rounded-xl border border-border bg-white p-4 ${
                            item.admissionConfirmationStatus && item.registrationConfirmationStatus
                              ? "sm:grid-cols-2 lg:grid-cols-5"
                              : "sm:grid-cols-3"
                          }`}
                        >
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">
                              {referral.participant.referralReferenceLabel}
                            </p>
                            <p className="mt-1 break-all font-mono text-sm text-navy">
                              {item.reference}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">
                              {referral.participant.referralStatusLabel}
                            </p>
                            <p className="mt-1 text-sm text-navy">{referralStatus(item.status)}</p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">
                              {referral.participant.referralDateLabel}
                            </p>
                            <time
                              className="mt-1 block text-sm text-navy"
                              dateTime={item.createdAt}
                            >
                              {formatReferralDate(item.createdAt)}
                            </time>
                          </div>
                          {item.admissionConfirmationStatus &&
                            item.registrationConfirmationStatus && (
                              <>
                                <div>
                                  <p className="text-xs font-medium text-muted-foreground">
                                    {referral.participant.referralAdmissionConfirmationLabel}
                                  </p>
                                  <p className="mt-1 text-sm text-navy">
                                    {
                                      referral.participant.manualConfirmationStatuses[
                                        item.admissionConfirmationStatus
                                      ]
                                    }
                                  </p>
                                </div>
                                <div>
                                  <p className="text-xs font-medium text-muted-foreground">
                                    {referral.participant.referralRegistrationConfirmationLabel}
                                  </p>
                                  <p className="mt-1 text-sm text-navy">
                                    {
                                      referral.participant.manualConfirmationStatuses[
                                        item.registrationConfirmationStatus
                                      ]
                                    }
                                  </p>
                                </div>
                              </>
                            )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section data-participant-rewards>
                  <h2 className="font-semibold text-navy">{referral.participant.myRewardsTitle}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {referral.participant.myRewardsDescription}
                  </p>
                  {overview.totalReferrals > 0 && (
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {dashboard.rewardResultsNotice}
                    </p>
                  )}
                  {overview.rewards.length === 0 ? (
                    <p className="mt-3 rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-muted-foreground">
                      {countsConsistent && overview.totalReferrals === 0
                        ? referral.participant.myRewardsEmpty
                        : dashboard.rewardResultsEmpty}
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {overview.rewards.map((reward) => (
                        <li
                          key={reward.reference}
                          className="grid gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-2"
                        >
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">
                              {referral.participant.referralReferenceLabel}
                            </p>
                            <p className="mt-1 break-all font-mono text-sm text-navy">
                              {reward.reference}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">
                              {referral.participant.rewardDecisionLabel}
                            </p>
                            <p className="mt-1 text-sm text-navy">
                              {referral.participant.rewardDecisions[reward.decision]}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">
                              {referral.participant.rewardCreatedDateLabel}
                            </p>
                            <time
                              className="mt-1 block text-sm text-navy"
                              dateTime={reward.createdAt}
                            >
                              {formatReferralDate(reward.createdAt)}
                            </time>
                          </div>
                          {reward.reviewedAt && (
                            <div>
                              <p className="text-xs font-medium text-muted-foreground">
                                {referral.participant.rewardReviewedDateLabel}
                              </p>
                              <time
                                className="mt-1 block text-sm text-navy"
                                dateTime={reward.reviewedAt}
                              >
                                {formatReferralDate(reward.reviewedAt)}
                              </time>
                            </div>
                          )}
                          {reward.decision === "qualified" && (
                            <>
                              <div>
                                <p className="text-xs font-medium text-muted-foreground">
                                  {referral.participant.rewardApprovalLabel}
                                </p>
                                <p className="mt-1 text-sm text-navy">
                                  {
                                    referral.participant.rewardApprovalStatuses[
                                      reward.approvalStatus ?? "unavailable"
                                    ]
                                  }
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-medium text-muted-foreground">
                                  {referral.participant.rewardAmountLabel}
                                </p>
                                <p className="mt-1 text-sm text-navy">
                                  {formatRewardAmount(reward.amount, reward.currency)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-medium text-muted-foreground">
                                  {referral.participant.rewardPaymentLabel}
                                </p>
                                {reward.payment ? (
                                  <p className="mt-1 text-sm text-navy">
                                    {formatRewardAmount(
                                      reward.payment.amount,
                                      reward.payment.currency,
                                    )}
                                    {" · "}
                                    <time dateTime={reward.payment.paidAt}>
                                      {formatReferralDate(reward.payment.paidAt)}
                                    </time>
                                  </p>
                                ) : (
                                  <p className="mt-1 text-sm text-muted-foreground">
                                    {referral.participant.rewardPaymentNotRecorded}
                                  </p>
                                )}
                              </div>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
              <aside className="space-y-5">
                <section className="rounded-2xl bg-navy p-6 text-white shadow-card">
                  <h2 className="flex items-center gap-3 text-xl font-bold">
                    <ShieldCheck aria-hidden="true" className="h-7 w-7 shrink-0" />
                    {dashboard.securityTitle}
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-navy-muted">
                    {dashboard.securityDescription}
                  </p>
                  <p className="mt-4 font-semibold text-gold-contrast">
                    {referral.publicPage.benefitAmount}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-navy-muted">
                    {referral.publicPage.benefitDetails}
                  </p>
                </section>
                <section className="rounded-2xl border border-border bg-white p-6 shadow-card">
                  <h2 className="flex items-center gap-3 text-xl font-bold text-navy-deep">
                    <Sparkles aria-hidden="true" className="h-6 w-6 shrink-0 text-gold" />
                    {dashboard.processTitle}
                  </h2>
                  <ol className="mt-4 space-y-4">
                    {dashboard.processSteps.map((step, index) => (
                      <li
                        key={step}
                        className="flex items-start gap-3 text-sm leading-relaxed text-navy-deep"
                      >
                        <span
                          aria-hidden="true"
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy font-bold text-white"
                        >
                          {index + 1}
                        </span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </section>
              </aside>
            </div>
          ) : (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
            >
              <p className="text-sm leading-relaxed">
                {state === "signed-out"
                  ? referral.participant.submission.signedOut
                  : referral.participant.unavailable}
              </p>
              <Link
                to="/login"
                className="mt-4 inline-flex min-h-11 items-center font-semibold text-navy underline underline-offset-4"
              >
                {referral.landing.login}
              </Link>
              {state === "unavailable" && (
                <button
                  type="button"
                  data-participant-dashboard-retry
                  className="btn btn-outline-dark mt-4 min-h-11"
                  onClick={onRetry}
                >
                  {referral.participant.retry}
                </button>
              )}
            </div>
          )}
          {overview && (
            <div className="mt-5 grid gap-3 rounded-2xl border border-border bg-white p-5 shadow-card sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: dashboard.opportunities, icon: Globe2 },
                { label: dashboard.partnership, icon: Handshake },
                { label: dashboard.support, icon: Headphones },
                { label: dashboard.future, icon: Sparkles },
              ].map(({ label, icon: Icon }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 rounded-xl bg-cream-deep p-4 text-sm font-semibold text-navy-deep"
                >
                  <Icon aria-hidden="true" className="h-7 w-7 shrink-0 text-navy" />
                  {label}
                </div>
              ))}
            </div>
          )}
        </div>
      </Section>
    </>
  );
}

function ParticipantLoading() {
  const { referral } = useTranslations();
  return (
    <>
      <ParticipantHero />
      <Section className="bg-cream-deep py-6 sm:py-10">
        <div
          data-referral-panel
          data-participant-dashboard-loading
          aria-busy="true"
          className="mx-auto w-full max-w-7xl"
        >
          <p role="status" aria-live="polite" className="sr-only">
            {referral.participant.loading}
          </p>
          <div aria-hidden="true" className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="min-w-0 space-y-6 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SkeletonBar className="h-8 w-52" />
                <div className="flex flex-wrap items-center gap-2">
                  <SkeletonBar className="h-7 w-60 rounded-full" />
                  <SkeletonBar className="h-11 w-20" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Array.from({ length: 6 }, (_, index) => (
                  <div
                    key={index}
                    className="min-w-0 rounded-xl border border-border bg-cream-deep p-4"
                  >
                    <SkeletonBar className="h-6 w-6 rounded-full" />
                    <div className="mt-3 space-y-3 sm:space-y-0">
                      <SkeletonBar className="h-5 w-3/4" />
                      <SkeletonBar className="h-5 w-1/2 sm:hidden" />
                    </div>
                    <SkeletonBar className="mt-1 h-7 w-2/3" />
                  </div>
                ))}
              </div>
              <div className="rounded-lg bg-slate-50 p-4">
                <SkeletonBar className="h-5 w-full" />
                <SkeletonBar className="mt-1 h-5 w-1/3 sm:hidden" />
              </div>
              <section>
                <SkeletonBar className="h-7 w-40" />
                <div className="mt-3 space-y-1 rounded-xl border border-border bg-cream-deep p-4">
                  <SkeletonBar className="h-5 w-full" />
                  <SkeletonBar className="h-5 w-full" />
                  <SkeletonBar className="h-5 w-3/4" />
                  <SkeletonBar className="h-5 w-1/2 sm:hidden" />
                </div>
              </section>
              <section className="rounded-xl border border-sky/30 bg-cream/70 p-5">
                <SkeletonBar className="h-5 w-40" />
                <SkeletonBar className="mt-2 h-5 w-full" />
                <SkeletonBar className="mt-1 h-5 w-full sm:hidden" />
                <SkeletonBar className="mt-1 h-5 w-2/3 sm:hidden" />
                <SkeletonBar className="mt-4 h-11 w-full sm:w-40" />
              </section>
              <section className="rounded-xl border border-border bg-slate-50 p-5">
                <SkeletonBar className="h-5 w-36" />
                <SkeletonBar className="mt-2 h-5 w-full" />
                <SkeletonBar className="mt-1 h-5 w-3/4 sm:hidden" />
                <SkeletonBar className="mt-3 h-4 w-32" />
                <SkeletonBar className="mt-1 h-20 w-full sm:h-11" />
                <div className="mt-3 flex items-start gap-3">
                  <SkeletonBar className="h-20 min-w-0 flex-1 sm:h-5" />
                  <SkeletonBar className="h-11 w-28 shrink-0" />
                </div>
                <SkeletonBar className="mt-3 h-4 w-full" />
                <SkeletonBar className="mt-1 h-4 w-full sm:hidden" />
                <SkeletonBar className="mt-1 h-4 w-2/3 sm:hidden" />
              </section>
              <section>
                <SkeletonBar className="h-6 w-32" />
                <div className="mt-3 rounded-lg bg-slate-50 p-4">
                  <SkeletonBar className="h-5 w-full" />
                  <SkeletonBar className="mt-1 h-5 w-1/3 sm:hidden" />
                </div>
              </section>
              <section>
                <SkeletonBar className="h-6 w-28" />
                <SkeletonBar className="mt-2 h-5 w-full" />
                <SkeletonBar className="mt-1 h-5 w-full" />
                <SkeletonBar className="mt-1 h-5 w-2/3 sm:hidden" />
                <div className="mt-3 rounded-lg bg-slate-50 p-4">
                  <SkeletonBar className="h-5 w-full" />
                  <SkeletonBar className="mt-1 h-5 w-2/3 sm:hidden" />
                </div>
              </section>
            </div>
            <aside className="space-y-5">
              <div className="rounded-2xl bg-navy p-6 shadow-card">
                <SkeletonBar className="h-7 w-44 bg-white/20" />
                <div className="mt-4 space-y-1">
                  <SkeletonBar className="h-5 w-full bg-white/20" />
                  <SkeletonBar className="h-5 w-full bg-white/20" />
                  <SkeletonBar className="h-5 w-3/4 bg-white/20" />
                </div>
                <SkeletonBar className="mt-4 h-12 w-full bg-white/20" />
                <div className="mt-2 space-y-1">
                  {Array.from({ length: 4 }, (_, index) => (
                    <SkeletonBar key={index} className="h-5 w-full bg-white/20" />
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-white p-6 shadow-card">
                <SkeletonBar className="h-7 w-40" />
                <div className="mt-4 space-y-4">
                  {Array.from({ length: 4 }, (_, index) => (
                    <div key={index} className="flex items-start gap-3">
                      <SkeletonBar className="h-7 w-7 shrink-0 rounded-full" />
                      <div className="flex-1 space-y-1">
                        <SkeletonBar className="h-5 w-full" />
                        <SkeletonBar className="h-5 w-3/4" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </div>
          <div
            aria-hidden="true"
            className="mt-5 grid gap-3 rounded-2xl border border-border bg-white p-5 shadow-card sm:grid-cols-2 lg:grid-cols-4"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 rounded-xl bg-cream-deep p-4">
                <SkeletonBar className="h-7 w-7 shrink-0" />
                <SkeletonBar className="h-5 w-3/4" />
              </div>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}

function SkeletonBar({ className }: { className: string }) {
  return (
    <span
      className={`block animate-pulse rounded bg-slate-200 motion-reduce:animate-none ${className}`}
    />
  );
}

function ParticipantHero() {
  const { referral } = useTranslations();
  return (
    <section className="overflow-hidden bg-navy-deep text-white">
      <div className="mx-auto grid max-w-7xl md:grid-cols-2">
        <div className="relative h-48 overflow-hidden sm:h-64 md:h-auto md:min-h-64">
          <svg
            aria-hidden="true"
            className="absolute inset-0 h-full w-full"
            viewBox="0 112 690 303"
            preserveAspectRatio="xMidYMid slice"
          >
            <image href="/background/referral-background.png" width="1536" height="1024" />
          </svg>
        </div>
        <div className="flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-12">
          <p className="eyebrow text-gold-contrast">{referral.landing.title}</p>
          <h1 className="mt-3 text-[clamp(2rem,5vw,3rem)] font-bold leading-tight">
            {referral.participant.title}
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-navy-muted sm:text-lg">
            {referral.participant.subtitle}
          </p>
        </div>
      </div>
    </section>
  );
}
