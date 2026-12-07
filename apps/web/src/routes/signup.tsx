import { createFileRoute } from "@tanstack/react-router";
import { ReferralRegistration } from "@/components/site/ReferralRegistration";
import { sanitizeAuthRedirectPath } from "@/lib/auth-redirect";
import { pageMeta } from "@/lib/seo";
import { getReferralAuthState } from "@/lib/referral-auth.functions";

export const Route = createFileRoute("/signup")({
  validateSearch: (search: Record<string, unknown>): { next?: string } => {
    const safeNext = sanitizeAuthRedirectPath(search["next"]);
    return safeNext ? { next: safeNext } : {};
  },
  loader: () => getReferralAuthState(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta(
      "Create Student Account",
      "Create a FranklyEdu Global account to submit university applications and optionally join the Student Referral Programme.",
      { path: "/signup", noindex: true },
    ),
  component: SignupPage,
});

function SignupPage() {
  const initialAuthState = Route.useLoaderData();
  const { next } = Route.useSearch();
  return <ReferralRegistration initialAuthState={initialAuthState} nextPath={next} />;
}
