import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { brand } from "@/data/site";
import { getParticipantDashboard, logOutReferral } from "@/lib/referral-auth.functions";
import type { ParticipantDashboard } from "@/lib/referral-auth.server";
import { pageMeta } from "@/lib/seo";
import {
  ParticipantPageSkeleton,
  ParticipantShell,
  ParticipantUnavailableCard,
} from "@/components/participant/ParticipantShell";
import { ParticipantOverviewContent } from "@/components/participant/ParticipantOverviewContent";
import { ParticipantWorkspaceProvider } from "@/components/participant/ParticipantWorkspaceContext";
import type { ParticipantWorkspaceState } from "@/lib/participant-workspace";

export const Route = createFileRoute("/participant")({
  loader: async () => {
    const state = await getParticipantDashboard();
    if (state === "signed-out") throw redirect({ to: "/login", search: { next: "/participant" } });
    if (state === "registration-required") throw redirect({ to: "/portal/referrals" });
    return state;
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  pendingMs: 200,
  pendingComponent: ParticipantLoadingShell,
  errorComponent: ParticipantRouteError,
  head: () =>
    pageMeta("Participant Portal", "FranklyEdu Student Referral Programme participant workspace.", {
      noindex: true,
    }),
  component: ParticipantLayoutRoute,
});

type DashboardState =
  ParticipantDashboard | "signed-in" | "signed-out" | "registration-required" | "unavailable";

const refreshIntervalMs = 60_000;
const refreshTimeoutMs = 90_000;
const maxRefreshBackoffMs = 600_000;

function loadParticipantDashboard(signal: AbortSignal) {
  return getParticipantDashboard({ signal });
}

function useLiveParticipantState({
  initialState,
  load,
  onSignedOut,
  onRegistrationRequired,
}: {
  initialState: DashboardState;
  load: (signal: AbortSignal) => Promise<DashboardState>;
  onSignedOut: () => void;
  onRegistrationRequired?: () => void;
}) {
  const [state, setState] = useState<ParticipantWorkspaceState>(initialState);
  const refreshTiming = useRef({ nextRefreshAt: 0, failures: 0 });
  const request = useRef<AbortController | undefined>(undefined);
  const schedule = useRef<(() => void) | undefined>(undefined);

  const retry = useCallback(() => {
    refreshTiming.current.failures = 0;
    refreshTiming.current.nextRefreshAt = 0;
    setState("loading");
    schedule.current?.();
  }, []);

  useEffect(() => {
    let active = true;
    let expired = initialState === "signed-out";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timing = refreshTiming.current;
    if (!timing.nextRefreshAt) {
      timing.failures = initialState === "unavailable" ? 1 : 0;
      timing.nextRefreshAt =
        Date.now() + (timing.failures ? refreshIntervalMs * 2 : refreshIntervalMs);
    }
    setState(initialState);

    const recordFailure = () => {
      timing.failures = Math.min(timing.failures + 1, 4);
      timing.nextRefreshAt =
        Date.now() + Math.min(refreshIntervalMs * 2 ** timing.failures, maxRefreshBackoffMs);
    };

    const scheduleRefresh = () => {
      clearTimeout(timer);
      if (!active || expired || request.current || document.visibilityState !== "visible") return;
      timer = setTimeout(() => void refresh(), Math.max(0, timing.nextRefreshAt - Date.now()));
    };

    const refresh = async () => {
      if (!active || expired || request.current || document.visibilityState !== "visible") return;
      if (Date.now() < timing.nextRefreshAt) {
        scheduleRefresh();
        return;
      }
      const current = new AbortController();
      request.current = current;
      timing.nextRefreshAt = Date.now() + refreshIntervalMs;
      const timeout = setTimeout(() => {
        if (active && !current.signal.aborted) {
          console.error(JSON.stringify({ event: "participant_dashboard_refresh_timeout" }));
          setState("unavailable");
          recordFailure();
          current.abort();
        }
      }, refreshTimeoutMs);
      try {
        const result = await load(current.signal);
        if (!active || current.signal.aborted) return;
        if (result === "signed-out") {
          expired = true;
          setState("signed-out");
          onSignedOut();
        } else if (result === "registration-required") {
          expired = true;
          setState("registration-required");
          onRegistrationRequired?.();
        } else if (typeof result === "object") {
          timing.failures = 0;
          timing.nextRefreshAt = Date.now() + refreshIntervalMs;
          setState(result);
        } else {
          recordFailure();
          setState("unavailable");
        }
      } catch {
        if (active && !current.signal.aborted) {
          console.error(JSON.stringify({ event: "participant_dashboard_refresh_failed" }));
          recordFailure();
          setState("unavailable");
        }
      } finally {
        clearTimeout(timeout);
        if (request.current === current) request.current = undefined;
        schedule.current?.();
      }
    };

    const onVisibilityChange = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") {
        request.current?.abort();
      } else if (!expired) {
        setState((previous) => (previous === "unavailable" ? previous : "loading"));
        scheduleRefresh();
      }
    };
    schedule.current = scheduleRefresh;
    document.addEventListener("visibilitychange", onVisibilityChange);
    scheduleRefresh();
    return () => {
      active = false;
      clearTimeout(timer);
      schedule.current = undefined;
      request.current?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [initialState, load, onSignedOut, onRegistrationRequired]);

  return { state, retry };
}

function ParticipantLayoutRoute() {
  const initialState = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const logout = useServerFn(logOutReferral);
  const [logoutError, setLogoutError] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const onSignedOut = useCallback(() => {
    void navigate({ to: "/login", replace: true }).catch(() => {
      console.error(JSON.stringify({ event: "participant_dashboard_redirect_failed" }));
    });
  }, [navigate]);

  const onRegistrationRequired = useCallback(() => {
    void navigate({ to: "/portal/referrals", replace: true }).catch(() => {
      console.error(JSON.stringify({ event: "participant_registration_redirect_failed" }));
    });
  }, [navigate]);

  const onLogout = useCallback(async () => {
    setLogoutError(false);
    setIsLoggingOut(true);
    try {
      if ((await logout()) === "signed-out") {
        await navigate({ to: "/login", replace: true });
      } else {
        setLogoutError(true);
      }
    } catch {
      setLogoutError(true);
    } finally {
      setIsLoggingOut(false);
    }
  }, [logout, navigate]);

  const { state, retry } = useLiveParticipantState({
    initialState,
    load: loadParticipantDashboard,
    onSignedOut,
    onRegistrationRequired,
  });

  const overview = typeof state === "object" ? state : null;

  return (
    <ParticipantWorkspaceProvider
      value={{
        state,
        overview,
        onRetry: retry,
        onLogout,
        logoutError,
        isLoggingOut,
      }}
    >
      <ParticipantShell
        overview={overview}
        onLogout={onLogout}
        logoutError={logoutError}
        isLoggingOut={isLoggingOut}
      >
        <Outlet />
      </ParticipantShell>
    </ParticipantWorkspaceProvider>
  );
}

/**
 * Preserved export for unit tests and polling/visibility smoke tests.
 */
export function ParticipantDashboardLive({
  initialState,
  load,
  onSignedOut,
  onRegistrationRequired,
  onLogout,
  logoutError = false,
  isLoggingOut = false,
}: {
  initialState: DashboardState;
  load: (signal: AbortSignal) => Promise<DashboardState>;
  onSignedOut: () => void;
  onRegistrationRequired?: () => void;
  onLogout?: () => void;
  logoutError?: boolean;
  isLoggingOut?: boolean;
}) {
  const { state, retry } = useLiveParticipantState({
    initialState,
    load,
    onSignedOut,
    ...(onRegistrationRequired ? { onRegistrationRequired } : {}),
  });

  if (state === "loading") {
    return <ParticipantLoadingShell />;
  }

  return (
    <ParticipantDashboardView
      state={state}
      {...(onLogout ? { onLogout } : {})}
      logoutError={logoutError}
      isLoggingOut={isLoggingOut}
      onRetry={retry}
    />
  );
}

/**
 * Preserved export for unit tests and overview rendering.
 */
export function ParticipantDashboardView({
  state,
  onLogout,
  onRetry,
  logoutError = false,
  isLoggingOut = false,
}: {
  state: DashboardState;
  onLogout?: () => void;
  onRetry?: () => void;
  logoutError?: boolean;
  isLoggingOut?: boolean;
}) {
  const overview = typeof state === "object" ? state : null;

  return (
    <ParticipantShell
      overview={overview}
      onLogout={onLogout}
      logoutError={logoutError}
      isLoggingOut={isLoggingOut}
    >
      {overview ? (
        <ParticipantOverviewContent overview={overview} />
      ) : (
        <ParticipantUnavailableCard onRetry={onRetry} signedOut={state === "signed-out"} />
      )}
    </ParticipantShell>
  );
}

function ParticipantLoadingShell() {
  return (
    <ParticipantShell overview={null}>
      <ParticipantPageSkeleton />
    </ParticipantShell>
  );
}

function ParticipantRouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
      <section
        role="alert"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <img
          src={brand.markImage}
          alt={brand.name}
          width={brand.markWidth}
          height={brand.markHeight}
          className="h-12 w-auto"
        />
        <h1 className="mt-5 font-display text-2xl font-bold text-slate-900">
          Participant portal unavailable
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Your workspace could not be loaded safely. Retry below, or return to the login page.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              void router.invalidate();
              reset();
            }}
            className="btn btn-primary min-h-11 px-4 text-sm"
          >
            Try again
          </button>
          <Link
            to="/login"
            className="btn min-h-11 border border-slate-200 bg-white px-4 text-sm text-navy hover:bg-slate-50"
          >
            Return to login
          </Link>
        </div>
      </section>
    </main>
  );
}
