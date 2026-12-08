import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Search, ShieldBan, ShieldCheck, X } from "lucide-react";
import {
  AdminStagingIsolationNotice,
  AdminUnavailableNotice,
} from "@/components/admin/AdminPlatformStateNotice";
import type {
  AdminPlatformUserDetail,
  AdminPlatformUserSummary,
} from "../../../api/src/admin-platform";
import {
  getAdminPlatformUserDetail,
  getAdminPlatformUsers,
  setAdminPlatformUserStatus,
} from "@/lib/admin-platform.functions";

export const Route = createFileRoute("/admin/users")({
  loader: () => getAdminPlatformUsers({ data: { search: "", status: "", limit: 25, offset: 0 } }),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  component: AdminUsersPage,
});

function formatUtcDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function statusBadge(status: "active" | "suspended" | "erased") {
  if (status === "active") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "suspended") return "border-amber-200 bg-amber-50 text-amber-800";
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function AdminUsersPage() {
  const initial = Route.useLoaderData();
  const [items, setItems] = useState<AdminPlatformUserSummary[]>(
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
        ? "Administrator authentication is required to view platform accounts."
        : initial.status === "unavailable"
          ? "Users workspace is temporarily unavailable."
          : null,
  );

  const [selectedDetail, setSelectedDetail] = useState<AdminPlatformUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionReason, setActionReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const limit = 25;

  async function fetchUsers(nextSearch: string, nextStatus: string, nextOffset: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminPlatformUsers({
        data: { search: nextSearch, status: nextStatus, limit, offset: nextOffset },
      });
      if (res.status === "ready") {
        setHasLoaded(true);
        setItems(res.data.items);
        setTotalCount(res.data.totalCount);
        setOffset(nextOffset);
      } else if (res.status === "forbidden") {
        setError(res.message);
      } else {
        setError("Could not load users right now.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function openDetail(userId: string, preserveNotice = false) {
    setDetailLoading(true);
    if (!preserveNotice) setActionNotice(null);
    setActionReason("");
    try {
      const res = await getAdminPlatformUserDetail({ data: userId });
      if (res.status === "ready") {
        setSelectedDetail(res.data.user);
      } else {
        setError("Could not load user detail.");
      }
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleStatusChange(userId: string, nextStatus: "active" | "suspended") {
    if (actionBusy || actionReason.trim().length < 3) return;
    setActionBusy(true);
    setError(null);
    setActionNotice(null);
    try {
      const res = await setAdminPlatformUserStatus({
        data: { userId, status: nextStatus, reason: actionReason.trim() },
      });
      if (res.status === "ready") {
        setActionNotice(
          nextStatus === "suspended"
            ? `Account suspended (${res.data.revokedSessions} session(s) revoked).`
            : "Account reactivated.",
        );
        setActionReason("");
        await Promise.all([fetchUsers(search, statusFilter, offset), openDetail(userId, true)]);
      } else if (
        res.status === "forbidden" ||
        res.status === "conflict" ||
        res.status === "invalid"
      ) {
        setError(res.message);
      } else {
        setError("Could not update account status.");
      }
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div data-admin-users-page className="grid gap-6">
      <div>
        <p className="text-xs font-semibold tracking-wider text-sky uppercase">
          Platform Management
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Users &amp; Accounts</h1>
        <p className="mt-1 text-sm text-slate-600">
          Search registered platform accounts, review referral and application counts, and manage
          account access safely.
        </p>
      </div>

      {initial.status === "staging-isolated" ? (
        <AdminStagingIsolationNotice areaLabel="users and accounts" />
      ) : !hasLoaded && error ? (
        <AdminUnavailableNotice
          title="Could not load platform accounts"
          message={error}
          retrying={loading}
          onRetry={() => void fetchUsers(search, statusFilter, offset)}
        />
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchUsers(search, statusFilter, 0);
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
                aria-label="Search users by name, email, or ID"
                placeholder="Search by name, email, or user ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="field pl-9"
              />
            </div>
            <select
              aria-label="Filter users by account status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                void fetchUsers(search, e.target.value, 0);
              }}
              className="field w-auto min-w-36"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="erased">Erased</option>
            </select>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary min-h-10 px-4 text-xs"
            >
              {loading ? "Searching..." : "Search"}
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

          {actionNotice && (
            <div
              role="status"
              data-admin-user-notice
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{actionNotice}</span>
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Referral</th>
                  <th className="px-4 py-3">Applications</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No matching platform accounts found.
                    </td>
                  </tr>
                ) : (
                  items.map((u) => (
                    <tr key={u.userId} data-admin-user-row={u.userId} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{u.fullName || "—"}</p>
                        <p className="text-xs text-slate-500">{u.email || "[Erased]"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadge(u.accountStatus)}`}
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {u.referralEnrolled ? u.referralRole || "participant" : "Not enrolled"}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{u.applicationCount}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatUtcDate(u.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          data-admin-user-inspect={u.userId}
                          onClick={() => void openDetail(u.userId)}
                          className="btn btn-outline-dark min-h-9 px-3 text-xs"
                        >
                          Details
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
              Showing {items.length} of {totalCount} account(s)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={offset === 0 || loading}
                onClick={() => void fetchUsers(search, statusFilter, Math.max(0, offset - limit))}
                className="btn btn-outline-dark min-h-9 px-3 text-xs disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={offset + limit >= totalCount || loading}
                onClick={() => void fetchUsers(search, statusFilter, offset + limit)}
                className="btn btn-outline-dark min-h-9 px-3 text-xs disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>

          {(detailLoading || selectedDetail) && (
            <section
              data-admin-user-detail
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedDetail?.fullName || selectedDetail?.email || "User details"}
                  </h2>
                  <p className="font-mono text-xs text-slate-500">{selectedDetail?.userId}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close user detail"
                  onClick={() => setSelectedDetail(null)}
                  className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              {detailLoading || !selectedDetail ? (
                <p className="mt-4 text-sm text-slate-500">Loading details...</p>
              ) : (
                <div className="mt-4 grid gap-5">
                  <dl className="grid gap-3 text-xs sm:grid-cols-3">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <dt className="text-slate-500">Email</dt>
                      <dd className="mt-0.5 font-semibold break-all text-slate-900">
                        {selectedDetail.email || "[Erased]"}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <dt className="text-slate-500">Phone / Nationality</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {[selectedDetail.phone, selectedDetail.nationality]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <dt className="text-slate-500">Active sessions / Applications</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {selectedDetail.activeSessionCount} session(s) ·{" "}
                        {selectedDetail.applicationCount} application(s)
                      </dd>
                    </div>
                  </dl>

                  {selectedDetail.accountStatus !== "erased" &&
                    selectedDetail.referralRole !== "admin" && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs font-bold text-slate-900">Account status control</p>
                        <p className="mt-1 text-xs text-slate-600">
                          Suspending an account immediately revokes all active sessions and blocks
                          portal/application access. All actions are logged immutably.
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            placeholder="Required audit reason (min 3 chars)"
                            value={actionReason}
                            onChange={(e) => setActionReason(e.target.value)}
                            data-admin-user-reason
                            className="field min-w-[220px] flex-1 bg-white"
                          />
                          {selectedDetail.accountStatus === "active" ? (
                            <button
                              type="button"
                              disabled={actionBusy || actionReason.trim().length < 3}
                              data-admin-user-suspend-btn
                              onClick={() =>
                                void handleStatusChange(selectedDetail.userId, "suspended")
                              }
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                            >
                              <ShieldBan aria-hidden="true" className="h-4 w-4" />
                              <span>Suspend account</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={actionBusy || actionReason.trim().length < 3}
                              data-admin-user-reactivate-btn
                              onClick={() =>
                                void handleStatusChange(selectedDetail.userId, "active")
                              }
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                              <span>Reactivate account</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
