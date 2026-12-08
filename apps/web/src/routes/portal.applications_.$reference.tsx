import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { PortalApplicationDetailSkeleton } from "@/components/portal/PortalSkeletons";
import { destinations } from "@/data/content";
import { whatsappLink } from "@/data/site";
import { useTranslations } from "@/data/translations";
import { localizeTree } from "@/data/translations/localize";
import {
  applicationStatusBadgeClass,
  applicationStatusLabels,
  studentApplicationsCopy,
} from "@/lib/student-applications";
import { getMyStudentApplicationDetail } from "@/lib/student-applications.functions";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/portal/applications_/$reference")({
  loader: async ({ params }) => {
    const state = await getMyStudentApplicationDetail({ data: params.reference });
    if (state.status === "unauthenticated") {
      throw redirect({
        to: "/login",
        search: { next: `/portal/applications/${params.reference}` },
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
  pendingComponent: PortalApplicationDetailSkeleton,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: ({ params }) =>
    pageMeta(`Application ${params.reference}`, "University application status and timeline.", {
      path: `/portal/applications/${params.reference}`,
      noindex: true,
    }),
  component: PortalApplicationDetailPage,
});

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} · ${hours}:${minutes} UTC`;
}

function PortalApplicationDetailPage() {
  const { locale, portal } = useTranslations();
  const router = useRouter();
  const data = Route.useLoaderData();
  const [retrying, setRetrying] = useState(false);
  const copy = studentApplicationsCopy[locale];
  const statusLabels = applicationStatusLabels[locale];
  const localizedDestinations = localizeTree(locale, destinations);

  const checklistLabels: Record<string, string> = {
    passport: portal.application.form.documentsList.passport,
    transcripts: portal.application.form.documentsList.transcripts,
    english_proficiency: portal.application.form.documentsList.englishProficiency,
    sop: portal.application.form.documentsList.sop,
  };

  if (data.status === "not-found" || data.status === "unavailable") {
    const isError = data.status === "unavailable";
    return (
      <div
        role={isError ? "alert" : undefined}
        className={`grid gap-4 rounded-2xl border bg-white p-6 ${isError ? "border-rose-200" : "border-border"}`}
      >
        <div className="flex items-start gap-3">
          {isError && (
            <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          )}
          <div>
            <h1 className="text-xl font-bold text-navy">
              {isError ? copy.unavailableTitle : copy.notFoundTitle}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {isError ? copy.unavailableBody : copy.notFoundBody}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isError && (
            <button
              type="button"
              disabled={retrying}
              onClick={async () => {
                if (retrying) return;
                setRetrying(true);
                try {
                  await router.invalidate();
                } finally {
                  setRetrying(false);
                }
              }}
              className="btn btn-primary min-h-11 gap-2 px-5 text-sm font-semibold"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`}
              />
              <span>{retrying ? copy.retryingBtn : copy.retryBtn}</span>
            </button>
          )}
          <Link
            to="/portal/applications"
            className="btn btn-outline-dark min-h-11 gap-2 px-5 text-sm font-semibold"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            <span>{copy.backToList}</span>
          </Link>
        </div>
      </div>
    );
  }

  if (data.status !== "ready") return null;

  const { application } = data;
  const destinationName =
    localizedDestinations.find((d) => d.slug === application.destinationSlug)?.name ??
    application.destinationSlug;
  const checklistEntries = Object.entries(application.documentChecklist);

  const whatsappMessage = `${portal.application.whatsappIntro}\n\n${copy.referenceLabel}: ${application.reference}\n${portal.application.form.summaryLabels.university}: ${application.universityName ?? destinationName}\n${portal.application.form.summaryLabels.programme}: ${application.courseTitle ?? "—"}\n${copy.intakeLabel}: ${application.intake}`;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/portal/applications"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy underline underline-offset-4 hover:text-sky"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>{copy.backToList}</span>
        </Link>
        <span
          data-application-detail-status
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${applicationStatusBadgeClass[application.status]}`}
        >
          {statusLabels[application.status]}
        </span>
      </div>

      <div>
        <p className="font-mono text-xs font-semibold text-sky">{application.reference}</p>
        <h1 className="mt-1 text-2xl font-bold text-navy">
          {application.courseTitle || application.universityName || destinationName}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {[application.universityName, destinationName, application.intake]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      {application.advisorNote && (
        <div className="rounded-2xl border border-sky/25 bg-sky/5 p-5">
          <p className="text-xs font-semibold tracking-wider text-sky uppercase">
            {copy.advisorUpdateLabel}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-navy">{application.advisorNote}</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-white p-6 lg:col-span-2">
          <h2 className="text-lg font-bold text-navy">{copy.detailsTitle}</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            {[
              [copy.referenceLabel, application.reference],
              [portal.application.form.summaryLabels.destination, destinationName],
              [portal.application.form.summaryLabels.university, application.universityName],
              [portal.application.form.summaryLabels.programme, application.courseTitle],
              [copy.levelLabel, application.studyLevel],
              [copy.intakeLabel, application.intake],
              [portal.application.form.summaryLabels.name, application.applicantName],
              [portal.application.form.summaryLabels.email, application.applicantEmail],
              [portal.application.form.summaryLabels.phone, application.applicantPhone],
              [portal.application.form.summaryLabels.nationality, application.applicantNationality],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl bg-slate-50 p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium break-words text-navy">{value || "—"}</dd>
              </div>
            ))}
          </dl>

          {application.applicantNotes && (
            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
              <p className="text-xs text-muted-foreground">{copy.notesLabel}</p>
              <p className="mt-1 whitespace-pre-wrap text-navy">{application.applicantNotes}</p>
            </div>
          )}

          {checklistEntries.length > 0 && (
            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-bold text-navy">{copy.checklistTitle}</h3>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {checklistEntries.map(([key, ready]) => (
                  <li
                    key={key}
                    className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    {ready ? (
                      <CheckCircle2
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-emerald-600"
                      />
                    ) : (
                      <Circle
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                      />
                    )}
                    <span className="flex-1 text-navy">{checklistLabels[key] ?? key}</span>
                    <span className="text-muted-foreground">
                      {ready ? copy.checklistReady : copy.checklistPending}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="grid content-start gap-6">
          <div className="rounded-2xl border border-border bg-white p-6">
            <h2 className="text-lg font-bold text-navy">{copy.timelineTitle}</h2>
            <ol data-application-timeline className="mt-4 space-y-4">
              {application.statusHistory.map((item) => (
                <li key={item.id} className="relative border-l-2 border-sky/30 pl-4 pb-1 last:pb-0">
                  <span className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-sky" />
                  <p className="text-sm font-semibold text-navy">{statusLabels[item.toStatus]}</p>
                  {item.visibleNote && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{item.visibleNote}</p>
                  )}
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Clock aria-hidden="true" className="h-3 w-3" />
                    <span>{formatTimestamp(item.createdAt)}</span>
                  </p>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-sky/20 bg-sky/5 p-5">
            <p className="text-sm font-bold text-navy">{copy.whatsappHandoffTitle}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {copy.whatsappHandoffBody}
            </p>
            <a
              href={whatsappLink(whatsappMessage)}
              target="_blank"
              rel="noreferrer"
              data-application-detail-whatsapp
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-navy underline underline-offset-4 hover:text-sky"
            >
              <span>{copy.whatsappHandoffBtn}</span>
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
