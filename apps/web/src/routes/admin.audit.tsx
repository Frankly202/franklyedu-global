import { createFileRoute, redirect, useRouterState } from "@tanstack/react-router";
import { AdminQueueLoading, AdminReadQueue } from "@/components/admin/AdminReadQueue";
import { getAdminQueueWorkspace } from "@/lib/admin-read.functions";
import {
  isLiveAdminDatabase,
  isStagingPreviewMock,
  parseAdminQueueSearch,
  validateAdminQueueRouteSearch,
} from "@/lib/admin-reads";

export const Route = createFileRoute("/admin/audit")({
  validateSearch: (search: Record<string, unknown>) =>
    validateAdminQueueRouteSearch("audit", search),
  loaderDeps: ({ search }) => parseAdminQueueSearch("audit", search),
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
  component: AdminAuditPage,
});

function AdminAuditPage() {
  const data = Route.useLoaderData();
  const loading = useRouterState({
    select: (state) => state.isLoading || state.matches.some((match) => Boolean(match.isFetching)),
  });
  return (
    <AdminReadQueue
      data={data}
      loading={loading}
      sectionMode="audit"
      routeTo="/admin/audit"
      standaloneHeading
    />
  );
}
