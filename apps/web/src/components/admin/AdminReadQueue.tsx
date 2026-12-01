import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  MoreHorizontal,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { AdminDuplicateReview } from "./AdminDuplicateReview";
import { AdminReferralReview } from "./AdminReferralReview";
import { AdminAdmissionVerification } from "./AdminAdmissionVerification";
import { AdminRewardDecision } from "./AdminRewardDecision";
import { AdminStatusBadge } from "./AdminStatusBadge";
import {
  adminAreas,
  adminLabel,
  canManageProgramme,
  isLiveAdminDatabase,
  type AdminQueueRow,
  type AdminReadSearch,
  type AdminWorkspaceData,
} from "@/lib/admin-reads";

export type AdminQueueSectionMode =
  "referrals" | "duplicates" | "verifications" | "rewards" | "payments" | "audit";

export type AdminQueueRoutePath =
  | "/admin"
  | "/admin/referrals"
  | "/admin/duplicates"
  | "/admin/verifications"
  | "/admin/rewards"
  | "/admin/payments"
  | "/admin/audit";

const sectionMeta: Record<
  AdminQueueSectionMode,
  {
    title: string;
    description: string;
    emptyTitle: string;
    emptyDescription: string;
    searchPlaceholder: string;
  }
> = {
  referrals: {
    title: "Referrals",
    description: "Review submitted referrals, intake statuses, and review transitions.",
    emptyTitle: "No referrals yet",
    emptyDescription:
      "Submitted student referrals will appear here once participants begin referring.",
    searchPlaceholder: "Filter by reference or status…",
  },
  duplicates: {
    title: "Duplicate Review",
    description:
      "Inspect automatically flagged potential duplicates and record resolution outcomes.",
    emptyTitle: "No duplicate flags to review",
    emptyDescription: "Potential duplicate submissions flagged by the system will appear here.",
    searchPlaceholder: "Filter by reference or review ID…",
  },
  verifications: {
    title: "Admission & Registration Verification",
    description:
      "Confirm university admission and successful student registration manually before reward qualification.",
    emptyTitle: "No referrals awaiting verification",
    emptyDescription:
      "Referrals eligible for university admission and registration confirmation will appear here.",
    searchPlaceholder: "Filter by referral reference…",
  },
  rewards: {
    title: "Reward Qualifications",
    description:
      "Review student reward eligibility and approval status. Qualification decisions are separate from offline payment records.",
    emptyTitle: "No reward qualifications yet",
    emptyDescription:
      "Reward qualification records will appear here after confirmed registrations are evaluated.",
    searchPlaceholder: "Filter by referral reference or decision…",
  },
  payments: {
    title: "Payments",
    description:
      "Track offline student reward payment records. Recording a payment logs a completed external transfer.",
    emptyTitle: "No reward payments recorded yet",
    emptyDescription:
      "Approved rewards awaiting payment or with completed offline payment records will appear here.",
    searchPlaceholder: "Filter by referral reference…",
  },
  audit: {
    title: "Audit History",
    description:
      "Minimized, attributed programme audit trail across administrative and system events.",
    emptyTitle: "No audit events recorded yet",
    emptyDescription: "Recorded administrative and programme events will appear here.",
    searchPlaceholder: "Filter by event or entity…",
  },
};

export function AdminQueueLoading() {
  return (
    <section
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
    >
      <p className="font-semibold text-slate-900">Loading authorized records…</p>
      <p className="mt-1.5 text-sm text-slate-500">Checking access and refreshing this queue.</p>
      <div aria-hidden="true" className="mt-6 grid animate-pulse gap-3">
        {[1, 2, 3].map((key) => (
          <div key={key} className="h-14 rounded-xl bg-slate-100" />
        ))}
      </div>
    </section>
  );
}

const states = {
  expired: {
    title: "Admin session expired",
    text: "Records have been cleared. Sign in again through the administrator login page to continue.",
  },
  forbidden: {
    title: "Access not permitted",
    text: "Your current administrator permissions do not include this section. No records are displayed.",
  },
  unavailable: {
    title: "Records unavailable",
    text: "The session or read service is currently unavailable. No cached records are shown. Please try again later.",
  },
  invalid: {
    title: "This queue link is invalid",
    text: "The filter or page position is invalid or expired. Reset the queue to continue safely.",
  },
  error: {
    title: "Could not load this queue",
    text: "The request or response could not be verified. No records are displayed. Retry or reset the queue.",
  },
} as const;

export function AdminReadQueue({
  data,
  loading,
  sectionMode,
  routeTo = "/admin",
  standaloneHeading = false,
}: {
  data: AdminWorkspaceData;
  loading: boolean;
  sectionMode?: AdminQueueSectionMode;
  routeTo?: AdminQueueRoutePath;
  standaloneHeading?: boolean;
}) {
  const router = useRouter();
  const { search, result } = data;
  const effectiveMode: AdminQueueSectionMode = sectionMode ?? search.view;
  const area = adminAreas[search.view];
  const meta = sectionMeta[effectiveMode];
  const filterId = useId();
  const sizeId = useId();
  const searchId = useId();
  const paymentFilterId = useId();
  const [queryText, setQueryText] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "awaiting" | "recorded">("all");

  const change = (patch: Partial<AdminReadSearch>) => {
    const nextSearch = { ...search, cursor: "", invalid: false, ...patch };
    if (routeTo === "/admin") {
      void router.navigate({
        to: "/admin",
        search: {
          view: nextSearch.view,
          ...(nextSearch.filter ? { filter: nextSearch.filter } : {}),
          ...(nextSearch.cursor ? { cursor: nextSearch.cursor } : {}),
          ...(nextSearch.limit !== 5 ? { limit: nextSearch.limit } : {}),
        },
        resetScroll: false,
      });
    } else {
      void router.navigate({
        to: routeTo,
        search: {
          ...(nextSearch.filter ? { filter: nextSearch.filter } : {}),
          ...(nextSearch.cursor ? { cursor: nextSearch.cursor } : {}),
          ...(nextSearch.limit !== 5 ? { limit: nextSearch.limit } : {}),
        },
        resetScroll: false,
      });
    }
  };

  const canRead = data.capabilities.includes(area.definition.capability);
  const shown = useMemo(
    () => (result.status === "ready" && !canRead ? ({ status: "forbidden" } as const) : result),
    [canRead, result],
  );

  const filteredRows = useMemo(() => {
    if (shown.status !== "ready") return [];
    let rows = shown.rows;
    if (effectiveMode === "payments") {
      rows = rows.filter((row) => {
        const paymentDetail = row.details.find((d) => d.label === "Payment")?.value ?? "";
        const isPaid = paymentDetail.toLowerCase() === "recorded";
        if (paymentFilter === "recorded") return isPaid;
        if (paymentFilter === "awaiting") return !isPaid;
        return true;
      });
    }
    const q = queryText.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.title.toLowerCase().includes(q) ||
        row.status.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q) ||
        row.details.some(
          (detail) =>
            detail.label.toLowerCase().includes(q) || detail.value.toLowerCase().includes(q),
        ),
    );
  }, [effectiveMode, paymentFilter, queryText, shown]);

  const isFiltered = Boolean(search.filter) || Boolean(queryText.trim()) || paymentFilter !== "all";
  const HeadingTag = standaloneHeading ? "h1" : "h2";

  return (
    <section
      aria-labelledby="admin-queue-title"
      className="min-w-0 scroll-mt-20"
      id="admin-queue"
      aria-busy={loading}
    >
      <div className="rounded-t-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            {!standaloneHeading && (
              <p className="eyebrow text-primary">
                {canManageProgramme(data.capabilities)
                  ? "Programme workspace"
                  : "Read-only workspace"}
              </p>
            )}
            <HeadingTag
              id="admin-queue-title"
              tabIndex={-1}
              className={
                standaloneHeading
                  ? "font-display text-2xl font-bold text-slate-900 sm:text-3xl"
                  : "mt-2 font-display text-2xl font-semibold text-navy"
              }
            >
              {meta.title}
            </HeadingTag>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{meta.description}</p>
          </div>
          <button
            type="button"
            disabled={loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            onClick={() => {
              if (search.cursor) change({ cursor: "" });
              else void router.invalidate();
            }}
          >
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {canRead && (
          <div className="mt-5 grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end lg:gap-4">
            <div className="min-w-0 flex-1 sm:col-span-2 lg:min-w-[220px] lg:max-w-xs">
              <label htmlFor={searchId} className="block text-xs font-semibold text-slate-600">
                Search this page
              </label>
              <div className="relative mt-1.5">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  id={searchId}
                  type="search"
                  value={queryText}
                  onChange={(event) => setQueryText(event.target.value)}
                  placeholder={meta.searchPlaceholder}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>

            <div className="min-w-0 lg:w-52">
              <label htmlFor={filterId} className="block text-xs font-semibold text-slate-600">
                {search.view === "audit"
                  ? "Entity type"
                  : search.view === "rewards"
                    ? "Qualification decision"
                    : "Status"}
              </label>
              <select
                id={filterId}
                disabled={loading}
                value={search.filter}
                onChange={(event) => change({ filter: event.target.value })}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="">All {search.view === "audit" ? "entities" : "statuses"}</option>
                {area.definition.filters.map((value) => (
                  <option key={value} value={value}>
                    {adminLabel(value)}
                  </option>
                ))}
              </select>
            </div>

            {effectiveMode === "payments" && (
              <div className="min-w-0 lg:w-48">
                <label
                  htmlFor={paymentFilterId}
                  className="block text-xs font-semibold text-slate-600"
                >
                  Payment status
                </label>
                <select
                  id={paymentFilterId}
                  value={paymentFilter}
                  onChange={(event) =>
                    setPaymentFilter(
                      event.target.value === "awaiting" || event.target.value === "recorded"
                        ? event.target.value
                        : "all",
                    )
                  }
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  <option value="all">All records</option>
                  <option value="awaiting">Awaiting payment</option>
                  <option value="recorded">Payment recorded</option>
                </select>
              </div>
            )}

            <div className="lg:w-32">
              <label htmlFor={sizeId} className="block text-xs font-semibold text-slate-600">
                Rows per page
              </label>
              <select
                id={sizeId}
                disabled={loading}
                value={search.limit}
                onChange={(event) => change({ limit: Number(event.target.value) })}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {[5, 10, 25].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <AdminQueueLoading />
      ) : shown.status !== "ready" ? (
        <div
          role="alert"
          className="rounded-b-2xl border border-t-0 border-slate-200 bg-white p-6 sm:p-8"
        >
          <ShieldCheck aria-hidden="true" className="h-7 w-7 text-red-700" />
          <h3 className="mt-3 text-lg font-semibold text-slate-900">
            {states[shown.status].title}
          </h3>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-600">
            {states[shown.status].text}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {shown.status === "expired" ? (
              <Link to="/admin/login" className="btn btn-primary">
                Return to administrator sign-in
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void router.invalidate()}
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setQueryText("");
                setPaymentFilter("all");
                change({ filter: "", cursor: "", limit: 5 });
              }}
              className="btn border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            >
              Reset queue
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-b-2xl border border-t-0 border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 text-xs text-slate-500">
            <p role="status" aria-live="polite">
              {filteredRows.length === 0
                ? "No matching records."
                : `${filteredRows.length} ${isLiveAdminDatabase(data.source) ? "record" : "preview record"}${filteredRows.length === 1 ? "" : "s"} shown on this page · Newest first (UTC)`}
            </p>
          </div>

          {filteredRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
              <h3 className="text-base font-semibold text-slate-900">
                {isFiltered ? "Your queue is clear" : meta.emptyTitle}
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                {isFiltered
                  ? "No records match the active filter or search query. Clear filters to see all available records."
                  : meta.emptyDescription}
              </p>
              {isFiltered && (
                <button
                  type="button"
                  className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  onClick={() => {
                    setQueryText("");
                    setPaymentFilter("all");
                    if (search.filter) change({ filter: "" });
                  }}
                >
                  Clear filter
                </button>
              )}
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label={`${meta.title} queue`}
              className="admin-table-region rounded-xl border border-slate-200"
            >
              <table className="block w-full border-collapse text-left text-sm lg:table">
                <thead className="sr-only sticky top-0 bg-slate-50 text-xs font-semibold text-slate-600 uppercase lg:not-sr-only lg:table-header-group">
                  <tr className="border-b border-slate-200">
                    <th scope="col" className="px-4 py-3">
                      Record
                    </th>
                    <th scope="col" className="px-4 py-3">
                      {search.view === "audit" ? "Event" : "Status"}
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Recorded (UTC)
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="grid gap-3 p-3 lg:table-row-group lg:divide-y lg:divide-slate-200 lg:p-0">
                  {filteredRows.map((row) => (
                    <QueueRow
                      key={`${effectiveMode}-${row.id}`}
                      row={row}
                      canRead={canRead}
                      source={data.source}
                      sectionMode={effectiveMode}
                      canReview={
                        effectiveMode === "duplicates" &&
                        isLiveAdminDatabase(data.source) &&
                        data.capabilities.includes("duplicates.review.record")
                      }
                      canReviewReferral={
                        effectiveMode === "referrals" &&
                        isLiveAdminDatabase(data.source) &&
                        data.capabilities.includes("referrals.review.record")
                      }
                      canVerifyAdmission={
                        (effectiveMode === "verifications" || effectiveMode === "referrals") &&
                        isLiveAdminDatabase(data.source) &&
                        data.capabilities.includes("admissions.verification.record")
                      }
                      canDecideReward={
                        (effectiveMode === "referrals" || effectiveMode === "verifications") &&
                        isLiveAdminDatabase(data.source) &&
                        data.capabilities.includes("rewards.qualification.decide")
                      }
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <nav
            aria-label="Queue pagination"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5"
          >
            <button
              type="button"
              disabled={!search.cursor}
              onClick={() => change({ cursor: "" })}
              className="btn border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" /> First page
            </button>
            <button
              type="button"
              disabled={!shown.nextCursor}
              onClick={() => {
                if (shown.nextCursor) change({ cursor: shown.nextCursor });
              }}
              className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next page <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </nav>

          {(effectiveMode === "rewards" || effectiveMode === "payments") && (
            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              Qualification amounts are snapshotted per referral. Payment status reflects recorded
              offline transfers only; this interface does not initiate bank payouts.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function QueueRow({
  row,
  canRead,
  source,
  sectionMode,
  canReview,
  canReviewReferral,
  canVerifyAdmission,
  canDecideReward,
}: {
  row: AdminQueueRow;
  canRead: boolean;
  source?: AdminWorkspaceData["source"];
  sectionMode: AdminQueueSectionMode;
  canReview: boolean;
  canReviewReferral: boolean;
  canVerifyAdmission: boolean;
  canDecideReward: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState(row.status);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const menuId = useId();
  const summaryId = useId();
  const verificationId = useId();

  useEffect(() => {
    setStatus(row.status);
  }, [row.status]);

  useEffect(() => {
    if (!menuOpen) return;
    itemRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [menuOpen]);

  const formattedTime = row.timestamp
    .replace("T", " ")
    .replace(/\.\d+Z$/, " UTC")
    .replace("Z", " UTC");

  const hasActions = canReview || canReviewReferral || canVerifyAdmission || canDecideReward;

  return (
    <Fragment>
      <tr
        data-admin-record
        className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 lg:table-row lg:rounded-none lg:border-0 lg:p-0 lg:hover:bg-slate-50/70"
      >
        <td className="break-all font-semibold text-slate-900 lg:px-4 lg:py-3.5">
          <span className="font-mono text-sm">{row.title}</span>
        </td>
        <td className="lg:px-4 lg:py-3.5">
          <AdminStatusBadge status={status} label={status} />
        </td>
        <td className="text-xs text-slate-500 lg:px-4 lg:py-3.5 lg:whitespace-nowrap">
          <time dateTime={row.timestamp}>{formattedTime}</time>
        </td>
        <td className="lg:px-4 lg:py-3.5 lg:text-right">
          {canRead && (
            <div ref={menuRef} className="relative inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setExpanded((current) => !current);
                  setMenuOpen(false);
                }}
                aria-expanded={expanded}
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {expanded ? "Hide details" : hasActions ? "Inspect & act" : "Inspect"}
              </button>
              <button
                ref={buttonRef}
                type="button"
                aria-label={`Actions for ${row.title}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls={menuId}
                onClick={() => setMenuOpen((open) => !open)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              >
                <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div
                  id={menuId}
                  role="menu"
                  aria-label={`Record actions for ${row.title}`}
                  className="absolute right-0 top-11 z-20 min-w-52 rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-lg"
                >
                  <button
                    ref={itemRef}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExpanded(true);
                      setMenuOpen(false);
                      queueMicrotask(() => summaryRef.current?.focus());
                    }}
                    className="flex min-h-10 w-full items-center rounded-lg px-3 text-sm font-medium text-slate-800 hover:bg-slate-100"
                  >
                    View read summary
                  </button>
                </div>
              )}
            </div>
          )}
        </td>
      </tr>
      {expanded && (
        <tr className="block lg:table-row">
          <td colSpan={4} className="block bg-slate-50/70 p-4 lg:table-cell lg:px-6 lg:py-5">
            <section
              aria-labelledby={summaryId}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <h3
                  id={summaryId}
                  ref={summaryRef}
                  tabIndex={-1}
                  className="font-display text-base font-bold text-slate-900"
                >
                  Record summary · <span className="font-mono">{row.title}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    buttonRef.current?.focus();
                  }}
                  className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close summary
                </button>
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {row.details.map((detail) => (
                  <div key={`${row.id}-${detail.label}`} className="rounded-lg bg-slate-50 p-3">
                    <dt className="text-xs font-semibold text-slate-500">{detail.label}</dt>
                    <dd className="mt-1 break-all font-medium text-slate-900">{detail.value}</dd>
                  </div>
                ))}
              </dl>

              {sectionMode === "verifications" && (
                <section
                  aria-labelledby={verificationId}
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-4"
                >
                  <h4 id={verificationId} className="text-sm font-semibold text-slate-900">
                    Admission and successful-registration confirmation
                  </h4>
                  {canVerifyAdmission ? (
                    <AdminAdmissionVerification id={row.id} />
                  ) : (
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">
                      This view is read-only. Confirmation history and verification actions require
                      admission-verification permissions connected to a live database.
                    </p>
                  )}
                </section>
              )}

              {sectionMode === "referrals" && canVerifyAdmission && (
                <section
                  aria-labelledby={verificationId}
                  className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <h4 id={verificationId} className="text-sm font-semibold text-slate-900">
                    Admission and successful-registration confirmation
                  </h4>
                  <AdminAdmissionVerification id={row.id} />
                </section>
              )}

              <p className="mt-4 text-xs text-slate-500">
                {source === "production-database"
                  ? "Live database"
                  : source === "staging-database"
                    ? "Staging database"
                    : source === "staging-preview-mock"
                      ? "Preview mock"
                      : source === "local-database"
                        ? "Local database"
                        : "Synthetic"}
                {hasActions
                  ? " record."
                  : ", read-only record. No decision or write actions are available."}
              </p>

              {canReview && (
                <AdminDuplicateReview
                  id={row.id}
                  onOutcomeChange={(outcome) => setStatus(adminLabel(outcome))}
                />
              )}
              {canReviewReferral && row.reviewStatus && row.reviewRevision && (
                <AdminReferralReview
                  id={row.id}
                  initialStatus={row.reviewStatus}
                  initialRevision={row.reviewRevision}
                />
              )}
              {canDecideReward && <AdminRewardDecision id={row.id} />}
            </section>
          </td>
        </tr>
      )}
    </Fragment>
  );
}
