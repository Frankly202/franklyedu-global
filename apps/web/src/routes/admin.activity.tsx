import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertCircle } from "lucide-react";
import {
  AdminStagingIsolationNotice,
  AdminUnavailableNotice,
} from "@/components/admin/AdminPlatformStateNotice";
import {
  getAdminPlatformActivity,
  type AdminPlatformActivityItem,
} from "@/lib/admin-platform.functions";

export const Route = createFileRoute("/admin/activity")({
  loader: () =>
    getAdminPlatformActivity({
      data: {
        eventType: "",
        entityType: "",
        actorUserId: "",
        from: "",
        to: "",
        limit: 25,
        offset: 0,
      },
    }),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  component: AdminActivityPage,
});

function formatUtcTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")} · ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}

function AdminActivityPage() {
  const initial = Route.useLoaderData();
  const [items, setItems] = useState<AdminPlatformActivityItem[]>(
    initial.status === "ready" ? initial.data.items : [],
  );
  const [totalCount, setTotalCount] = useState(
    initial.status === "ready" ? initial.data.totalCount : 0,
  );
  const [eventType, setEventType] = useState("");
  const [entityType, setEntityType] = useState("");
  const [actorUserId, setActorUserId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(initial.status === "ready");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    initial.status === "forbidden"
      ? initial.message
      : initial.status === "signed-out"
        ? "Administrator authentication is required to view platform activity."
        : initial.status === "unavailable"
          ? "Platform activity is temporarily unavailable."
          : null,
  );

  const limit = 25;

  async function fetchActivity(nextOffset: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminPlatformActivity({
        data: {
          eventType,
          entityType,
          actorUserId,
          from: from ? `${from}T00:00:00Z` : "",
          to: to ? `${to}T23:59:59Z` : "",
          limit,
          offset: nextOffset,
        },
      });
      if (res.status === "ready") {
        setHasLoaded(true);
        setItems(res.data.items);
        setTotalCount(res.data.totalCount);
        setOffset(nextOffset);
      } else if (res.status === "forbidden" || res.status === "invalid") {
        setError(res.message);
      } else {
        setError("Could not load platform activity.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div data-admin-activity-page className="grid gap-6">
      <div>
        <p className="text-xs font-semibold tracking-wider text-sky uppercase">
          Platform Management
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Platform Activity</h1>
        <p className="mt-1 text-sm text-slate-600">
          Immutable platform audit log across accounts, applications, sessions, referrals, and
          privacy actions.
        </p>
      </div>

      {initial.status === "staging-isolated" ? (
        <AdminStagingIsolationNotice areaLabel="platform activity" />
      ) : !hasLoaded && error ? (
        <AdminUnavailableNotice
          title="Could not load platform activity"
          message={error}
          retrying={loading}
          onRetry={() => void fetchActivity(offset)}
        />
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchActivity(0);
            }}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6"
          >
            <input
              type="text"
              aria-label="Filter by event type"
              placeholder="Event type (e.g. application.submitted)"
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="field lg:col-span-2"
            />
            <select
              aria-label="Filter by entity type"
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              className="field"
            >
              <option value="">All entities</option>
              <option value="student_application">student_application</option>
              <option value="auth_session">auth_session</option>
              <option value="participant">participant</option>
              <option value="referral">referral</option>
              <option value="privacy_request">privacy_request</option>
              <option value="privacy_data_action">privacy_data_action</option>
            </select>
            <input
              type="text"
              aria-label="Filter by actor UUID"
              placeholder="Actor UUID"
              value={actorUserId}
              onChange={(e) => setActorUserId(e.target.value)}
              className="field"
            />
            <input
              type="date"
              aria-label="From date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="field"
            />
            <div className="flex gap-2">
              <input
                type="date"
                aria-label="To date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="field min-w-0 flex-1"
              />
              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary min-h-10 px-4 text-xs"
              >
                Go
              </button>
            </div>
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

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No matching audit events found.
                    </td>
                  </tr>
                ) : (
                  items.map((ev) => (
                    <tr key={ev.id} data-admin-activity-row={ev.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-slate-500">
                        {formatUtcTimestamp(ev.occurredAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {ev.eventType}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <span className="font-semibold">{ev.entityType}</span> ·{" "}
                        <span className="font-mono text-[11px]">{ev.entityId}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {ev.actorUserId || "system"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing {items.length} of {totalCount} event(s)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={offset === 0 || loading}
                onClick={() => void fetchActivity(Math.max(0, offset - limit))}
                className="btn btn-outline-dark min-h-9 px-3 text-xs disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={offset + limit >= totalCount || loading}
                onClick={() => void fetchActivity(offset + limit)}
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
