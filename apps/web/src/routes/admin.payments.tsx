import { createFileRoute, Link, redirect, useRouterState } from "@tanstack/react-router";
import { ArrowRight, Trophy, Wallet } from "lucide-react";
import { AdminQueueLoading, AdminReadQueue } from "@/components/admin/AdminReadQueue";
import { getAdminOverviewWorkspace, getAdminQueueWorkspace } from "@/lib/admin-read.functions";
import {
  isLiveAdminDatabase,
  isStagingPreviewMock,
  parseAdminQueueSearch,
  validateAdminQueueRouteSearch,
} from "@/lib/admin-reads";

function formatAmount(amount: string, currency: string) {
  const separator = amount.indexOf(".");
  if (separator < 0) return `${currency} ${amount}`;
  const whole = amount.slice(0, separator).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${currency === "EUR" ? "€" : `${currency} `}${whole}${amount.slice(separator)}`;
}

export const Route = createFileRoute("/admin/payments")({
  validateSearch: (search: Record<string, unknown>) =>
    validateAdminQueueRouteSearch("rewards", search),
  loaderDeps: ({ search }) => parseAdminQueueSearch("rewards", search),
  loader: async ({ deps }) => {
    const [queueRes, overviewRes] = await Promise.all([
      getAdminQueueWorkspace({ data: deps }),
      getAdminOverviewWorkspace(),
    ]);
    if (queueRes.session === "disabled") throw redirect({ to: "/admin/login" });
    if (
      (isLiveAdminDatabase(queueRes.data.source) || isStagingPreviewMock(queueRes.data.source)) &&
      queueRes.session === "signed-out"
    ) {
      throw redirect({ to: "/admin/login" });
    }
    if (queueRes.session === "unavailable")
      throw new Error("Administrator session is unavailable.");
    return {
      data: queueRes.data,
      overview: overviewRes.overview,
    };
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 150,
  pendingComponent: AdminQueueLoading,
  component: AdminPaymentsPage,
});

function AdminPaymentsPage() {
  const { data, overview } = Route.useLoaderData();
  const loading = useRouterState({
    select: (state) => state.isLoading || state.matches.some((match) => Boolean(match.isFetching)),
  });
  const overviewData = !loading && overview?.status === "ready" ? overview.data : null;
  const totals = overviewData?.paidTotals ?? null;
  const paidLabel =
    totals === null
      ? "Unavailable"
      : totals.length
        ? totals.map(({ amount, currency }) => formatAmount(amount, currency)).join(" · ")
        : "€0.00";
  const canRecord =
    isLiveAdminDatabase(data.source) && data.capabilities.includes("payments.record.create");

  return (
    <div className="space-y-6">
      <section aria-label="Payment summary" className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <p className="text-sm font-semibold text-slate-600">Total Rewards Paid</p>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900">
              {loading ? "…" : paidLabel}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {totals && totals.length === 0
                ? "No offline reward transfers recorded yet."
                : "Total recorded completed offline transfers."}
            </p>
          </div>
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-navy">
            <Trophy aria-hidden="true" className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <p className="text-sm font-semibold text-slate-600">Approved &amp; Unpaid Rewards</p>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900">
              {loading
                ? "…"
                : typeof overviewData?.approvedUnpaidRewards === "number"
                  ? String(overviewData.approvedUnpaidRewards)
                  : "Unavailable"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Approved student rewards awaiting offline payment recording.
            </p>
          </div>
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-navy">
            <Wallet aria-hidden="true" className="h-5 w-5" />
          </span>
        </div>
      </section>

      {canRecord && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm shadow-xs">
          <p className="text-slate-600">
            To record a completed offline transfer for an approved reward, open the corresponding
            referral in <strong className="text-slate-900">Referrals</strong> and complete the
            confirmed offline payment form.
          </p>
          <Link
            to="/admin/referrals"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-navy hover:bg-slate-100"
          >
            Open Referrals
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <AdminReadQueue
        data={data}
        loading={loading}
        sectionMode="payments"
        routeTo="/admin/payments"
        standaloneHeading
      />
    </div>
  );
}
