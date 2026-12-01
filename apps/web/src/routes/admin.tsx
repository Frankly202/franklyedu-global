import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminQueueLoading } from "@/components/admin/AdminReadQueue";
import { getAdminShellSession } from "@/lib/admin-read.functions";
import { isLiveAdminDatabase, isStagingPreviewMock } from "@/lib/admin-reads";
import { getAdminWorkspaceMode } from "@/lib/admin-preview";
import { pageMeta } from "@/lib/seo";
import { brand } from "@/data/site";

export const Route = createFileRoute("/admin")({
  loader: async () => {
    const result = await getAdminShellSession();
    if (result.session === "disabled") throw redirect({ to: "/admin/login" });
    if (
      (isLiveAdminDatabase(result.source) || isStagingPreviewMock(result.source)) &&
      result.session === "signed-out"
    ) {
      throw redirect({ to: "/admin/login" });
    }
    if (result.session === "unavailable") {
      throw new Error("Administrator session is unavailable.");
    }
    const mode =
      result.source === "production-database"
        ? "production"
        : result.source === "staging-database" || result.source === "staging-preview-mock"
          ? "staging"
          : getAdminWorkspaceMode(import.meta.env.DEV);
    if (mode === "disabled") throw redirect({ to: "/admin/login" });
    return {
      mode,
      capabilities: result.capabilities,
      source: result.source,
      authenticated: result.authenticated,
    };
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 150,
  pendingComponent: AdminQueueLoading,
  errorComponent: AdminRouteError,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta(
      "Admin Workspace",
      "FranklyEdu Referral Programme administrator operations workspace.",
      {
        noindex: true,
      },
    ),
  component: AdminLayout,
});

function AdminLayout() {
  const { capabilities, source, authenticated } = Route.useLoaderData();
  return (
    <AdminShell capabilities={capabilities} source={source} authenticated={authenticated}>
      <Outlet />
    </AdminShell>
  );
}

function AdminRouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
      <section
        role="alert"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <img
          src={brand.markImage}
          alt={brand.name}
          width={brand.markWidth}
          height={brand.markHeight}
          className="h-12 w-auto"
        />
        <h1 className="mt-5 font-display text-2xl font-bold text-slate-900">
          Admin workspace unavailable
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          The workspace could not be loaded safely. No records are displayed. Retry, or return to
          administrator sign-in.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              void router.invalidate();
              reset();
            }}
          >
            Retry workspace
          </button>
          <Link to="/admin/login" className="btn border border-slate-300 bg-white text-slate-700">
            Administrator sign-in
          </Link>
        </div>
      </section>
    </main>
  );
}
