import {
  createFileRoute,
  redirect,
  useRouterState,
  useRouter,
  Link,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { AdminQueueLoading } from "@/components/admin/AdminReadQueue";
import { getAdminReadWorkspace } from "@/lib/admin-read.functions";
import { isLiveAdminDatabase, parseAdminReadSearch } from "@/lib/admin-reads";
import { getAdminWorkspaceMode } from "@/lib/admin-preview";
import { pageMeta } from "@/lib/seo";
import { brand } from "@/data/site";

export const Route = createFileRoute("/admin")({
  validateSearch: parseAdminReadSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const { session, data } = await getAdminReadWorkspace({ data: deps });
    if (session === "disabled") throw redirect({ to: "/admin/login" });
    if (isLiveAdminDatabase(data.source) && session === "signed-out")
      throw redirect({ to: "/admin/login" });
    if (session === "unavailable") throw new Error("Administrator session is unavailable.");
    const mode =
      data.source === "production-database"
        ? "production"
        : data.source === "staging-database"
          ? "staging"
          : getAdminWorkspaceMode(import.meta.env.DEV);
    if (mode === "disabled") throw redirect({ to: "/admin/login" });
    return { mode, data, authenticated: session === "signed-in" };
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 150,
  pendingComponent: AdminQueueLoading,
  errorComponent: AdminRouteError,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta("Admin workspace", "FranklyEdu administrator operations workspace.", {
      noindex: true,
    }),
  component: AdminPage,
});

function AdminPage() {
  const { mode, data, authenticated } = Route.useLoaderData();
  const loading = useRouterState({
    select: (state) => state.isLoading || state.matches.some((match) => Boolean(match.isFetching)),
  });
  return <AdminWorkspace mode={mode} data={data} loading={loading} authenticated={authenticated} />;
}

function AdminRouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="grid min-h-screen place-items-center bg-muted p-5">
      <section
        role="alert"
        className="w-full max-w-lg rounded-3xl border border-border bg-white p-6 shadow-panel sm:p-10"
      >
        <img
          src={brand.markImage}
          alt={brand.name}
          width={brand.markWidth}
          height={brand.markHeight}
          className="h-14 w-auto"
        />
        <h1 className="mt-6 text-2xl font-semibold text-navy">Admin workspace unavailable</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The workspace could not be loaded safely. No records are displayed. Retry, or return to
          administrator sign-in information.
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
          <Link to="/admin/login" className="btn border border-border text-navy">
            Admin sign-in information
          </Link>
        </div>
      </section>
    </main>
  );
}
