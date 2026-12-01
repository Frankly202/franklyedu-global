import { createFileRoute } from "@tanstack/react-router";
import { ReferralRegistration } from "@/components/site/ReferralRegistration";
import { pageMeta } from "@/lib/seo";
import { getReferralAuthState } from "@/lib/referral-auth.functions";

export const Route = createFileRoute("/signup")({
  loader: () => getReferralAuthState(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta(
      "Referral Programme Registration",
      "Create a FranklyEdu Global Student Referral Programme participant account.",
      { path: "/signup", noindex: true },
    ),
  component: SignupPage,
});

function SignupPage() {
  const initialAuthState = Route.useLoaderData();
  return <ReferralRegistration initialAuthState={initialAuthState} />;
}
