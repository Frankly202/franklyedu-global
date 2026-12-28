import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/services")({
  beforeLoad: () => {
    throw redirect({ to: "/about", hash: "contact", replace: true });
  },
  head: () =>
    pageMeta("Services", "Contact FranklyEdu Global about our services.", {
      path: "/services",
      noindex: true,
    }),
});
