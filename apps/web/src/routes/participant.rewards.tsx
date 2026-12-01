import { createFileRoute } from "@tanstack/react-router";
import { ParticipantRewardsContent } from "@/components/participant/ParticipantRewardsContent";
import {
  ParticipantPageSkeleton,
  ParticipantUnavailableCard,
} from "@/components/participant/ParticipantShell";
import { useParticipantWorkspace } from "@/lib/participant-workspace";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/participant/rewards")({
  head: () =>
    pageMeta("Rewards", "View your referral reward qualifications and payment status.", {
      noindex: true,
    }),
  component: ParticipantRewardsPage,
});

function ParticipantRewardsPage() {
  const { state, overview, onRetry } = useParticipantWorkspace();
  if (state === "loading") return <ParticipantPageSkeleton />;
  if (!overview) {
    return <ParticipantUnavailableCard onRetry={onRetry} signedOut={state === "signed-out"} />;
  }
  return <ParticipantRewardsContent overview={overview} />;
}
