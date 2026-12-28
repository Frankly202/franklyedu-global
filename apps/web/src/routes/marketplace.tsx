import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/marketplace")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
  head: () =>
    pageMeta("Marketplace", "FranklyEdu Global study and support services.", {
      path: "/marketplace",
      noindex: true,
    }),
});
