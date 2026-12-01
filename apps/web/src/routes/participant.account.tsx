import { createFileRoute } from "@tanstack/react-router";
import { ParticipantAccountContent } from "@/components/participant/ParticipantAccountContent";
import {
  ParticipantPageSkeleton,
  ParticipantUnavailableCard,
} from "@/components/participant/ParticipantShell";
import { useParticipantWorkspace } from "@/lib/participant-workspace";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/participant/account")({
  head: () =>
    pageMeta("Account & Privacy", "Manage your participant referral link, security, and privacy.", {
      noindex: true,
    }),
  component: ParticipantAccountPage,
});

function ParticipantAccountPage() {
  const { state, overview, onRetry, onLogout, isLoggingOut } = useParticipantWorkspace();
  if (state === "loading") return <ParticipantPageSkeleton />;
  if (!overview) {
    return <ParticipantUnavailableCard onRetry={onRetry} signedOut={state === "signed-out"} />;
  }
  return (
    <ParticipantAccountContent
      overview={overview}
      onLogout={onLogout}
      isLoggingOut={isLoggingOut}
    />
  );
}
