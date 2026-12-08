import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Search, X } from "lucide-react";
import {
  AdminStagingIsolationNotice,
  AdminUnavailableNotice,
} from "@/components/admin/AdminPlatformStateNotice";
import type {
  AdminStudentApplicationDetail,
  AdminStudentApplicationSummary,
} from "../../../api/src/admin-platform";
import {
  addAdminStudentApplicationInternalNote,
  getAdminStudentApplicationDetail,
  getAdminStudentApplications,
  updateAdminStudentApplicationStatus,
} from "@/lib/admin-platform.functions";
import {
  applicationStatusBadgeClass,
  applicationStatusLabels,
  type StudentApplicationStatus,
} from "@/lib/student-applications";

export const Route = createFileRoute("/admin/applications")({
  loader: () =>
    getAdminStudentApplications({ data: { search: "", status: "", limit: 25, offset: 0 } }),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  component: AdminApplicationsPage,
});

const allowedTransitions: Record<StudentApplicationStatus, readonly StudentApplicationStatus[]> = {
  submitted: ["under_review", "documents_requested", "not_eligible", "withdrawn"],
  under_review: ["documents_requested", "submitted_to_university", "not_eligible", "withdrawn"],
  documents_requested: ["under_review", "submitted_to_university", "not_eligible", "withdrawn"],
  submitted_to_university: ["offer_received", "documents_requested", "not_eligible", "withdrawn"],
  offer_received: ["enrolled", "withdrawn"],
  enrolled: [],
  not_eligible: [],
  withdrawn: [],
};

function formatUtcTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")} · ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}

function AdminApplicationsPage() {
  const initial = Route.useLoaderData();
  const labels = applicationStatusLabels.en;

  const [items, setItems] = useState<AdminStudentApplicationSummary[]>(
    initial.status === "ready" ? initial.data.items : [],
  );
  const [totalCount, setTotalCount] = useState(
    initial.status === "ready" ? initial.data.totalCount : 0,
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(initial.status === "ready");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    initial.status === "forbidden"
      ? initial.message
      : initial.status === "signed-out"
        ? "Administrator authentication is required to view student applications."
        : initial.status === "unavailable"
          ? "Applications workspace is temporarily unavailable."
          : null,
  );

  const [detail, setDetail] = useState<AdminStudentApplicationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [nextStatus, setNextStatus] = useState<StudentApplicationStatus | "">("");
  const [visibleNote, setVisibleNote] = useState("");
  const [advisorNote, setAdvisorNote] = useState("");
  const [internalNoteInput, setInternalNoteInput] = useState("");
  const [savingInternalNote, setSavingInternalNote] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const limit = 25;

  async function fetchApps(nextSearch: string, nextStatusFilter: string, nextOffset: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminStudentApplications({
        data: { search: nextSearch, status: nextStatusFilter, limit, offset: nextOffset },
      });
      if (res.status === "ready") {
        setHasLoaded(true);
        setItems(res.data.items);
        setTotalCount(res.data.totalCount);
        setOffset(nextOffset);
      } else if (res.status === "forbidden") {
        setError(res.message);
      } else {
        setError("Could not load applications.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function openDetail(appId: string, preserveNotice = false) {
    setDetailLoading(true);
    if (!preserveNotice) setNotice(null);
    setVisibleNote("");
    try {
      const res = await getAdminStudentApplicationDetail({ data: appId });
      if (res.status === "ready") {
        const app = res.data.application;
        setDetail(app);
        setAdvisorNote(app.advisorNote ?? "");
        const options = allowedTransitions[app.status];
        setNextStatus(options[0] ?? "");
      } else {
        setError("Could not load application details.");
      }
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleStatusUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !nextStatus || updating) return;
    setUpdating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await updateAdminStudentApplicationStatus({
        data: {
          applicationId: detail.id,
          status: nextStatus,
          visibleNote: visibleNote.trim() || null,
          advisorNote: advisorNote.trim() || null,
        },
      });
      if (res.status === "ready") {
        setNotice(`Application ${res.data.reference} updated to ${labels[res.data.toStatus]}.`);
        await Promise.all([fetchApps(search, statusFilter, offset), openDetail(detail.id, true)]);
      } else if (
        res.status === "forbidden" ||
        res.status === "conflict" ||
        res.status === "invalid"
      ) {
        setError(res.message);
      } else {
        setError("Could not update application status.");
      }
    } finally {
      setUpdating(false);
    }
  }

  async function handleAddInternalNote(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !internalNoteInput.trim() || savingInternalNote) return;
    setSavingInternalNote(true);
    setError(null);
    setNotice(null);
    try {
      const res = await addAdminStudentApplicationInternalNote({
        data: { applicationId: detail.id, note: internalNoteInput.trim() },
      });
      if (res.status === "ready") {
        setInternalNoteInput("");
        setNotice("Internal advisor note saved (admin-only).");
        await openDetail(detail.id, true);
      } else if (res.status === "forbidden" || res.status === "invalid") {
        setError(res.message);
      } else {
        setError("Could not save internal advisor note.");
      }
    } finally {
      setSavingInternalNote(false);
    }
  }

  return (
    <div data-admin-applications-page className="grid gap-6">
      <div>
        <p className="text-xs font-semibold tracking-wider text-sky uppercase">
          Platform Management
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Student Applications</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review university application requests, advance controlled statuses, and record advisor
          updates.
        </p>
      </div>

      {initial.status === "staging-isolated" ? (
        <AdminStagingIsolationNotice areaLabel="student applications" />
      ) : !hasLoaded && error ? (
        <AdminUnavailableNotice
          title="Could not load student applications"
          message={error}
          retrying={loading}
          onRetry={() => void fetchApps(search, statusFilter, offset)}
        />
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchApps(search, statusFilter, 0);
            }}
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="relative min-w-[200px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                aria-label="Search applications"
                placeholder="Search by reference, applicant, university, or course..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="field pl-9"
              />
            </div>
            <select
              aria-label="Filter applications by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                void fetchApps(search, e.target.value, 0);
              }}
              className="field w-auto min-w-44"
            >
              <option value="">All statuses</option>
              {(Object.keys(labels) as StudentApplicationStatus[]).map((s) => (
                <option key={s} value={s}>
                  {labels[s]}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary min-h-10 px-4 text-xs"
            >
              {loading ? "Filtering..." : "Filter"}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              data-admin-application-notice
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Programme</th>
                  <th className="px-4 py-3">Intake</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No matching applications found.
                    </td>
                  </tr>
                ) : (
                  items.map((app) => (
                    <tr
                      key={app.id}
                      data-admin-app-row={app.reference}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {app.reference}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{app.applicantName}</p>
                        <p className="text-xs text-slate-500">{app.applicantEmail}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {app.courseTitle || app.universityName || app.destinationSlug}
                        </p>
                        <p className="text-xs text-slate-500">{app.universityName || "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{app.intake}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${applicationStatusBadgeClass[app.status]}`}
                        >
                          {labels[app.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          data-admin-app-inspect={app.reference}
                          onClick={() => void openDetail(app.id)}
                          className="btn btn-outline-dark min-h-9 px-3 text-xs"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing {items.length} of {totalCount} application(s)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={offset === 0 || loading}
                onClick={() => void fetchApps(search, statusFilter, Math.max(0, offset - limit))}
                className="btn btn-outline-dark min-h-9 px-3 text-xs disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={offset + limit >= totalCount || loading}
                onClick={() => void fetchApps(search, statusFilter, offset + limit)}
                className="btn btn-outline-dark min-h-9 px-3 text-xs disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>

          {(detailLoading || detail) && (
            <section
              data-admin-app-detail
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-sky">{detail?.reference}</p>
                  <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                    {detail?.courseTitle || detail?.universityName || "Application detail"}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close application detail"
                  onClick={() => setDetail(null)}
                  className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              {detailLoading || !detail ? (
                <p className="mt-4 text-sm text-slate-500">Loading details...</p>
              ) : (
                <div className="mt-5 grid gap-6 lg:grid-cols-2">
                  <div className="grid content-start gap-4">
                    <dl className="grid gap-2 text-xs sm:grid-cols-2">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="text-slate-500">Applicant</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {detail.applicantName}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="text-slate-500">Email / Phone</dt>
                        <dd className="mt-0.5 font-semibold break-all text-slate-900">
                          {detail.applicantEmail} · {detail.applicantPhone}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="text-slate-500">Nationality / Intake</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {detail.applicantNationality} · {detail.intake}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="text-slate-500">Current status</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {labels[detail.status]}
                        </dd>
                      </div>
                    </dl>

                    {detail.applicantNotes && (
                      <div className="rounded-xl bg-slate-50 p-3 text-xs">
                        <p className="font-semibold text-slate-600">Applicant notes</p>
                        <p className="mt-1 whitespace-pre-wrap text-slate-900">
                          {detail.applicantNotes}
                        </p>
                      </div>
                    )}

                    <div>
                      <h3 className="text-xs font-bold tracking-wider text-slate-600 uppercase">
                        Status history
                      </h3>
                      <ol className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3 text-xs">
                        {detail.statusHistory.map((h) => (
                          <li key={h.id}>
                            <p className="font-semibold text-slate-900">
                              {labels[h.toStatus]}{" "}
                              <span className="font-normal text-slate-500">({h.actorRole})</span>
                            </p>
                            {h.visibleNote && <p className="text-slate-600">{h.visibleNote}</p>}
                            <p className="text-[11px] text-slate-400">
                              {formatUtcTimestamp(h.createdAt)}
                            </p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <h3 className="text-sm font-bold text-slate-900">Update application status</h3>
                    {allowedTransitions[detail.status].length === 0 ? (
                      <p className="mt-2 text-xs text-slate-600">
                        This application is in a terminal state ({labels[detail.status]}) and can no
                        longer transition.
                      </p>
                    ) : (
                      <form
                        onSubmit={(e) => void handleStatusUpdate(e)}
                        className="mt-3 grid gap-3"
                      >
                        <label className="grid gap-1 text-xs font-medium text-slate-700">
                          Next status
                          <select
                            value={nextStatus}
                            onChange={(e) =>
                              setNextStatus(e.target.value as StudentApplicationStatus)
                            }
                            data-admin-app-next-status
                            className="field bg-white"
                            required
                          >
                            {allowedTransitions[detail.status].map((s) => (
                              <option key={s} value={s}>
                                {labels[s]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="grid gap-1 text-xs font-medium text-slate-700">
                          Applicant-visible timeline note (optional)
                          <textarea
                            value={visibleNote}
                            onChange={(e) => setVisibleNote(e.target.value)}
                            data-admin-app-visible-note
                            maxLength={1000}
                            placeholder="Message visible to the student in their portal timeline..."
                            className="field min-h-20 bg-white"
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-medium text-slate-700">
                          Applicant-visible advisor summary (shown in student portal)
                          <textarea
                            value={advisorNote}
                            onChange={(e) => setAdvisorNote(e.target.value)}
                            data-admin-app-advisor-note
                            maxLength={2000}
                            placeholder="Guidance visible to the applicant on their application card..."
                            className="field min-h-20 bg-white"
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={updating || !nextStatus}
                          data-admin-app-save-btn
                          className="btn btn-primary min-h-10 text-xs font-semibold"
                        >
                          {updating ? "Updating..." : "Save status update"}
                        </button>
                      </form>
                    )}

                    <div className="mt-6 border-t border-slate-200 pt-5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold tracking-wider text-slate-900 uppercase">
                          Internal Advisor Notes (Admin-only)
                        </h4>
                        <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Hidden from student
                        </span>
                      </div>
                      <form
                        onSubmit={(e) => void handleAddInternalNote(e)}
                        className="mt-2.5 grid gap-2"
                      >
                        <textarea
                          value={internalNoteInput}
                          onChange={(e) => setInternalNoteInput(e.target.value)}
                          data-admin-internal-note-input
                          maxLength={2000}
                          placeholder="Private internal review commentary (never shown to the applicant)..."
                          className="field min-h-16 bg-white"
                        />
                        <button
                          type="submit"
                          disabled={savingInternalNote || !internalNoteInput.trim()}
                          data-admin-internal-note-btn
                          className="btn btn-outline-dark min-h-9 text-xs font-semibold disabled:opacity-50"
                        >
                          {savingInternalNote ? "Saving note..." : "Add internal note"}
                        </button>
                      </form>
                      <ul data-admin-internal-notes-list className="mt-3 space-y-2 text-xs">
                        {(detail.internalNotes ?? []).length === 0 ? (
                          <li className="text-slate-500">No internal notes recorded yet.</li>
                        ) : (
                          (detail.internalNotes ?? []).map((n) => (
                            <li
                              key={n.id}
                              className="rounded-lg border border-slate-200 bg-white p-2.5"
                            >
                              <p className="whitespace-pre-wrap text-slate-900">{n.note}</p>
                              <p className="mt-1 text-[11px] text-slate-400">
                                {formatUtcTimestamp(n.createdAt)}
                              </p>
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
