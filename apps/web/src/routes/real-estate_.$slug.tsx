import { createFileRoute, redirect } from "@tanstack/react-router";
import { externalServices } from "@/data/site";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/real-estate_/$slug")({
  beforeLoad: () => {
    if (externalServices.realEstateUrl) {
      throw redirect({ href: externalServices.realEstateUrl, replace: true });
    }
    throw redirect({ to: "/about", hash: "contact", replace: true });
  },
  head: ({ params }) =>
    pageMeta("Real Estate", "Contact FranklyEdu Global for real estate enquiries.", {
      path: `/real-estate/${params.slug}`,
      noindex: true,
    }),
});
