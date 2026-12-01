import { createFileRoute } from "@tanstack/react-router";
import { ReferralLogin } from "@/components/site/ReferralLogin";
import { pageMeta } from "@/lib/seo";
import { getReferralAuthState } from "@/lib/referral-auth.functions";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { confirmed?: boolean } => {
    if (search["confirmed"] === "1" || search["confirmed"] === 1 || search["confirmed"] === true) {
      return { confirmed: true };
    }
    return {};
  },
  loader: () => getReferralAuthState(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta(
      "Referral Programme Login",
      "Sign in to your FranklyEdu Global Student Referral Programme participant account.",
      { path: "/login", noindex: true },
    ),
  component: LoginPage,
});

function LoginPage() {
  const initialState = Route.useLoaderData();
  const { confirmed } = Route.useSearch();
  return <ReferralLogin initialState={initialState} emailConfirmed={Boolean(confirmed)} />;
}
