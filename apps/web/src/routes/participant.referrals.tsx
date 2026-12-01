import { createFileRoute } from "@tanstack/react-router";
import { ParticipantReferralsContent } from "@/components/participant/ParticipantReferralsContent";
import {
  ParticipantPageSkeleton,
  ParticipantUnavailableCard,
} from "@/components/participant/ParticipantShell";
import { useParticipantWorkspace } from "@/lib/participant-workspace";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/participant/referrals")({
  head: () =>
    pageMeta("My Referrals", "View and track your submitted student referrals.", {
      noindex: true,
    }),
  component: ParticipantReferralsPage,
});

function ParticipantReferralsPage() {
  const { state, overview, onRetry } = useParticipantWorkspace();
  if (state === "loading") return <ParticipantPageSkeleton />;
  if (!overview) {
    return <ParticipantUnavailableCard onRetry={onRetry} signedOut={state === "signed-out"} />;
  }
  return <ParticipantReferralsContent overview={overview} />;
}
