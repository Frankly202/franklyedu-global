import { createFileRoute, redirect, useRouterState } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { AdminPrivacyRequests } from "@/components/admin/AdminPrivacyRequests";
import { AdminQueueLoading } from "@/components/admin/AdminReadQueue";
import { getAdminShellSession } from "@/lib/admin-read.functions";
import { isLiveAdminDatabase, isStagingPreviewMock } from "@/lib/admin-reads";

export const Route = createFileRoute("/admin/privacy")({
  loader: async () => {
    const res = await getAdminShellSession();
    if (res.session === "disabled") throw redirect({ to: "/admin/login" });
    if (
      (isLiveAdminDatabase(res.source) || isStagingPreviewMock(res.source)) &&
      res.session === "signed-out"
    ) {
      throw redirect({ to: "/admin/login" });
    }
    if (res.session === "unavailable") throw new Error("Administrator session is unavailable.");
    return res;
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 150,
  pendingComponent: AdminQueueLoading,
  component: AdminPrivacyPage,
});

function AdminPrivacyPage() {
  const res = Route.useLoaderData();
  const loading = useRouterState({
    select: (state) => state.isLoading || state.matches.some((match) => Boolean(match.isFetching)),
  });
  const canRead =
    isLiveAdminDatabase(res.source) && res.capabilities.includes("privacy.requests.read");

  if (!canRead) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-start gap-4">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
            <ShieldAlert aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Privacy Requests</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
              Privacy request management is restricted to designated privacy administrators on a
              live database connection. Your current account does not hold privacy-register access.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
          Privacy Requests
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage data-subject access, correction, withdrawal, closure, and anonymization cases.
        </p>
      </div>
      <AdminPrivacyRequests
        data={{
          search: { view: "referrals", filter: "", cursor: "", limit: 5, invalid: false },
          capabilities: res.capabilities,
          result: { status: "ready", rows: [], nextCursor: null },
          source: res.source,
        }}
        loading={loading}
      />
    </div>
  );
}
