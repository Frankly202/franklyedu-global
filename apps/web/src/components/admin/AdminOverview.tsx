import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock3,
  CopyCheck,
  CreditCard,
  GraduationCap,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { AdminWorkspaceData } from "@/lib/admin-reads";
import { AdminStatusBadge } from "./AdminStatusBadge";

function formatAmount(amount: string, currency: string) {
  const separator = amount.indexOf(".");
  if (separator < 0) throw new Error("Invalid recorded payment amount.");
  const whole = amount.slice(0, separator).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${currency === "EUR" ? "€" : `${currency} `}${whole}${amount.slice(separator)}`;
}

export function AdminOverview({
  data,
  loading = false,
}: {
  data: AdminWorkspaceData;
  loading?: boolean;
}) {
  const overviewData = !loading && data.overview?.status === "ready" ? data.overview.data : null;
  const totals = overviewData?.paidTotals ?? null;
  const paid =
    totals === null
      ? "Unavailable"
      : totals.length
        ? totals.map(({ amount, currency }) => formatAmount(amount, currency)).join(" · ")
        : "€0.00";

  const cards = [
    {
      title: "Registered Referrers",
      icon: Users,
      value:
        typeof overviewData?.participantAccounts === "number"
          ? String(overviewData.participantAccounts)
          : "Unavailable",
      helper: "Participant accounts excluding administrators",
      to: "/admin/referrals" as const,
      visible: true,
    },
    {
      title: "Referred Students",
      icon: GraduationCap,
      value:
        typeof overviewData?.submittedReferrals === "number"
          ? String(overviewData.submittedReferrals)
          : "Unavailable",
      helper: "Total submitted referral records",
      to: "/admin/referrals" as const,
      visible: true,
    },
    {
      title: "Pending Referrals",
      icon: Clock3,
      value:
        typeof overviewData?.referralsAwaitingReview === "number"
          ? String(overviewData.referralsAwaitingReview)
          : "Unavailable",
      helper: "Submitted referrals awaiting review",
      to: "/admin/referrals" as const,
      highlight: (overviewData?.referralsAwaitingReview ?? 0) > 0,
      visible: true,
    },
    {
      title: "Successful Registrations",
      icon: CheckCircle2,
      value:
        typeof overviewData?.confirmedRegistrations === "number"
          ? String(overviewData.confirmedRegistrations)
          : "Unavailable",
      helper: "Manually confirmed university registrations",
      to: "/admin/verifications" as const,
      visible: true,
    },
    {
      title: "Total Rewards Paid",
      icon: Trophy,
      value: paid,
      helper:
        totals && totals.length === 0
          ? "No recorded offline payments yet"
          : "Recorded student reward payments",
      to: "/admin/payments" as const,
      visible: true,
    },
    {
      title: "Outstanding Rewards",
      icon: Wallet,
      value:
        typeof overviewData?.approvedUnpaidRewards === "number"
          ? String(overviewData.approvedUnpaidRewards)
          : "Unavailable",
      helper: "Approved rewards awaiting payment recording",
      to: "/admin/payments" as const,
      highlight: (overviewData?.approvedUnpaidRewards ?? 0) > 0,
      visible: true,
    },
  ];

  const activity = !loading && data.activity?.status === "ready" ? data.activity.rows : null;

  const quickActions = [
    {
      label: "Review pending referrals",
      detail:
        typeof overviewData?.referralsAwaitingReview === "number"
          ? overviewData.referralsAwaitingReview === 0
            ? "All caught up — no pending referrals"
            : `${overviewData.referralsAwaitingReview} awaiting initial review`
          : "Inspect and update referral intake statuses",
      to: "/admin/referrals" as const,
      icon: Clock3,
      enabled: data.capabilities.includes("referrals.list.read"),
    },
    {
      label: "Check duplicate flags",
      detail: "Review automatically flagged potential duplicate submissions",
      to: "/admin/duplicates" as const,
      icon: CopyCheck,
      enabled: data.capabilities.includes("duplicates.queue.read"),
    },
    {
      label: "Confirm university registrations",
      detail: "Record manual admission and registration verifications",
      to: "/admin/verifications" as const,
      icon: CheckCircle2,
      enabled: data.capabilities.includes("referrals.list.read"),
    },
    {
      label: "Record offline payments",
      detail:
        typeof overviewData?.approvedUnpaidRewards === "number"
          ? overviewData.approvedUnpaidRewards === 0
            ? "No approved rewards awaiting payment"
            : `${overviewData.approvedUnpaidRewards} approved reward(s) awaiting payment`
          : "Manage completed offline reward payment records",
      to: "/admin/payments" as const,
      icon: CreditCard,
      enabled:
        data.capabilities.includes("rewards.qualification.read") ||
        data.capabilities.includes("payments.record.create"),
    },
  ].filter((item) => item.enabled);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            Programme Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live operational metrics, pending workflow items, and recent programme activity.
          </p>
        </div>
      </div>

      {/* KPI Grid */}
      <section
        aria-label="Key programme metrics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {cards.map(({ title, icon: Icon, value, helper, to, highlight }) => (
          <Link
            key={title}
            to={to}
            className={`group flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition-colors hover:border-navy/40 ${
              highlight ? "border-amber-300 bg-amber-50/30" : "border-slate-200"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-semibold text-slate-600">{title}</p>
              <span
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  highlight ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-navy"
                }`}
              >
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {loading ? "…" : value}
            </p>
            <p className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>{helper}</span>
              <ArrowRight
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-navy"
              />
            </p>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        {/* Recent Activity */}
        <section
          aria-labelledby="admin-recent-activity-title"
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Activity aria-hidden="true" className="h-5 w-5 text-navy" />
              <h2
                id="admin-recent-activity-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Recent Activity
              </h2>
            </div>
            {data.capabilities.includes("audit.history.read") && (
              <Link
                to="/admin/audit"
                className="inline-flex items-center gap-1 text-sm font-semibold text-navy hover:underline"
              >
                View all audit history
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Latest recorded operational events. Audit labels do not imply reward approval or
            payment.
          </p>

          {loading ? (
            <p role="status" className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              Loading recent activity…
            </p>
          ) : activity === null ? (
            <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              Recent activity is currently unavailable.
            </p>
          ) : activity.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
              <p className="text-sm font-semibold text-slate-800">
                No recent operational activity yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                New referral submissions, reviews, verifications, and reward decisions will appear
                here.
              </p>
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="admin-recent-activity-title"
              className="admin-table-region mt-4 rounded-xl border border-slate-200"
            >
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr className="border-b border-slate-200">
                    <th scope="col" className="px-4 py-3">
                      Timestamp (UTC)
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Activity
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Record
                    </th>
                    <th scope="col" className="px-4 py-3">
                      State
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {activity.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                        <time dateTime={row.timestamp}>
                          {row.timestamp
                            .replace("T", " ")
                            .replace(/\.\d+Z$/, " UTC")
                            .replace("Z", " UTC")}
                        </time>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{row.status}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{row.title}</td>
                      <td className="px-4 py-3">
                        <AdminStatusBadge status="recorded" label="Recorded" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Pending Work & Quick Navigation */}
        <section
          aria-labelledby="admin-pending-work-title"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
        >
          <h2
            id="admin-pending-work-title"
            className="font-display text-lg font-bold text-slate-900"
          >
            Operational Queues
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Jump directly into active review and verification workflows.
          </p>
          {quickActions.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">
              No operational queues are assigned to your account.
            </p>
          ) : (
            <ul className="mt-4 grid gap-2.5">
              {quickActions.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 transition-colors hover:border-navy/40 hover:bg-slate-50"
                    >
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-navy">
                        <Icon aria-hidden="true" className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                          {item.detail}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
