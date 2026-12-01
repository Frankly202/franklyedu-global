import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Trophy, UserPlus } from "lucide-react";
import { useTranslations } from "@/data/translations";
import type {
  ParticipantDashboard,
  ParticipantDashboardRewardDecision,
} from "@/lib/referral-auth.server";
import {
  isOverviewConsistent,
  rewardApprovalTone,
  rewardDecisionTone,
  useParticipantFormatters,
} from "@/lib/participant-workspace";
import { ParticipantStatusBadge } from "./ParticipantStatusBadge";

const DECISION_FILTERS: readonly (ParticipantDashboardRewardDecision | "all")[] = [
  "all",
  "qualified",
  "pending",
  "ineligible",
];

export function ParticipantRewardsContent({ overview }: { overview: ParticipantDashboard }) {
  const { referral } = useTranslations();
  const dashboard = referral.participant.dashboard;
  const { formatDate, formatCurrency } = useParticipantFormatters();
  const [decisionFilter, setDecisionFilter] = useState<ParticipantDashboardRewardDecision | "all">(
    "all",
  );

  const countsConsistent = isOverviewConsistent(overview);

  const filtered = useMemo(
    () =>
      overview.rewards.filter(
        (item) => decisionFilter === "all" || item.decision === decisionFilter,
      ),
    [overview.rewards, decisionFilter],
  );

  return (
    <div className="space-y-5">
      {/* Reward policy overview & decision filter */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
              <Trophy aria-hidden="true" className="h-4 w-4 text-navy" />
              {referral.participant.myRewardsTitle}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {referral.participant.myRewardsDescription}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter rewards">
            {DECISION_FILTERS.map((decision) => {
              const active = decisionFilter === decision;
              const label =
                decision === "all" ? "All" : referral.participant.rewardDecisions[decision];
              return (
                <button
                  key={decision}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDecisionFilter(decision)}
                  className={`min-h-8 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? "border-navy bg-navy text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-navy"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {!countsConsistent && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
        >
          {dashboard.rewardResultsNotice}
        </p>
      )}

      {/* Reward records */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        {overview.rewards.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
            <h3 className="font-display text-base font-bold text-slate-900">
              {referral.participant.myRewardsTitle}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              {countsConsistent
                ? referral.participant.myRewardsEmpty
                : dashboard.rewardResultsEmpty}
            </p>
            <Link
              to="/participant/refer"
              className="btn btn-primary mt-5 min-h-11 gap-2 px-5 text-sm"
            >
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              {referral.participant.submission.startCta}
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              No reward records match the selected filter.
            </p>
            <button
              type="button"
              onClick={() => setDecisionFilter("all")}
              className="btn btn-outline-dark mt-4 min-h-10 px-4 text-xs"
            >
              Show all rewards
            </button>
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Cards (< 1024px) */}
            <div className="grid gap-3 lg:hidden">
              {filtered.map((item) => (
                <article
                  key={item.reference}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-semibold text-slate-900 break-all">
                        {item.reference}
                      </p>
                      <p className="mt-1 font-display text-lg font-bold text-slate-900">
                        {formatCurrency(item.amount, item.currency)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <ParticipantStatusBadge
                        label={referral.participant.rewardDecisions[item.decision]}
                        tone={rewardDecisionTone(item.decision)}
                      />
                      {item.approvalStatus && (
                        <ParticipantStatusBadge
                          label={referral.participant.rewardApprovalStatuses[item.approvalStatus]}
                          tone={rewardApprovalTone(item.approvalStatus)}
                        />
                      )}
                    </div>
                  </div>
                  <dl className="mt-3 grid gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600 sm:grid-cols-3">
                    <div>
                      <dt className="font-medium text-slate-500">
                        {referral.participant.rewardCreatedDateLabel}
                      </dt>
                      <dd className="mt-0.5 text-slate-800">
                        <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                      </dd>
                    </div>
                    {item.reviewedAt && (
                      <div>
                        <dt className="font-medium text-slate-500">
                          {referral.participant.rewardReviewedDateLabel}
                        </dt>
                        <dd className="mt-0.5 text-slate-800">
                          <time dateTime={item.reviewedAt}>{formatDate(item.reviewedAt)}</time>
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt className="font-medium text-slate-500">
                        {referral.participant.rewardPaymentLabel}
                      </dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        {item.payment ? (
                          <span className="text-emerald-700">
                            {formatCurrency(item.payment.amount, item.payment.currency)} ·{" "}
                            <time dateTime={item.payment.paidAt}>
                              {formatDate(item.payment.paidAt)}
                            </time>
                          </span>
                        ) : (
                          referral.participant.rewardPaymentNotRecorded
                        )}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>

            {/* Desktop Table (>= 1024px) */}
            <div
              role="region"
              aria-label={referral.participant.myRewardsTitle}
              tabIndex={0}
              className="hidden overflow-x-auto rounded-xl border border-slate-200 lg:block"
            >
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.referralReferenceLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.rewardAmountLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.rewardDecisionLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.rewardApprovalLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.rewardCreatedDateLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.rewardPaymentLabel}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => (
                    <tr key={item.reference} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {item.reference}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {formatCurrency(item.amount, item.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <ParticipantStatusBadge
                          label={referral.participant.rewardDecisions[item.decision]}
                          tone={rewardDecisionTone(item.decision)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        {item.approvalStatus ? (
                          <ParticipantStatusBadge
                            label={referral.participant.rewardApprovalStatuses[item.approvalStatus]}
                            tone={rewardApprovalTone(item.approvalStatus)}
                          />
                        ) : (
                          <span className="text-xs text-slate-500">
                            {referral.participant.rewardApprovalStatuses.unavailable}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {item.payment ? (
                          <span className="font-medium text-emerald-700">
                            {formatCurrency(item.payment.amount, item.payment.currency)} ·{" "}
                            <time dateTime={item.payment.paidAt}>
                              {formatDate(item.payment.paidAt)}
                            </time>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">
                            {referral.participant.rewardPaymentNotRecorded}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
