import type {
  ParticipantDashboard,
  ParticipantDashboardReferralStatus,
  ParticipantDashboardReward,
} from "./referral-auth.server";

type ParticipantActivity =
  | {
      kind: "referral";
      date: string;
      reference: string;
      status: ParticipantDashboardReferralStatus;
    }
  | {
      kind: "reward-created" | "reward-reviewed" | "reward-paid";
      date: string;
      reference: string;
      status: ParticipantDashboardReward["decision"];
    };

export function getParticipantActivity(dashboard: ParticipantDashboard): ParticipantActivity[] {
  const activity: ParticipantActivity[] = dashboard.referrals.map((referral) => ({
    kind: "referral",
    date: referral.createdAt,
    reference: referral.reference,
    status: referral.status,
  }));
  for (const reward of dashboard.rewards) {
    activity.push({
      kind: "reward-created",
      date: reward.createdAt,
      reference: reward.reference,
      status: reward.decision,
    });
    if (reward.reviewedAt) {
      activity.push({
        kind: "reward-reviewed",
        date: reward.reviewedAt,
        reference: reward.reference,
        status: reward.decision,
      });
    }
    if (reward.payment) {
      activity.push({
        kind: "reward-paid",
        date: reward.payment.paidAt,
        reference: reward.reference,
        status: reward.decision,
      });
    }
  }
  return activity
    .sort(
      (a, b) =>
        Date.parse(b.date) - Date.parse(a.date) ||
        a.reference.localeCompare(b.reference) ||
        a.kind.localeCompare(b.kind),
    )
    .slice(0, 5);
}
