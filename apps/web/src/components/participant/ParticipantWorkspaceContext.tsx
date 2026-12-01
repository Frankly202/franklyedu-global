import type { ReactNode } from "react";
import {
  ParticipantWorkspaceContext,
  type ParticipantWorkspaceContextValue,
} from "@/lib/participant-workspace";

export function ParticipantWorkspaceProvider({
  value,
  children,
}: {
  value: ParticipantWorkspaceContextValue;
  children: ReactNode;
}) {
  return (
    <ParticipantWorkspaceContext.Provider value={value}>
      {children}
    </ParticipantWorkspaceContext.Provider>
  );
}
