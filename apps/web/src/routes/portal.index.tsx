import { createFileRoute, Link, useLoaderData, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Plus,
  RefreshCw,
  User,
  Users,
} from "lucide-react";
import { PortalOverviewSkeleton } from "@/components/portal/PortalSkeletons";
import { destinations } from "@/data/content";
import { useTranslations } from "@/data/translations";
import { localizeTree } from "@/data/translations/localize";
import {
  applicationStatusBadgeClass,
  applicationStatusLabels,
  studentApplicationsCopy,
} from "@/lib/student-applications";
import { getMyStudentApplications } from "@/lib/student-applications.functions";

export const Route = createFileRoute("/portal/")({
  loader: () => getMyStudentApplications(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  pendingMs: 120,
  pendingMinMs: 250,
  pendingComponent: PortalOverviewSkeleton,
  component: PortalOverviewPage,
});

function PortalOverviewPage() {
  const { locale } = useTranslations();
  const router = useRouter();
  const shell = useLoaderData({ from: "/portal" });
  const applicationsState = Route.useLoaderData();
  const [retrying, setRetrying] = useState(false);
  const statusLabels = applicationStatusLabels[locale];
  const appCopy = studentApplicationsCopy[locale];
  const localizedDestinations = localizeTree(locale, destinations);

  if (shell.status !== "ready") return null;

  const { profile, email } = shell;
  const applicationsError = applicationsState.status === "unavailable";
  const applications = applicationsState.status === "ready" ? applicationsState.applications : [];
  const activeCount = applications.filter(
    (a) => !["enrolled", "not_eligible", "withdrawn"].includes(a.status),
  ).length;
  const offersOrEnrolled = applications.filter((a) =>
    ["offer_received", "enrolled"].includes(a.status),
  ).length;
  const profileComplete = Boolean(profile?.fullName && profile?.phone && profile?.nationality);
  const recentApplications = applications.slice(0, 4);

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
    <div data-portal-overview className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wider text-sky uppercase">Student Portal</p>
          <h1 className="mt-1 text-2xl font-bold text-navy sm:text-3xl">
            {profile?.fullName ? `Welcome back, ${profile.fullName}` : "Welcome to your portal"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{email}</p>
        </div>
        <Link
          to="/application"
          className="btn btn-primary min-h-11 gap-2 px-5 text-sm font-semibold"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>New application</span>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="text-xs font-medium text-muted-foreground">Total applications</p>
          <p className="mt-2 text-2xl font-bold text-navy">
            {applicationsError ? "—" : applications.length}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="text-xs font-medium text-muted-foreground">In progress</p>
          <p className="mt-2 text-2xl font-bold text-navy">
            {applicationsError ? "—" : activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="text-xs font-medium text-muted-foreground">Offers / Enrolled</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {applicationsError ? "—" : offersOrEnrolled}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="text-xs font-medium text-muted-foreground">Profile status</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-navy">
            {profileComplete ? (
              <>
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-600" />
                <span>Complete</span>
              </>
            ) : (
              <Link to="/portal/profile" className="text-sky underline underline-offset-4">
                Complete profile
              </Link>
            )}
          </p>
        </div>
      </div>

      {/* Recent Applications */}
      <section className="rounded-2xl border border-border bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-navy">Recent applications</h2>
          <Link
            to="/portal/applications"
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky hover:underline"
          >
            <span>View all</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>

        {applicationsError ? (
          <div
            role="alert"
            data-portal-overview-applications-error
            className="mt-4 flex flex-wrap items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50/70 p-5"
          >
            <div className="flex items-start gap-3">
              <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="text-sm font-semibold text-navy">{appCopy.unavailableTitle}</p>
                <p className="mt-1 text-xs text-muted-foreground">{appCopy.unavailableBody}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={retrying}
              onClick={() => void handleRetry()}
              className="btn btn-outline-dark min-h-9 gap-1.5 px-3.5 text-xs font-semibold"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`}
              />
              <span>{retrying ? appCopy.retryingBtn : appCopy.retryBtn}</span>
            </button>
          </div>
        ) : recentApplications.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-border bg-slate-50 p-6 text-center">
            <FileText aria-hidden="true" className="mx-auto h-7 w-7 text-muted-foreground" />
            <p className="mt-2 text-sm font-semibold text-navy">No applications submitted yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Start a university application request to track advisor updates right here.
            </p>
            <Link
              to="/application"
              className="btn btn-primary mt-4 min-h-10 gap-1.5 px-4 text-xs font-semibold"
            >
              <span>Start application</span>
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {recentApplications.map((app) => {
              const destName =
                localizedDestinations.find((d) => d.slug === app.destinationSlug)?.name ??
                app.destinationSlug;
              return (
                <li
                  key={app.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {app.reference}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${applicationStatusBadgeClass[app.status]}`}
                      >
                        {statusLabels[app.status]}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-navy">
                      {app.courseTitle || app.universityName || destName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[app.universityName, destName, app.intake].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Link
                    to="/portal/applications/$reference"
                    params={{ reference: app.reference }}
                    className="btn btn-outline-dark min-h-9 px-3 text-xs font-semibold"
                  >
                    View
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Quick Actions: Referral Programme & Profile */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-white p-6">
          <div className="flex items-center gap-2.5 text-navy">
            <Users aria-hidden="true" className="h-5 w-5 text-sky" />
            <h2 className="text-base font-bold">Student Referral Programme</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Refer friends who enrol through FranklyEdu Global, track referral status, and view
            eligible rewards. Participation is optional and separate from your applications.
          </p>
          <Link
            to="/portal/referrals"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky hover:underline"
          >
            <span>Open Referral Programme</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>

        <div className="rounded-2xl border border-border bg-white p-6">
          <div className="flex items-center gap-2.5 text-navy">
            <User aria-hidden="true" className="h-5 w-5 text-sky" />
            <h2 className="text-base font-bold">Student Profile &amp; Security</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Keep your contact details up to date to prefill future university applications, and
            manage active sessions on your devices.
          </p>
          <div className="mt-4 flex flex-wrap gap-4">
            <Link
              to="/portal/profile"
              className="inline-flex items-center gap-1 text-sm font-semibold text-sky hover:underline"
            >
              <span>Edit Profile</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <Link
              to="/portal/account"
              className="inline-flex items-center gap-1 text-sm font-semibold text-navy hover:underline"
            >
              <span>Manage Sessions</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
