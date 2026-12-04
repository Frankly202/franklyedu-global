import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/accommodation")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
  head: () =>
    pageMeta("Accommodation", "Frankedu Global study and support services.", {
      path: "/accommodation",
      noindex: true,
    }),
});
