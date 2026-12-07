import { createFileRoute, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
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
  staleTime: 0,
  gcTime: 0,
  preload: false,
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
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logOutReferral();
    } finally {
      setSigningOut(false);
      await navigate({ to: "/login", replace: true });
    }
  };

  if (data.status !== "ready") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="card-light rounded-2xl border border-border p-6">
          <h1 className="text-xl font-bold text-navy">Student Portal temporarily unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Please refresh the page or try again in a moment.
          </p>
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
