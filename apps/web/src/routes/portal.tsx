import { createFileRoute, Outlet, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { PortalShellSkeleton } from "@/components/portal/PortalSkeletons";
import { StudentPortalShell } from "@/components/portal/StudentPortalShell";
import { logOutReferral } from "@/lib/referral-auth.functions";
import { getStudentPortalShellData } from "@/lib/student-portal.functions";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/portal")({
  loader: async ({ location }) => {
    const state = await getStudentPortalShellData();
    if (state.status === "unauthenticated") {
      throw redirect({
        to: "/login",
        search: { next: location.pathname || "/portal" },
        statusCode: 307,
      });
    }
    return state;
  },
  staleTime: 15_000,
  gcTime: 60_000,
  preload: false,
  pendingMs: 120,
  pendingMinMs: 250,
  pendingComponent: PortalShellSkeleton,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta("Student Portal", "FranklyEdu Global Student Portal.", {
      path: "/portal",
      noindex: true,
    }),
  component: PortalLayoutRoute,
});

function PortalLayoutRoute() {
  const data = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logOutReferral();
      await queryClient.invalidateQueries({ queryKey: ["navbar-auth-state"] });
    } finally {
      setSigningOut(false);
      await navigate({ to: "/login", replace: true });
    }
  };

  if (data.status !== "ready") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div role="alert" className="card-light rounded-2xl border border-rose-200 bg-white p-6">
          <div className="flex items-start gap-3">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h1 className="text-xl font-bold text-navy">
                Student Portal temporarily unavailable
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                We could not connect to your account right now. Please try again in a moment.
              </p>
              <button
                type="button"
                disabled={retrying}
                onClick={async () => {
                  setRetrying(true);
                  try {
                    await router.invalidate();
                  } finally {
                    setRetrying(false);
                  }
                }}
                className="btn btn-primary mt-4 min-h-10 gap-2 px-4 text-sm font-semibold"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`}
                />
                <span>{retrying ? "Retrying..." : "Try again"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <StudentPortalShell
      email={data.email}
      fullName={data.profile?.fullName ?? null}
      onSignOut={() => void handleSignOut()}
      signingOut={signingOut}
    >
      <Outlet />
    </StudentPortalShell>
  );
}
