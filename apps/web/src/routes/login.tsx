import { createFileRoute } from "@tanstack/react-router";
import { ReferralLogin } from "@/components/site/ReferralLogin";
import { pageMeta } from "@/lib/seo";
import { getReferralAuthState } from "@/lib/referral-auth.functions";

export const Route = createFileRoute("/login")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { confirmed?: boolean; linkStatus?: "expired" | "invalid" } => {
    const out: { confirmed?: boolean; linkStatus?: "expired" | "invalid" } = {};
    if (search["confirmed"] === "1" || search["confirmed"] === 1 || search["confirmed"] === true) {
      out.confirmed = true;
    }
    if (search["linkStatus"] === "expired" || search["error_code"] === "otp_expired") {
      out.linkStatus = "expired";
    } else if (search["linkStatus"] === "invalid" || search["error"]) {
      out.linkStatus = "invalid";
    }
    return out;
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
  const { confirmed, linkStatus } = Route.useSearch();
  return (
    <ReferralLogin
      initialState={initialState}
      emailConfirmed={Boolean(confirmed)}
      linkStatus={linkStatus}
    />
  );
}
