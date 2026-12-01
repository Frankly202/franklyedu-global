import { createContext, useContext } from "react";
import { useTranslations } from "@/data/translations";
import type {
  ParticipantDashboard,
  ParticipantDashboardReferralStatus,
} from "@/lib/referral-auth.server";

export type ParticipantBadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

export type ParticipantWorkspaceState =
  | ParticipantDashboard
  | "signed-in"
  | "signed-out"
  | "registration-required"
  | "unavailable"
  | "loading";

export interface ParticipantWorkspaceContextValue {
  state: ParticipantWorkspaceState;
  overview: ParticipantDashboard | null;
  onRetry?: (() => void) | undefined;
  onLogout?: (() => void) | undefined;
  logoutError: boolean;
  isLoggingOut: boolean;
}

export const ParticipantWorkspaceContext = createContext<ParticipantWorkspaceContextValue | null>(
  null,
);

export function useParticipantWorkspace(): ParticipantWorkspaceContextValue {
  const ctx = useContext(ParticipantWorkspaceContext);
  if (!ctx) {
    throw new Error("useParticipantWorkspace must be used within ParticipantWorkspaceProvider.");
  }
  return ctx;
}

export function isOverviewConsistent(overview: ParticipantDashboard): boolean {
  return (
    overview.enrolledReferrals <= overview.totalReferrals &&
    overview.referrals.length <= overview.totalReferrals &&
    overview.rewards.length <= overview.totalReferrals
  );
}

export function referralStatusTone(status: string): ParticipantBadgeTone {
  switch (status) {
    case "enrolled":
      return "success";
    case "contacted":
    case "application_in_progress":
      return "info";
    case "submitted":
      return "warning";
    case "not_eligible":
    case "withdrawn":
      return "danger";
    default:
      return "neutral";
  }
}

export function rewardDecisionTone(decision: string): ParticipantBadgeTone {
  switch (decision) {
    case "qualified":
      return "success";
    case "pending":
      return "warning";
    case "ineligible":
      return "danger";
    default:
      return "neutral";
  }
}

export function rewardApprovalTone(approvalStatus?: string): ParticipantBadgeTone {
  switch (approvalStatus) {
    case "approved":
      return "success";
    case "pending":
      return "warning";
    case "rejected":
      return "danger";
    default:
      return "neutral";
  }
}

export function useParticipantFormatters() {
  const { referral, locale } = useTranslations();
  const dateLocale = { en: "en-GB", tr: "tr-TR", fr: "fr-FR", sw: "sw-KE" }[locale];

  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(dateLocale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(value));

  const formatActivityDate = (value: string) => {
    const date = new Date(value);
    const formattedDate = new Intl.DateTimeFormat(dateLocale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(date);
    const formattedTime = new Intl.DateTimeFormat(dateLocale, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    }).format(date);
    return `${formattedDate}, ${formattedTime}`;
  };

  const formatCurrency = (amount: number, currency: string) =>
    new Intl.NumberFormat(dateLocale, {
      style: "currency",
      currency,
    }).format(amount);

  const referralStatusLabel = (status: ParticipantDashboardReferralStatus) =>
    referral.participant.referralStatuses[
      status === "application_in_progress"
        ? "applicationInProgress"
        : status === "not_eligible"
          ? "notEligible"
          : status
    ];

  return { formatDate, formatActivityDate, formatCurrency, referralStatusLabel };
}
