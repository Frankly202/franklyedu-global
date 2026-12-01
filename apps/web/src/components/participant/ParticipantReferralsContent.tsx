import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Search, UserPlus } from "lucide-react";
import { useTranslations } from "@/data/translations";
import type {
  ParticipantDashboard,
  ParticipantDashboardReferralStatus,
} from "@/lib/referral-auth.server";
import {
  isOverviewConsistent,
  referralStatusTone,
  useParticipantFormatters,
} from "@/lib/participant-workspace";
import { ParticipantStatusBadge } from "./ParticipantStatusBadge";

const STATUS_FILTERS: readonly (ParticipantDashboardReferralStatus | "all")[] = [
  "all",
  "submitted",
  "contacted",
  "application_in_progress",
  "enrolled",
  "not_eligible",
  "withdrawn",
];

export function ParticipantReferralsContent({ overview }: { overview: ParticipantDashboard }) {
  const { referral } = useTranslations();
  const dashboard = referral.participant.dashboard;
  const { formatDate, referralStatusLabel } = useParticipantFormatters();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ParticipantDashboardReferralStatus | "all">(
    "all",
  );

  const countsConsistent = isOverviewConsistent(overview);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return overview.referrals.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!normalized) return true;
      return (
        item.reference.toLowerCase().includes(normalized) ||
        referralStatusLabel(item.status).toLowerCase().includes(normalized)
      );
    });
  }, [overview.referrals, query, statusFilter, referralStatusLabel]);

  return (
    <div className="space-y-5">
      {/* Toolbar: Search + Filter + Primary Action */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by referral reference..."
              aria-label="Search referrals by reference"
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:bg-white focus:outline-none"
            />
          </div>

          <Link
            to="/participant/refer"
            className="btn btn-primary min-h-10 gap-1.5 px-4 text-sm font-semibold"
          >
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            {referral.participant.submission.startCta}
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {STATUS_FILTERS.map((status) => {
            const active = statusFilter === status;
            const label = status === "all" ? "All" : referralStatusLabel(status);
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(status)}
                className={`min-h-8 rounded-full border px-3 text-xs font-semibold transition-colors ${
                  active
                    ? "border-navy bg-navy text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-navy"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {!countsConsistent && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
        >
          {dashboard.referralResultsNotice}
        </p>
      )}

      {/* Results */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        {overview.referrals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
            <h2 className="font-display text-base font-bold text-slate-900">
              {referral.participant.myReferralsTitle}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              {countsConsistent
                ? referral.participant.myReferralsEmpty
                : dashboard.referralResultsEmpty}
            </p>
            <Link
              to="/participant/refer"
              className="btn btn-primary mt-5 min-h-11 gap-2 px-5 text-sm"
            >
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              {referral.participant.submission.startCta}
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              No referrals match your current search or filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
              className="btn btn-outline-dark mt-4 min-h-10 px-4 text-xs"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Cards (< 1024px) */}
            <div className="grid gap-3 lg:hidden">
              {filtered.map((item) => (
                <article
                  key={item.reference}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-mono text-xs font-semibold text-slate-900 break-all">
                      {item.reference}
                    </p>
                    <ParticipantStatusBadge
                      label={referralStatusLabel(item.status)}
                      tone={referralStatusTone(item.status)}
                    />
                  </div>
                  <dl className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
                    <div>
                      <dt className="font-medium text-slate-500">
                        {referral.participant.referralDateLabel}
                      </dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                      </dd>
                    </div>
                    {item.admissionConfirmationStatus && (
                      <div>
                        <dt className="font-medium text-slate-500">
                          {referral.participant.referralAdmissionConfirmationLabel}
                        </dt>
                        <dd className="mt-0.5">
                          <ParticipantStatusBadge
                            label={
                              referral.participant.manualConfirmationStatuses[
                                item.admissionConfirmationStatus
                              ]
                            }
                            tone={
                              item.admissionConfirmationStatus === "confirmed"
                                ? "success"
                                : "neutral"
                            }
                          />
                        </dd>
                      </div>
                    )}
                    {item.registrationConfirmationStatus && (
                      <div>
                        <dt className="font-medium text-slate-500">
                          {referral.participant.referralRegistrationConfirmationLabel}
                        </dt>
                        <dd className="mt-0.5">
                          <ParticipantStatusBadge
                            label={
                              referral.participant.manualConfirmationStatuses[
                                item.registrationConfirmationStatus
                              ]
                            }
                            tone={
                              item.registrationConfirmationStatus === "confirmed"
                                ? "success"
                                : "neutral"
                            }
                          />
                        </dd>
                      </div>
                    )}
                  </dl>
                </article>
              ))}
            </div>

            {/* Desktop Table (>= 1024px) */}
            <div
              role="region"
              aria-label={referral.participant.myReferralsTitle}
              tabIndex={0}
              className="hidden overflow-x-auto rounded-xl border border-slate-200 lg:block"
            >
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.referralReferenceLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.referralDateLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.referralStatusLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.referralAdmissionConfirmationLabel}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {referral.participant.referralRegistrationConfirmationLabel}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => (
                    <tr key={item.reference} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {item.reference}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                      </td>
                      <td className="px-4 py-3">
                        <ParticipantStatusBadge
                          label={referralStatusLabel(item.status)}
                          tone={referralStatusTone(item.status)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        {item.admissionConfirmationStatus ? (
                          <ParticipantStatusBadge
                            label={
                              referral.participant.manualConfirmationStatuses[
                                item.admissionConfirmationStatus
                              ]
                            }
                            tone={
                              item.admissionConfirmationStatus === "confirmed"
                                ? "success"
                                : "neutral"
                            }
                          />
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {item.registrationConfirmationStatus ? (
                          <ParticipantStatusBadge
                            label={
                              referral.participant.manualConfirmationStatuses[
                                item.registrationConfirmationStatus
                              ]
                            }
                            tone={
                              item.registrationConfirmationStatus === "confirmed"
                                ? "success"
                                : "neutral"
                            }
                          />
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
