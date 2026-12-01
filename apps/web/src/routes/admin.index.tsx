import { createFileRoute, redirect, useRouterState } from "@tanstack/react-router";
import { AdminOverview } from "@/components/admin/AdminOverview";
import { AdminQueueLoading } from "@/components/admin/AdminReadQueue";
import { getAdminOverviewWorkspace } from "@/lib/admin-read.functions";
import {
  isLiveAdminDatabase,
  isStagingPreviewMock,
  parseAdminReadSearch,
  type AdminArea,
} from "@/lib/admin-reads";

export interface AdminIndexSearch {
  view?: AdminArea;
  filter?: string;
  cursor?: string;
  limit?: number;
  invalid?: boolean;
}

export const Route = createFileRoute("/admin/")({
  validateSearch: (search: Record<string, unknown>): AdminIndexSearch => {
    const view = search["view"];
    if (view === "referrals" || view === "duplicates" || view === "rewards" || view === "audit") {
      const parsed = parseAdminReadSearch(search);
      return {
        view: parsed.view,
        ...(parsed.filter ? { filter: parsed.filter } : {}),
        ...(parsed.cursor ? { cursor: parsed.cursor } : {}),
        ...(parsed.limit !== 5 ? { limit: parsed.limit } : {}),
        ...(parsed.invalid ? { invalid: true } : {}),
      };
    }
    return {};
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    if (deps.view) {
      const target =
        deps.view === "referrals"
          ? "/admin/referrals"
          : deps.view === "duplicates"
            ? "/admin/duplicates"
            : deps.view === "rewards"
              ? "/admin/rewards"
              : "/admin/audit";
      throw redirect({
        to: target,
        search: {
          ...(deps.filter ? { filter: deps.filter } : {}),
          ...(deps.cursor ? { cursor: deps.cursor } : {}),
          ...(deps.limit && deps.limit !== 5 ? { limit: deps.limit } : {}),
          ...(deps.invalid ? { invalid: true } : {}),
        },
      });
    }
    const res = await getAdminOverviewWorkspace();
    if (res.session === "disabled") throw redirect({ to: "/admin/login" });
    if (
      (isLiveAdminDatabase(res.source) || isStagingPreviewMock(res.source)) &&
      res.session === "signed-out"
    ) {
      throw redirect({ to: "/admin/login" });
    }
    if (res.session === "unavailable") {
      throw new Error("Administrator session is unavailable.");
    }
    return res;
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 150,
  pendingComponent: AdminQueueLoading,
  component: AdminOverviewPage,
});

function AdminOverviewPage() {
  const res = Route.useLoaderData();
  const loading = useRouterState({
    select: (state) => state.isLoading || state.matches.some((match) => Boolean(match.isFetching)),
  });
  return (
    <AdminOverview
      data={{
        search: { view: "referrals", filter: "", cursor: "", limit: 5, invalid: false },
        capabilities: res.capabilities,
        result: { status: "ready", rows: [], nextCursor: null },
        source: res.source,
        overview: res.overview,
        activity: res.activity,
      }}
      loading={loading}
    />
  );
}
