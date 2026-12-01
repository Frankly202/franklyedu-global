import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  CircleX,
  Clock3,
  Copy,
  GraduationCap,
  List,
  Trophy,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { siteUrl } from "@/data/site";
import { useTranslations } from "@/data/translations";
import { getParticipantActivity } from "@/lib/participant-activity";
import type { ParticipantDashboard } from "@/lib/referral-auth.server";
import {
  isOverviewConsistent,
  referralStatusTone,
  rewardApprovalTone,
  rewardDecisionTone,
  useParticipantFormatters,
} from "@/lib/participant-workspace";
import { ParticipantStatusBadge } from "./ParticipantStatusBadge";

export function ParticipantOverviewContent({ overview }: { overview: ParticipantDashboard }) {
  const { referral } = useTranslations();
  const dashboard = referral.participant.dashboard;
  const { formatDate, formatActivityDate, formatCurrency, referralStatusLabel } =
    useParticipantFormatters();
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(null);
  const copyStatusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(copyStatusTimer.current);
    },
    [],
  );

  const referralUrl = new URL(
    `/referrals?ref=${encodeURIComponent(overview.referralCode)}`,
    siteUrl,
  ).toString();

  const copyReferralLink = async () => {
    clearTimeout(copyStatusTimer.current);
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
    copyStatusTimer.current = setTimeout(() => setCopyStatus(null), 2500);
  };

  const countsConsistent = isOverviewConsistent(overview);
  const genuinelyEmpty = countsConsistent && overview.totalReferrals === 0;
  const activity = getParticipantActivity(overview);
  const recentReferrals = overview.referrals.slice(0, 5);
  const recentRewards = overview.rewards.slice(0, 5);

  const metrics = [
    {
      label: referral.participant.totalReferrals,
      value: countsConsistent ? String(overview.totalReferrals) : dashboard.metricUnavailable,
      icon: UsersRound,
      primary: true,
    },
    {
      label: referral.participant.enrolledReferrals,
      value: countsConsistent ? String(overview.enrolledReferrals) : dashboard.metricUnavailable,
      icon: GraduationCap,
      primary: true,
    },
    {
      label: dashboard.pendingReferrals,
      value: dashboard.metricUnavailable,
      icon: Clock3,
      primary: false,
    },
    {
      label: dashboard.rejectedReferrals,
      value: dashboard.metricUnavailable,
      icon: CircleX,
      primary: false,
    },
    {
      label: dashboard.earnedRewards,
      value: dashboard.metricUnavailable,
      icon: Trophy,
      primary: false,
    },
    {
      label: dashboard.pendingRewards,
      value: dashboard.metricUnavailable,
      icon: Clock3,
      primary: false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Action-oriented header bar: Submit Referral + Shareable Link */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div
          data-participant-referral-submission
          className="flex min-w-0 flex-col justify-between rounded-2xl border border-navy/15 bg-navy-deep p-5 text-white shadow-xs sm:p-6"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wider text-gold-contrast uppercase">
                Next action
              </span>
              <p
                role="status"
                className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[0.7rem] font-medium text-slate-200"
              >
                {dashboard.verificationUnavailable}
              </p>
            </div>
            <h2 className="mt-3 font-display text-lg font-bold text-white">
              {referral.participant.submission.startTitle}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              {referral.participant.submission.startDescription}
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/participant/refer"
              className="btn bg-white text-navy hover:bg-slate-100 min-h-11 gap-2 px-4 text-sm font-semibold"
            >
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              {referral.participant.submission.startCta}
            </Link>
          </div>
        </div>

        <div
          data-participant-referral-link
          className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
        >
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {referral.participant.referralLinkTitle}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              {referral.participant.referralLinkDescription}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
              <span className="text-xs font-semibold text-slate-500">
                {referral.participant.referralCodeLabel}
              </span>
              <code className="block truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-navy">
                {overview.referralCode}
              </code>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex min-w-0 flex-nowrap items-stretch gap-2">
              <a
                href={referralUrl}
                className="flex min-h-10 min-w-0 flex-1 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-sky underline underline-offset-4 hover:text-navy"
              >
                <span className="truncate">{referralUrl}</span>
              </a>
              <button
                type="button"
                data-copy-referral-link
                onClick={copyReferralLink}
                className="btn btn-outline-dark min-h-10 shrink-0 gap-1.5 px-3.5 text-xs font-semibold"
              >
                {copyStatus === "copied" ? (
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                {referral.participant.copyLink}
              </button>
            </div>
            {copyStatus && (
              <p
                data-referral-copy-status
                role="status"
                aria-live="polite"
                className={`mt-2 text-xs font-medium ${
                  copyStatus === "copied" ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {copyStatus === "copied"
                  ? referral.participant.linkCopied
                  : referral.participant.linkCopyFailed}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* KPI Metrics Grid */}
      <section aria-label="Referral metrics">
        <div
          data-participant-metrics
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
        >
          {metrics.map(({ label, value, icon: Icon, primary }) => (
            <article
              key={label}
              className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  primary ? "bg-slate-100 text-navy" : "bg-slate-50 text-slate-400"
                }`}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
              </span>
              <h3 className="mt-3 text-xs font-semibold text-slate-600">{label}</h3>
              <p
                className={`mt-1 break-words font-display font-bold tabular-nums ${
                  value === dashboard.metricUnavailable
                    ? "text-sm font-medium text-slate-500"
                    : "text-2xl text-slate-900"
                }`}
              >
                {value}
              </p>
            </article>
          ))}
        </div>
        {countsConsistent && overview.totalReferrals === 0 && (
          <p className="mt-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
            {referral.participant.empty}
          </p>
        )}
      </section>

      {/* Compact Referral Progress & Reward Status Summary */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* Referral Progress */}
        <div
          data-participant-referrals
          className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              {referral.participant.myReferralsTitle}
            </h2>
            <Link
              to="/participant/referrals"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky hover:text-navy"
            >
              View all
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
          {!countsConsistent && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
              {dashboard.referralResultsNotice}
            </p>
          )}
          {recentReferrals.length === 0 ? (
            <div className="mt-4 flex flex-1 flex-col justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
              <p className="text-sm text-slate-600">
                {genuinelyEmpty
                  ? referral.participant.myReferralsEmpty
                  : dashboard.referralResultsEmpty}
              </p>
              <Link
                to="/participant/refer"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-navy underline underline-offset-4"
              >
                {referral.participant.submission.startCta}
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentReferrals.map((item) => (
                <li
                  key={item.reference}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-mono text-xs font-semibold text-slate-900">
                      {item.reference}
                    </p>
                    <p className="text-xs text-slate-500">
                      {referral.participant.referralDateLabel}:{" "}
                      <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                    </p>
                    {item.admissionConfirmationStatus && item.registrationConfirmationStatus && (
                      <div className="flex flex-wrap gap-2 pt-1 text-[0.7rem] text-slate-600">
                        <span>
                          {referral.participant.referralAdmissionConfirmationLabel}:{" "}
                          <strong className="text-slate-800">
                            {
                              referral.participant.manualConfirmationStatuses[
                                item.admissionConfirmationStatus
                              ]
                            }
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          {referral.participant.referralRegistrationConfirmationLabel}:{" "}
                          <strong className="text-slate-800">
                            {
                              referral.participant.manualConfirmationStatuses[
                                item.registrationConfirmationStatus
                              ]
                            }
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                  <ParticipantStatusBadge
                    label={referralStatusLabel(item.status)}
                    tone={referralStatusTone(item.status)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Reward Status */}
        <div
          data-participant-rewards
          className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              {referral.participant.myRewardsTitle}
            </h2>
            <Link
              to="/participant/rewards"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky hover:text-navy"
            >
              View all
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
          {!countsConsistent && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
              {dashboard.rewardResultsNotice}
            </p>
          )}
          {recentRewards.length === 0 ? (
            <div className="mt-4 flex flex-1 flex-col justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
              <p className="text-sm text-slate-600">
                {genuinelyEmpty
                  ? referral.participant.myRewardsEmpty
                  : dashboard.rewardResultsEmpty}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {referral.participant.myRewardsDescription}
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentRewards.map((item) => (
                <li
                  key={item.reference}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-mono text-xs font-semibold text-slate-900">
                      {item.reference}
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      {formatCurrency(item.amount, item.currency)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {referral.participant.rewardPaymentLabel}:{" "}
                      {item.payment ? (
                        <time
                          dateTime={item.payment.paidAt}
                          className="font-medium text-emerald-700"
                        >
                          {formatCurrency(item.payment.amount, item.payment.currency)} ·{" "}
                          {formatDate(item.payment.paidAt)}
                        </time>
                      ) : (
                        referral.participant.rewardPaymentNotRecorded
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ParticipantStatusBadge
                      label={referral.participant.rewardDecisions[item.decision]}
                      tone={rewardDecisionTone(item.decision)}
                    />
                    <ParticipantStatusBadge
                      label={
                        item.approvalStatus
                          ? referral.participant.rewardApprovalStatuses[item.approvalStatus]
                          : referral.participant.rewardApprovalStatuses.unavailable
                      }
                      tone={rewardApprovalTone(item.approvalStatus)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Recent Activity */}
      <section
        data-participant-activity
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <List aria-hidden="true" className="h-4 w-4 text-navy" />
            {dashboard.activityTitle}
          </h2>
          <p className="text-xs text-slate-500">{dashboard.activityUnavailable}</p>
        </div>

        {activity.length > 0 && (
          <div
            role="region"
            aria-label={dashboard.activityTitle}
            tabIndex={0}
            className="mt-4 overflow-x-auto rounded-xl border border-slate-200"
          >
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    {referral.participant.referralDateLabel} (UTC)
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {dashboard.activityType}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {dashboard.currentStatus}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {referral.participant.referralReferenceLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activity.map((item) => (
                  <tr key={`${item.kind}:${item.reference}`} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      <time dateTime={item.date}>{formatActivityDate(item.date)}</time>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {item.kind === "referral"
                        ? dashboard.referralRecorded
                        : item.kind === "reward-created"
                          ? dashboard.rewardCreated
                          : item.kind === "reward-reviewed"
                            ? dashboard.rewardReviewed
                            : dashboard.rewardPaid}
                    </td>
                    <td className="px-4 py-3">
                      <ParticipantStatusBadge
                        label={
                          item.kind === "referral"
                            ? referralStatusLabel(item.status)
                            : referral.participant.rewardDecisions[item.status]
                        }
                        tone={
                          item.kind === "referral"
                            ? referralStatusTone(item.status)
                            : rewardDecisionTone(item.status)
                        }
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 break-all">
                      {item.reference}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
