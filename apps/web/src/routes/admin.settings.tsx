import { createFileRoute, redirect, useRouterState } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { AdminSettings } from "@/components/admin/AdminSettings";
import { AdminQueueLoading } from "@/components/admin/AdminReadQueue";
import { getAdminSettingsWorkspace } from "@/lib/admin-read.functions";
import { isLiveAdminDatabase, isStagingPreviewMock } from "@/lib/admin-reads";

export const Route = createFileRoute("/admin/settings")({
  loader: async () => {
    const res = await getAdminSettingsWorkspace();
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
  component: AdminSettingsPage,
});

function AdminSettingsPage() {
  const res = Route.useLoaderData();
  const loading = useRouterState({
    select: (state) => state.isLoading || state.matches.some((match) => Boolean(match.isFetching)),
  });
  const canReadSettings =
    res.capabilities.includes("settings.student_reward.read") ||
    res.capabilities.includes("settings.partner_commission.read");

  if (!canReadSettings) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-start gap-4">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
            <ShieldAlert aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Programme Settings</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
              Your current administrator permissions do not include programme configuration access.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <AdminSettings
      data={{
        search: { view: "referrals", filter: "", cursor: "", limit: 5, invalid: false },
        capabilities: res.capabilities,
        result: { status: "ready", rows: [], nextCursor: null },
        source: res.source,
        settings: res.settings,
      }}
      loading={loading}
      standaloneHeading
    />
  );
}
