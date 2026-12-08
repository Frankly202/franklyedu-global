import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Trash2 } from "lucide-react";
import {
  AdminStagingIsolationNotice,
  AdminUnavailableNotice,
} from "@/components/admin/AdminPlatformStateNotice";
import type { AdminAuthSessionSummary } from "../../../api/src/admin-platform";
import { getAdminAuthSessions, revokeAdminAuthSession } from "@/lib/admin-platform.functions";

export const Route = createFileRoute("/admin/sessions")({
  loader: () => getAdminAuthSessions({ data: { userId: "", limit: 25, offset: 0 } }),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  component: AdminSessionsPage,
});

function formatUtcTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")} · ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}

function AdminSessionsPage() {
  const initial = Route.useLoaderData();
  const [items, setItems] = useState<AdminAuthSessionSummary[]>(
    initial.status === "ready" ? initial.data.items : [],
  );
  const [totalCount, setTotalCount] = useState(
    initial.status === "ready" ? initial.data.totalCount : 0,
  );
  const [userIdFilter, setUserIdFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(initial.status === "ready");
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState("Security review revocation");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    initial.status === "forbidden"
      ? initial.message
      : initial.status === "signed-out"
        ? "Administrator authentication is required to inspect active sessions."
        : initial.status === "unavailable"
          ? "Sessions workspace is temporarily unavailable."
          : null,
  );

  const limit = 25;

  async function fetchSessions(nextUserId: string, nextOffset: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminAuthSessions({
        data: { userId: nextUserId, limit, offset: nextOffset },
      });
      if (res.status === "ready") {
        setHasLoaded(true);
        setItems(res.data.items);
        setTotalCount(res.data.totalCount);
        setOffset(nextOffset);
      } else if (res.status === "forbidden" || res.status === "invalid") {
        setError(res.message);
      } else {
        setError("Could not load sessions.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleRevoke(sessionId: string) {
    if (busyId || reason.trim().length < 3) return;
    setBusyId(sessionId);
    setNotice(null);
    setError(null);
    try {
      const res = await revokeAdminAuthSession({ data: { sessionId, reason: reason.trim() } });
      if (res.status === "ready") {
        setItems((prev) => prev.filter((s) => s.sessionId !== sessionId));
        setTotalCount((c) => Math.max(0, c - 1));
        setNotice("Session revoked and logged.");
      } else if (res.status === "forbidden" || res.status === "invalid") {
        setError(res.message);
      } else {
        setError("Could not revoke session.");
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div data-admin-sessions-page className="grid gap-6">
      <div>
        <p className="text-xs font-semibold tracking-wider text-sky uppercase">
          Platform Management
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Active Sessions</h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect active sessions (without raw IPs or credentials) and revoke compromised sessions
          with audit logging.
        </p>
      </div>

      {initial.status === "staging-isolated" ? (
        <AdminStagingIsolationNotice areaLabel="active sessions" />
      ) : !hasLoaded && error ? (
        <AdminUnavailableNotice
          title="Could not load active sessions"
          message={error}
          retrying={loading}
          onRetry={() => void fetchSessions(userIdFilter, offset)}
        />
      ) : (
        <>
          <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchSessions(userIdFilter, 0);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                aria-label="Filter sessions by user UUID"
                placeholder="Filter by user UUID (optional)"
                value={userIdFilter}
                onChange={(e) => setUserIdFilter(e.target.value)}
                className="field flex-1"
              />
              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary min-h-10 px-4 text-xs"
              >
                Filter
              </button>
            </form>
            <input
              type="text"
              aria-label="Revocation audit reason"
              placeholder="Audit reason for session revocation (min 3 chars)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              data-admin-session-reason
              className="field"
            />
          </div>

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
              data-admin-session-notice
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
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No active sessions found.
                    </td>
                  </tr>
                ) : (
                  items.map((s) => (
                    <tr
                      key={s.sessionId}
                      data-admin-session-row={s.sessionId}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {s.userFullName || s.userEmail || s.userId}
                        </p>
                        <p className="text-xs text-slate-500">{s.userEmail || s.userId}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {s.userAgent || "Browser session"}
                        {s.isOwnSession && (
                          <span className="ml-2 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            Your session
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatUtcTimestamp(s.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!s.isOwnSession && (
                          <button
                            type="button"
                            disabled={busyId === s.sessionId || reason.trim().length < 3}
                            data-admin-session-revoke={s.sessionId}
                            onClick={() => void handleRevoke(s.sessionId)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>{busyId === s.sessionId ? "Revoking..." : "Revoke"}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing {items.length} of {totalCount} active session(s)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={offset === 0 || loading}
                onClick={() => void fetchSessions(userIdFilter, Math.max(0, offset - limit))}
                className="btn btn-outline-dark min-h-9 px-3 text-xs disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={offset + limit >= totalCount || loading}
                onClick={() => void fetchSessions(userIdFilter, offset + limit)}
                className="btn btn-outline-dark min-h-9 px-3 text-xs disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
