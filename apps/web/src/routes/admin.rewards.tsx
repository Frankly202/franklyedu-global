import { createFileRoute, Link, redirect, useRouterState } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { AdminQueueLoading, AdminReadQueue } from "@/components/admin/AdminReadQueue";
import { getAdminQueueWorkspace } from "@/lib/admin-read.functions";
import {
  isLiveAdminDatabase,
  isStagingPreviewMock,
  parseAdminQueueSearch,
  validateAdminQueueRouteSearch,
} from "@/lib/admin-reads";

export const Route = createFileRoute("/admin/rewards")({
  validateSearch: (search: Record<string, unknown>) =>
    validateAdminQueueRouteSearch("rewards", search),
  loaderDeps: ({ search }) => parseAdminQueueSearch("rewards", search),
  loader: async ({ deps }) => {
    const res = await getAdminQueueWorkspace({ data: deps });
    if (res.session === "disabled") throw redirect({ to: "/admin/login" });
    if (
      (isLiveAdminDatabase(res.data.source) || isStagingPreviewMock(res.data.source)) &&
      res.session === "signed-out"
    ) {
      throw redirect({ to: "/admin/login" });
    }
    if (res.session === "unavailable") throw new Error("Administrator session is unavailable.");
    return res.data;
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 150,
  pendingComponent: AdminQueueLoading,
  component: AdminRewardsPage,
});

function AdminRewardsPage() {
  const data = Route.useLoaderData();
  const loading = useRouterState({
    select: (state) => state.isLoading || state.matches.some((match) => Boolean(match.isFetching)),
  });
  const canDecide =
    isLiveAdminDatabase(data.source) && data.capabilities.includes("rewards.qualification.decide");

  return (
    <div className="space-y-5">
      {canDecide && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm shadow-xs">
          <p className="text-slate-600">
            To record a new eligibility or approval decision for a confirmed referral, open the
            referral record in <strong className="text-slate-900">Referrals</strong> or{" "}
            <strong className="text-slate-900">Verifications</strong>.
          </p>
          <Link
            to="/admin/referrals"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-navy hover:bg-slate-100"
          >
            Go to Referrals
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
      <AdminReadQueue
        data={data}
        loading={loading}
        sectionMode="rewards"
        routeTo="/admin/rewards"
        standaloneHeading
      />
    </div>
  );
}
