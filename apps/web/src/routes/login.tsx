import { createFileRoute } from "@tanstack/react-router";
import { ReferralLogin } from "@/components/site/ReferralLogin";
import { sanitizeAuthRedirectPath } from "@/lib/auth-redirect";
import { pageMeta } from "@/lib/seo";
import { getReferralAuthState } from "@/lib/referral-auth.functions";

export const Route = createFileRoute("/login")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { confirmed?: boolean; linkStatus?: "expired" | "invalid"; next?: string } => {
    const out: { confirmed?: boolean; linkStatus?: "expired" | "invalid"; next?: string } = {};
    if (search["confirmed"] === "1" || search["confirmed"] === 1 || search["confirmed"] === true) {
      out.confirmed = true;
    }
    if (search["linkStatus"] === "expired" || search["error_code"] === "otp_expired") {
      out.linkStatus = "expired";
    } else if (search["linkStatus"] === "invalid" || search["error"]) {
      out.linkStatus = "invalid";
    }
    const safeNext = sanitizeAuthRedirectPath(search["next"]);
    if (safeNext) out.next = safeNext;
    return out;
  },
  loader: () => getReferralAuthState(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta(
      "Student Account Login",
      "Sign in to your FranklyEdu Global account to manage university applications and referrals.",
      { path: "/login", noindex: true },
    ),
  component: LoginPage,
});

function LoginPage() {
  const initialState = Route.useLoaderData();
  const { confirmed, linkStatus, next } = Route.useSearch();
  return (
    <ReferralLogin
      initialState={initialState}
      emailConfirmed={Boolean(confirmed)}
      linkStatus={linkStatus}
      nextPath={next}
    />
  );
}
