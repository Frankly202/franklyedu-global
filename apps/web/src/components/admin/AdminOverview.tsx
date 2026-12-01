import {
  Activity,
  CheckCircle2,
  Clock3,
  Globe2,
  GraduationCap,
  Handshake,
  Headphones,
  ShieldCheck,
  Star,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import {
  canManageProgramme,
  isLiveAdminDatabase,
  type AdminWorkspaceData,
} from "@/lib/admin-reads";

function formatAmount(amount: string, currency: string) {
  const separator = amount.indexOf(".");
  if (separator < 0) throw new Error("Invalid recorded payment amount.");
  const whole = amount.slice(0, separator).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${currency === "EUR" ? "€" : `${currency} `}${whole}${amount.slice(separator)}`;
}

export function AdminOverview({
  data,
  loading = false,
}: {
  data: AdminWorkspaceData;
  loading?: boolean;
}) {
  const overviewData = !loading && data.overview?.status === "ready" ? data.overview.data : null;
  const totals = overviewData?.paidTotals ?? null;
  const paid =
    totals === null
      ? "Not yet available"
      : totals.length
        ? totals.map(({ amount, currency }) => formatAmount(amount, currency)).join(" · ")
        : "No recorded payments";
  const cards = [
    {
      title: "Total Registered Referrers",
      icon: Users,
      value:
        typeof overviewData?.participantAccounts === "number"
          ? String(overviewData.participantAccounts)
          : undefined,
      explanation:
        typeof overviewData?.participantAccounts === "number"
          ? "Registered participant accounts, excluding administrators."
          : "Referrer inclusion rules need approval.",
    },
    {
      title: "Total Referred Students",
      icon: GraduationCap,
      value:
        typeof overviewData?.submittedReferrals === "number"
          ? String(overviewData.submittedReferrals)
          : undefined,
      explanation:
        typeof overviewData?.submittedReferrals === "number"
          ? "Total submitted referral records."
          : "Unique student identity cannot yet be verified.",
    },
    {
      title: "Pending Referrals",
      icon: Clock3,
      value:
        typeof overviewData?.referralsAwaitingReview === "number"
          ? String(overviewData.referralsAwaitingReview)
          : undefined,
      explanation:
        typeof overviewData?.referralsAwaitingReview === "number"
          ? "Submitted referrals awaiting review."
          : "Pending status mapping needs approval.",
    },
    {
      title: "Successful Registrations",
      icon: CheckCircle2,
      value:
        typeof overviewData?.confirmedRegistrations === "number"
          ? String(overviewData.confirmedRegistrations)
          : undefined,
      explanation:
        typeof overviewData?.confirmedRegistrations === "number"
          ? "Manually confirmed registrations directly with universities."
          : "Counting rules for confirmed registrations need approval.",
    },
    {
      title: "Total Rewards Paid",
      icon: Trophy,
      value: paid,
      explanation: "Recorded student reward payments, not transfers.",
    },
    {
      title: "Outstanding Rewards",
      icon: Wallet,
      value:
        typeof overviewData?.approvedUnpaidRewards === "number"
          ? String(overviewData.approvedUnpaidRewards)
          : undefined,
      explanation:
        typeof overviewData?.approvedUnpaidRewards === "number"
          ? "Approved rewards awaiting offline payment recording."
          : "Outstanding reward calculation needs approval.",
    },
  ];
  const activity = !loading && data.activity?.status === "ready" ? data.activity.rows : null;

  return (
    <>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(270px,1fr)]">
        <section
          className="min-w-0 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6"
          aria-labelledby="admin-dashboard-title"
        >
          <div className="flex items-center gap-3 text-blue-800">
            <Activity aria-hidden="true" className="h-8 w-8 shrink-0" />
            <h2
              id="admin-dashboard-title"
              className="font-display text-2xl font-bold text-navy sm:text-3xl"
            >
              Programme Dashboard
            </h2>
          </div>
          <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map(({ title, icon: Icon, explanation, value }) => (
              <article
                key={title}
                className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-4 text-center"
              >
                <Icon aria-hidden="true" className="mx-auto h-7 w-7 text-blue-700" />
                <h3 className="mt-2 text-sm font-bold text-navy">{title}</h3>
                <p className="mt-1 break-words font-display text-lg font-bold text-navy">
                  {value ?? "Not yet available"}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{explanation}</p>
              </article>
            ))}
          </div>
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-display text-xl font-bold text-navy">
              <Activity aria-hidden="true" className="h-6 w-6 text-blue-800" /> Recent activity
            </h3>
            {data.capabilities.includes("audit.history.read") && (
              <Link
                to="/admin"
                search={{ view: "audit", filter: "", cursor: "", limit: 5, invalid: false }}
                className="text-sm font-bold text-blue-700 underline-offset-4 hover:underline"
              >
                View all audit history →
              </Link>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Recent recorded audit events; event labels are not approval or payment status.
          </p>
          {activity === null ? (
            <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              Recent activity is not yet available.
            </p>
          ) : activity.length === 0 ? (
            <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              No recorded activity.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-slate-100 text-navy">
                  <tr>
                    <th className="p-3">Date &amp; time (UTC)</th>
                    <th className="p-3">Activity</th>
                    <th className="p-3">Event</th>
                    <th className="p-3">Record</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.map((row) => (
                    <tr key={row.id} className="border-t border-slate-200">
                      <td className="whitespace-nowrap p-3">
                        <time dateTime={row.timestamp}>
                          {row.timestamp.replace("T", " ").replace("Z", " UTC")}
                        </time>
                      </td>
                      <td className="p-3">{row.status}</td>
                      <td className="p-3">
                        <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-900">
                          Recorded
                        </span>
                      </td>
                      <td className="p-3">{row.title}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside className="grid content-start gap-5">
          <section className="rounded-2xl bg-blue-800 p-6 text-white shadow-sm">
            <h2 className="flex items-center gap-3 font-display text-xl font-bold">
              <ShieldCheck aria-hidden="true" className="h-8 w-8" /> Secure &amp; Transparent
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              {(isLiveAdminDatabase(data.source)
                ? [
                    "Administrator access is checked",
                    "Participant records remain owner-scoped",
                    "Activity is recorded",
                    canManageProgramme(data.capabilities)
                      ? data.source === "production-database"
                        ? "Authorized administrator decisions are enabled"
                        : data.source === "staging-database"
                          ? "Authorized staging decisions are enabled"
                          : "Authorized local decisions are enabled"
                      : "Read-only local workspace",
                  ]
                : [
                    "Synthetic administrator session",
                    "No participant records used",
                    "Synthetic preview activity",
                    "Read-only local workspace",
                  ]
              ).map((item) => (
                <li key={item} className="flex gap-2">
                  <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-300" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-3 font-display text-xl font-bold text-navy">
              <Star aria-hidden="true" className="h-7 w-7 text-amber-500" /> Referral process
            </h2>
            <ol className="mt-4 space-y-3 text-sm text-navy">
              {[
                "Submit a referral",
                "Details are reviewed",
                "Registration and eligibility are confirmed separately",
                "Approved rewards are recorded separately from payment",
              ].map((item, index) => (
                <li key={item} className="flex gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-blue-800 text-xs font-bold text-white">
                    {index + 1}
                  </span>
                  {item}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
      <section
        aria-label="Programme information"
        className="grid gap-4 rounded-2xl border border-blue-100 bg-blue-50 p-5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          {
            icon: Globe2,
            title: "Global opportunities",
            description: "Explore study destinations",
          },
          { icon: Handshake, title: "Trusted partner", description: "Supporting your journey" },
          { icon: Headphones, title: "Support", description: "Help when you need it" },
          {
            icon: TrendingUp,
            title: "A better future",
            description: "For students and communities",
          },
        ].map(({ icon: Icon, title, description }) => (
          <div key={title} className="flex items-center gap-3">
            <Icon aria-hidden="true" className="h-9 w-9 shrink-0 text-blue-800" />
            <div>
              <h2 className="font-bold text-blue-900">{title}</h2>
              <p className="text-sm text-navy">{description}</p>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
