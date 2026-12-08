import { createFileRoute, Link, useLoaderData, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Laptop,
  LogOut,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { PortalFormSkeleton } from "@/components/portal/PortalSkeletons";
import { logOutReferral } from "@/lib/referral-auth.functions";
import {
  getMyPlatformSessions,
  revokeMyOtherPlatformSessions,
  revokeMyPlatformSession,
} from "@/lib/student-portal.functions";
import type { PlatformAuthSessionItem } from "@/lib/student-portal.server";

export const Route = createFileRoute("/portal/account")({
  loader: () => getMyPlatformSessions(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 120,
  pendingMinMs: 250,
  pendingComponent: PortalFormSkeleton,
  component: PortalAccountPage,
});

function formatUtcTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const h = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} · ${h}:${min} UTC`;
}

function summarizeUserAgent(ua: string | null): string {
  if (!ua) return "Browser session";
  if (ua.includes("Chrome") && !ua.includes("Edg")) return "Chrome browser";
  if (ua.includes("Safari") && !ua.includes("Chrome")) return "Safari browser";
  if (ua.includes("Firefox")) return "Firefox browser";
  if (ua.includes("Edg")) return "Microsoft Edge";
  return ua.slice(0, 60);
}

function PortalAccountPage() {
  const shell = useLoaderData({ from: "/portal" });
  const sessionsState = Route.useLoaderData();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<PlatformAuthSessionItem[]>(
    sessionsState.status === "ready" ? sessionsState.sessions : [],
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (shell.status !== "ready") return null;

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  async function handleRevokeSession(sessionId: string, isCurrent: boolean) {
    setBusyId(sessionId);
    setNotice(null);
    setError(null);
    try {
      const result = await revokeMyPlatformSession({ data: sessionId });
      if (result.status === "revoked") {
        if (isCurrent) {
          await logOutReferral();
          await navigate({ to: "/login", replace: true });
          return;
        }
        setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
        setNotice("Session signed out.");
      } else {
        setError("Could not revoke that session right now. Please try again.");
      }
    } catch {
      setError("Could not revoke that session right now. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeOthers() {
    if (revokingOthers) return;
    setRevokingOthers(true);
    setNotice(null);
    setError(null);
    try {
      const result = await revokeMyOtherPlatformSessions();
      if (result.status === "revoked") {
        setSessions((prev) => prev.filter((s) => s.isCurrent));
        setNotice(
          result.revokedCount > 0
            ? `Signed out ${result.revokedCount} other session${result.revokedCount === 1 ? "" : "s"}.`
            : "No other active sessions were found.",
        );
      } else {
        setError("Could not sign out other sessions right now.");
      }
    } catch {
      setError("Could not sign out other sessions right now.");
    } finally {
      setRevokingOthers(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logOutReferral();
    } finally {
      setSigningOut(false);
      await navigate({ to: "/login", replace: true });
    }
  }

  return (
    <div data-portal-account className="grid max-w-3xl gap-6">
      <div>
        <p className="text-xs font-semibold tracking-wider text-sky uppercase">Student Portal</p>
        <h1 className="mt-1 text-2xl font-bold text-navy">Account &amp; Security</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your password and active sessions across your devices.
        </p>
      </div>

      {/* Account Status */}
      <section className="rounded-2xl border border-border bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Account email
            </p>
            <p className="mt-1 font-semibold break-all text-navy">{shell.email}</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-emerald-700">
              <ShieldCheck aria-hidden="true" className="h-4 w-4" />
              <span>{shell.emailVerified ? "Email verified" : "Verification pending"}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/referrals/recovery"
              className="btn btn-outline-dark min-h-10 gap-1.5 px-4 text-xs font-semibold"
            >
              <KeyRound aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Reset password</span>
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="btn btn-outline-dark min-h-10 gap-1.5 px-4 text-xs font-semibold"
            >
              <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Active Sessions */}
      <section data-portal-sessions className="rounded-2xl border border-border bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-navy">Active sessions</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Revoking a session signs that device out immediately on its next request.
            </p>
          </div>
          {otherSessionsCount > 0 && (
            <button
              type="button"
              disabled={revokingOthers}
              data-revoke-other-sessions-btn
              onClick={() => void handleRevokeOthers()}
              className="btn btn-outline-dark min-h-10 px-4 text-xs font-semibold"
            >
              {revokingOthers ? "Signing out..." : `Sign out other devices (${otherSessionsCount})`}
            </button>
          )}
        </div>

        {notice && (
          <div
            role="status"
            data-sessions-notice
            className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
          >
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
          >
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {sessionsState.status === "unavailable" ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Active sessions are temporarily unavailable. Please refresh in a moment.
          </p>
        ) : sessions.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No active sessions found.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {sessions.map((session) => (
              <li
                key={session.sessionId}
                data-session-row={session.sessionId}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-navy">
                    <Laptop aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-navy">
                        {summarizeUserAgent(session.userAgent)}
                      </p>
                      {session.isCurrent && (
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          Current session
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Started {formatUtcTimestamp(session.createdAt)}
                    </p>
                  </div>
                </div>
                {!session.isCurrent && (
                  <button
                    type="button"
                    disabled={busyId === session.sessionId}
                    data-revoke-session-btn={session.sessionId}
                    onClick={() => void handleRevokeSession(session.sessionId, false)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                  >
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{busyId === session.sessionId ? "Revoking..." : "Revoke"}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
