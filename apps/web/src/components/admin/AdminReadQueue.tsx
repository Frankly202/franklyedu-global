import { Fragment, useEffect, useId, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, MoreHorizontal, RefreshCw, ShieldCheck } from "lucide-react";
import { AdminDuplicateReview } from "./AdminDuplicateReview";
import { AdminReferralReview } from "./AdminReferralReview";
import { AdminAdmissionVerification } from "./AdminAdmissionVerification";
import { AdminRewardDecision } from "./AdminRewardDecision";
import {
  adminAreas,
  adminLabel,
  canManageProgramme,
  isLiveAdminDatabase,
  type AdminQueueRow,
  type AdminReadSearch,
  type AdminWorkspaceData,
} from "@/lib/admin-reads";

export function AdminQueueLoading() {
  return (
    <section
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-border bg-white p-6 sm:p-8"
    >
      <p className="font-semibold text-navy">Loading authorized records…</p>
      <p className="mt-2 text-sm text-muted-foreground">
        Checking access and refreshing this queue.
      </p>
      <div aria-hidden="true" className="mt-6 grid animate-pulse gap-3">
        {[1, 2, 3].map((key) => (
          <div key={key} className="h-16 rounded-xl bg-muted" />
        ))}
      </div>
    </section>
  );
}

const states = {
  expired: {
    title: "Admin session expired",
    text: "Records have been cleared. Administrator sign-in remains closed; participant sign-in cannot restore admin access.",
  },
  forbidden: {
    title: "Access not permitted",
    text: "Your current read permissions do not allow this queue. No records are displayed.",
  },
  unavailable: {
    title: "Admin reads unavailable",
    text: "The session or read service is unavailable. No cached records are shown. Please try again later.",
  },
  invalid: {
    title: "This queue link is invalid",
    text: "The filter or page position is invalid or expired. Reset the queue to continue safely.",
  },
  error: {
    title: "Could not load this queue",
    text: "The request or response could not be verified. No records are displayed. Retry the request or reset the queue.",
  },
} as const;

export function AdminReadQueue({ data, loading }: { data: AdminWorkspaceData; loading: boolean }) {
  const router = useRouter();
  const { search, result } = data;
  const area = adminAreas[search.view];
  const filterId = useId();
  const sizeId = useId();
  const change = (patch: Partial<AdminReadSearch>) => {
    void router.navigate({
      to: "/admin",
      search: { ...search, cursor: "", invalid: false, ...patch },
      resetScroll: false,
    });
  };
  const canRead = data.capabilities.includes(area.definition.capability);
  const shown = result.status === "ready" && !canRead ? { status: "forbidden" as const } : result;
  return (
    <section
      aria-labelledby="admin-queue-title"
      className="min-w-0 scroll-mt-28"
      id="admin-queue"
      aria-busy={loading}
    >
      <div className="rounded-t-2xl border border-border bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-primary">
              {canManageProgramme(data.capabilities)
                ? "Programme workspace"
                : "Read-only workspace"}
            </p>
            <h2
              id="admin-queue-title"
              tabIndex={-1}
              className="mt-2 font-display text-2xl font-semibold text-navy"
            >
              {area.title}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">{area.description}</p>
          </div>
          <button
            type="button"
            disabled={loading}
            className="btn border border-border bg-white text-navy hover:bg-muted"
            onClick={() => {
              if (search.cursor) change({ cursor: "" });
              else void router.invalidate();
            }}
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" /> Refresh
          </button>
        </div>
        {canRead && (
          <div className="mt-5 flex flex-wrap gap-4 border-t border-border pt-5">
            <div className="min-w-0 flex-1 sm:max-w-xs">
              <label
                htmlFor={filterId}
                className="block text-xs font-semibold text-muted-foreground"
              >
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
                className="mt-2 min-h-11 w-full rounded-xl border border-input bg-white px-3 text-sm text-navy"
              >
                <option value="">All {search.view === "audit" ? "entities" : "statuses"}</option>
                {area.definition.filters.map((value) => (
                  <option key={value} value={value}>
                    {adminLabel(value)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={sizeId} className="block text-xs font-semibold text-muted-foreground">
                Rows per page
              </label>
              <select
                id={sizeId}
                disabled={loading}
                value={search.limit}
                onChange={(event) => change({ limit: Number(event.target.value) })}
                className="mt-2 min-h-11 rounded-xl border border-input bg-white px-3 text-sm text-navy"
              >
                {[5, 10, 25].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
            <p className="self-end pb-3 text-xs text-muted-foreground">
              Live queue · Newest first · UTC. Records may change between pages; refresh to restart.
            </p>
          </div>
        )}
      </div>
      {loading ? (
        <AdminQueueLoading />
      ) : shown.status !== "ready" ? (
        <div
          role="alert"
          className="rounded-b-2xl border border-t-0 border-border bg-white p-6 sm:p-8"
        >
          <ShieldCheck aria-hidden="true" className="h-7 w-7 text-primary" />
          <h3 className="mt-4 text-lg font-semibold text-navy">{states[shown.status].title}</h3>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            {states[shown.status].text}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {shown.status === "expired" ? (
              <Link to="/admin/login" className="btn btn-primary">
                Admin sign-in information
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
            <Link
              to="/admin"
              search={{ view: search.view, filter: "", cursor: "", limit: 5, invalid: false }}
              className="btn border border-border text-navy"
            >
              Reset queue
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-b-2xl border border-t-0 border-border bg-white p-3 sm:p-5">
          <p role="status" aria-live="polite" className="px-2 pb-4 text-xs text-muted-foreground">
            {shown.rows.length === 0
              ? "No matching records."
              : `${shown.rows.length} ${isLiveAdminDatabase(data.source) ? "records" : "synthetic records"} on this page. Not a programme total.`}
          </p>
          {shown.rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/40 p-8 text-center">
              <h3 className="text-lg font-semibold text-navy">Your queue is clear</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                No {isLiveAdminDatabase(data.source) ? "" : "synthetic "}records match this filter.
                Try another status or reset the queue.
              </p>
              <button
                type="button"
                className="btn mt-4 border border-border bg-white text-navy"
                onClick={() => change({ filter: "" })}
              >
                Clear filter
              </button>
            </div>
          ) : (
            <table
              aria-label={`${area.title} queue`}
              className="block w-full text-left text-sm md:table"
            >
              <thead className="sr-only text-xs text-muted-foreground md:not-sr-only md:table-header-group">
                <tr>
                  <th scope="col" className="p-3">
                    Record
                  </th>
                  <th scope="col" className="p-3">
                    {search.view === "audit" ? "Event" : "Status"}
                  </th>
                  <th scope="col" className="p-3">
                    Recorded (UTC)
                  </th>
                  <th scope="col" className="p-3">
                    <span className="sr-only">Read-only actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="grid gap-3 md:table-row-group">
                {shown.rows.map((row) => (
                  <QueueRow
                    key={`${search.view}-${row.id}`}
                    row={row}
                    canRead={canRead}
                    source={data.source}
                    canReview={
                      search.view === "duplicates" &&
                      isLiveAdminDatabase(data.source) &&
                      data.capabilities.includes("duplicates.review.record")
                    }
                    canReviewReferral={
                      search.view === "referrals" &&
                      isLiveAdminDatabase(data.source) &&
                      data.capabilities.includes("referrals.review.record")
                    }
                    canVerifyAdmission={
                      search.view === "referrals" &&
                      isLiveAdminDatabase(data.source) &&
                      data.capabilities.includes("admissions.verification.record")
                    }
                    canDecideReward={
                      search.view === "referrals" &&
                      isLiveAdminDatabase(data.source) &&
                      data.capabilities.includes("rewards.qualification.decide")
                    }
                  />
                ))}
              </tbody>
            </table>
          )}
          <nav
            aria-label="Queue pagination"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border px-2 pt-5"
          >
            <button
              type="button"
              disabled={!search.cursor}
              onClick={() => change({ cursor: "" })}
              className="btn border border-border text-navy disabled:cursor-not-allowed disabled:opacity-40"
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
          {search.view === "rewards" && (
            <p className="mt-5 px-2 text-xs leading-relaxed text-muted-foreground">
              Qualification amounts are recorded per referral. Eligibility and payable amounts
              require policy approval. Payment status reflects recorded payments only; this queue
              cannot issue payments.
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
  canReview,
  canReviewReferral,
  canVerifyAdmission,
  canDecideReward,
}: {
  row: AdminQueueRow;
  canRead: boolean;
  source?: AdminWorkspaceData["source"];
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
  const closeMenu = () => {
    setMenuOpen(false);
    buttonRef.current?.focus();
  };
  useEffect(() => {
    if (!menuOpen) return;
    itemRef.current?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target))
        setMenuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menuOpen]);
  useEffect(() => {
    if (expanded) summaryRef.current?.focus();
  }, [expanded]);
  useEffect(() => {
    setStatus(row.status);
  }, [row.status]);
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${row.timestamp.slice(0, 10)}T00:00:00.000Z`),
  );
  return (
    <Fragment>
      <tr
        data-admin-record
        className="relative grid grid-cols-2 gap-3 rounded-xl border border-border bg-white p-4 md:table-row md:rounded-none md:border-x-0 md:border-t-0 md:p-0"
      >
        <td className="col-span-2 min-w-0 pr-12 font-mono text-xs font-semibold break-all text-navy md:w-2/5 md:p-3">
          {row.title}
        </td>
        <td className="min-w-0 md:p-3">
          <span className="mb-1 block text-[0.65rem] font-semibold text-muted-foreground md:hidden">
            Status / event
          </span>
          <span className="inline-block rounded-lg bg-primary/5 px-2.5 py-1 text-xs font-semibold break-words text-primary">
            {status}
          </span>
        </td>
        <td className="min-w-0 text-xs text-muted-foreground md:p-3">
          <span className="mb-1 block text-[0.65rem] font-semibold md:hidden">Recorded (UTC)</span>
          <time dateTime={row.timestamp}>{date}</time>
        </td>
        <td className="absolute top-2 right-2 md:static md:p-2">
          {canRead && (
            <div
              ref={menuRef}
              className="relative"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
              }}
            >
              <button
                ref={buttonRef}
                type="button"
                aria-label={`Read actions for ${row.title}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls={menuOpen ? menuId : undefined}
                onClick={() => setMenuOpen((open) => !open)}
                onKeyDown={(event) => {
                  if (["ArrowDown", "ArrowUp"].includes(event.key)) {
                    event.preventDefault();
                    setMenuOpen(true);
                  }
                }}
                className="grid h-11 w-11 place-items-center rounded-xl border border-border text-navy hover:bg-muted"
              >
                <MoreHorizontal aria-hidden="true" className="h-5 w-5" />
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  id={menuId}
                  aria-label={`Read actions for ${row.title}`}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      event.stopPropagation();
                      closeMenu();
                    }
                    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                      event.preventDefault();
                      itemRef.current?.focus();
                    }
                  }}
                  className="absolute top-full right-0 z-20 mt-2 w-48 rounded-xl border border-border bg-white p-1.5 shadow-panel"
                >
                  <button
                    ref={itemRef}
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setExpanded(true);
                      if (expanded) summaryRef.current?.focus();
                    }}
                    className="min-h-11 w-full rounded-lg px-3 text-left text-sm font-medium text-navy hover:bg-muted focus:bg-muted"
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
        <tr className="block md:table-row">
          <td colSpan={4} className="block rounded-xl bg-muted/60 p-5 md:table-cell">
            <section aria-labelledby={summaryId}>
              <div className="flex items-start justify-between gap-3">
                <h3
                  ref={summaryRef}
                  id={summaryId}
                  tabIndex={-1}
                  className="font-semibold text-navy"
                >
                  Read summary
                </h3>
                <button
                  type="button"
                  className="min-h-11 rounded-lg px-3 text-xs font-semibold text-primary hover:bg-white"
                  onClick={() => {
                    setExpanded(false);
                    buttonRef.current?.focus();
                  }}
                >
                  Close summary
                </button>
              </div>
              <dl className="mt-3 grid gap-4 sm:grid-cols-2">
                {row.details.map((detail) => (
                  <div key={detail.label} className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">{detail.label}</dt>
                    <dd className="mt-1 text-sm break-all text-navy">{detail.value}</dd>
                  </div>
                ))}
              </dl>
              {row.reviewStatus !== undefined && (
                <section
                  aria-labelledby={verificationId}
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4"
                >
                  <h4 id={verificationId} className="text-sm font-semibold text-navy">
                    Admission and successful-registration confirmation
                  </h4>
                  {canVerifyAdmission ? (
                    <AdminAdmissionVerification id={row.id} />
                  ) : (
                    <p className="mt-2 text-sm leading-relaxed text-navy">
                      This read-only view does not show confirmation history or provide confirmation
                      actions. A confirmed university outcome must be recorded manually by an
                      authorized administrator. Existing admission and referral-review states do not
                      establish successful registration or reward eligibility.
                    </p>
                  )}
                </section>
              )}
              <p className="mt-4 text-xs text-muted-foreground">
                {source === "production-database"
                  ? "Live database"
                  : source === "staging-database"
                    ? "Staging database"
                    : source === "local-database"
                      ? "Local database"
                      : "Synthetic"}
                {canReview || canReviewReferral || canVerifyAdmission || canDecideReward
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
