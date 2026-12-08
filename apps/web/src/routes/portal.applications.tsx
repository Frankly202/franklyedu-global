import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { AlertCircle, ArrowRight, FileText, Plus, RefreshCw } from "lucide-react";
import { PortalApplicationsSkeleton } from "@/components/portal/PortalSkeletons";
import { destinations } from "@/data/content";
import { useTranslations } from "@/data/translations";
import { localizeTree } from "@/data/translations/localize";
import {
  applicationStatusBadgeClass,
  applicationStatusLabels,
  studentApplicationsCopy,
} from "@/lib/student-applications";
import { getMyStudentApplications } from "@/lib/student-applications.functions";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/portal/applications")({
  loader: async () => {
    const state = await getMyStudentApplications();
    if (state.status === "unauthenticated") {
      throw redirect({
        to: "/login",
        search: { next: "/portal/applications" },
        statusCode: 307,
      });
    }
    return state;
  },
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 120,
  pendingMinMs: 250,
  pendingComponent: PortalApplicationsSkeleton,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta("My Applications", "Track your university application requests.", {
      path: "/portal/applications",
      noindex: true,
    }),
  component: PortalApplicationsPage,
});

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function PortalApplicationsPage() {
  const { locale } = useTranslations();
  const router = useRouter();
  const data = Route.useLoaderData();
  const [retrying, setRetrying] = useState(false);
  const copy = studentApplicationsCopy[locale];
  const statusLabels = applicationStatusLabels[locale];
  const localizedDestinations = localizeTree(locale, destinations);

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await router.invalidate();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wider text-sky uppercase">{copy.eyebrow}</p>
          <h1 className="mt-1 text-2xl font-bold text-navy">{copy.listTitle}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.listSubtitle}</p>
        </div>
        <Link
          to="/portal/applications/new"
          data-portal-new-application
          className="btn btn-primary min-h-11 gap-2 px-5 text-sm font-semibold"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>{copy.newApplicationBtn}</span>
        </Link>
      </div>

      {data.status === "unavailable" ? (
        <div
          role="alert"
          data-portal-applications-error
          className="rounded-2xl border border-rose-200 bg-white p-6 sm:p-8"
        >
          <div className="flex items-start gap-3">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-navy">{copy.unavailableTitle}</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{copy.unavailableBody}</p>
              <button
                type="button"
                disabled={retrying}
                data-portal-applications-retry
                onClick={() => void handleRetry()}
                className="btn btn-primary mt-4 min-h-10 gap-2 px-4 text-sm font-semibold"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`}
                />
                <span>{retrying ? copy.retryingBtn : copy.retryBtn}</span>
              </button>
            </div>
          </div>
        </div>
      ) : data.status === "ready" && data.applications.length === 0 ? (
        <div
          data-portal-applications-empty
          className="rounded-2xl border border-border bg-white p-8 text-center"
        >
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-sky/10 text-sky">
            <FileText aria-hidden="true" className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-xl font-bold text-navy">{copy.emptyTitle}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{copy.emptyBody}</p>
          <Link
            to="/portal/applications/new"
            className="btn btn-primary mt-6 min-h-11 gap-2 px-5 text-sm font-semibold"
          >
            <span>{copy.startFirstBtn}</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      ) : data.status === "ready" ? (
        <ul data-portal-applications-list className="grid gap-4">
          {data.applications.map((app) => {
            const destinationName =
              localizedDestinations.find((d) => d.slug === app.destinationSlug)?.name ??
              app.destinationSlug;
            return (
              <li
                key={app.id}
                data-application-card={app.reference}
                className="rounded-2xl border border-border bg-white p-5 transition-shadow hover:shadow-panel sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {app.reference}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${applicationStatusBadgeClass[app.status]}`}
                      >
                        {statusLabels[app.status]}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-navy">
                      {app.courseTitle || app.universityName || destinationName}
                    </h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {[app.universityName, destinationName, app.intake]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Link
                    to="/portal/applications/$reference"
                    params={{ reference: app.reference }}
                    className="btn btn-outline-dark min-h-10 gap-1.5 px-4 text-xs font-semibold sm:text-sm"
                  >
                    <span>{copy.viewDetailsBtn}</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </div>

                {app.advisorNote && (
                  <div className="mt-4 rounded-xl border border-sky/20 bg-sky/5 px-3.5 py-2.5 text-xs text-navy">
                    <span className="font-semibold">{copy.advisorUpdateLabel}: </span>
                    <span>{app.advisorNote}</span>
                  </div>
                )}

                <p className="mt-3 text-xs text-muted-foreground">
                  {copy.submittedOnLabel}: {formatShortDate(app.createdAt)}
                </p>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
