import { createFileRoute } from "@tanstack/react-router";
import { ParticipantOverviewContent } from "@/components/participant/ParticipantOverviewContent";
import {
  ParticipantPageSkeleton,
  ParticipantUnavailableCard,
} from "@/components/participant/ParticipantShell";
import { useParticipantWorkspace } from "@/lib/participant-workspace";

export const Route = createFileRoute("/participant/")({
  component: ParticipantIndexPage,
});

function ParticipantIndexPage() {
  const { state, overview, onRetry } = useParticipantWorkspace();
  if (state === "loading") return <ParticipantPageSkeleton />;
  if (!overview) {
    return <ParticipantUnavailableCard onRetry={onRetry} signedOut={state === "signed-out"} />;
  }
  return <ParticipantOverviewContent overview={overview} />;
}
