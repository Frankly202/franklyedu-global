import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Lock,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
import { PageHero, Section } from "@/components/site/Section";
import { courses, destinations, universities } from "@/data/content";
import { whatsappLink } from "@/data/site";
import { useTranslations } from "@/data/translations";
import { localizeTree } from "@/data/translations/localize";
import { buildApplicationRedirectPath } from "@/lib/auth-redirect";
import { getApplicationAuthContext } from "@/lib/platform-account.functions";
import {
  normalizeStudyLevel,
  studentApplicationsCopy,
  type StudentApplicationSubmissionResult,
} from "@/lib/student-applications";
import { submitMyStudentApplication } from "@/lib/student-applications.functions";
import { pageMeta } from "@/lib/seo";

type Search = { university?: string | undefined; course?: string | undefined };

const applicationAuthGateCopy = {
  en: {
    verifyEyebrow: "Email verification required",
    accountEyebrow: "Student account required",
    verifyTitle: "Verify your email to submit an application",
    accountTitle: "Sign in or create an account to apply",
    verifyDescription:
      "Please confirm the verification link sent to your email address before submitting a university application request.",
    accountDescription:
      "University application requests are linked to your FranklyEdu Global student account so we can protect your personal details and keep your application status up to date.",
    savedSelectionLabel: "Selected study option (saved for after sign-in)",
    whatsappPrompt: "Have a quick general question before applying?",
    whatsappLinkLabel: "Message us on WhatsApp",
  },
  tr: {
    verifyEyebrow: "E-posta doğrulaması gerekli",
    accountEyebrow: "Öğrenci hesabı gerekli",
    verifyTitle: "Başvuru göndermek için e-postanızı doğrulayın",
    accountTitle: "Başvurmak için giriş yapın veya hesap oluşturun",
    verifyDescription:
      "Üniversite başvuru talebi göndermeden önce lütfen e-posta adresinize gönderilen doğrulama bağlantısını onaylayın.",
    accountDescription:
      "Üniversite başvuru talepleri, kişisel bilgilerinizi korumak ve başvuru durumunuzu güncel tutmak için FranklyEdu Global öğrenci hesabınıza bağlanır.",
    savedSelectionLabel: "Seçilen eğitim seçeneği (giriş sonrası için kaydedildi)",
    whatsappPrompt: "Başvurmadan önce hızlı bir genel sorunuz mu var?",
    whatsappLinkLabel: "WhatsApp üzerinden bize yazın",
  },
  fr: {
    verifyEyebrow: "Vérification de l’e-mail requise",
    accountEyebrow: "Compte étudiant requis",
    verifyTitle: "Vérifiez votre e-mail pour soumettre une candidature",
    accountTitle: "Connectez-vous ou créez un compte pour postuler",
    verifyDescription:
      "Veuillez confirmer le lien de vérification envoyé à votre adresse e-mail avant de soumettre une demande de candidature universitaire.",
    accountDescription:
      "Les demandes de candidature universitaire sont associées à votre compte étudiant FranklyEdu Global afin de protéger vos informations personnelles et de suivre l’état de votre dossier.",
    savedSelectionLabel: "Option d’étude sélectionnée (conservée après connexion)",
    whatsappPrompt: "Vous avez une question générale avant de postuler ?",
    whatsappLinkLabel: "Écrivez-nous sur WhatsApp",
  },
  sw: {
    verifyEyebrow: "Uthibitisho wa barua pepe unahitajika",
    accountEyebrow: "Akaunti ya mwanafunzi inahitajika",
    verifyTitle: "Thibitisha barua pepe yako ili kuwasilisha maombi",
    accountTitle: "Ingia au fungua akaunti ili kuomba",
    verifyDescription:
      "Tafadhali thibitisha kiungo kilichotumwa kwenye barua pepe yako kabla ya kuwasilisha ombi la chuo kikuu.",
    accountDescription:
      "Maombi ya vyuo vikuu yanaunganishwa na akaunti yako ya mwanafunzi ya FranklyEdu Global ili kulinda taarifa zako binafsi na kufuatilia hali ya maombi yako.",
    savedSelectionLabel: "Chaguo la masomo lililohifadhiwa (baada ya kuingia)",
    whatsappPrompt: "Una swali la haraka la jumla kabla ya kuomba?",
    whatsappLinkLabel: "Tutumie ujumbe kupitia WhatsApp",
  },
} as const;

function createSubmissionIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `app-${crypto.randomUUID()}`;
  }
  return `app-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export const Route = createFileRoute("/application")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    university: typeof s["university"] === "string" ? s["university"] : undefined,
    course: typeof s["course"] === "string" ? s["course"] : undefined,
  }),
  loader: () => getApplicationAuthContext(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta(
      "Start Your Application",
      "Sign in or create a FranklyEdu Global student account to submit and track your university application request.",
      { path: "/application" },
    ),
  component: ApplicationPage,
});

function ApplicationPage() {
  const { common, portal, locale } = useTranslations();
  const authContext = Route.useLoaderData();
  const localizedDestinations = localizeTree(locale, destinations);
  const localizedUniversities = localizeTree(locale, universities);
  const localizedCourses = localizeTree(locale, courses);
  const search = Route.useSearch();
  const requestedCourse = localizedCourses.find((c) => c.slug === search.course);
  const requestedUniversity = localizedUniversities.find((u) => u.slug === search.university);
  const presetCourse =
    requestedCourse &&
    (!requestedUniversity || requestedCourse.universitySlug === requestedUniversity.slug)
      ? requestedCourse
      : undefined;
  const presetUni =
    requestedUniversity ?? universities.find((u) => u.slug === presetCourse?.universitySlug);

  const nextPath = buildApplicationRedirectPath(presetUni?.slug, presetCourse?.slug);
  const gateCopy = applicationAuthGateCopy[locale];
  const appCopy = studentApplicationsCopy[locale];
  const isAuthenticatedVerified = authContext.status === "signed-in" && authContext.emailVerified;
  const needsEmailVerification = authContext.status === "signed-in" && !authContext.emailVerified;

  const steps = [
    portal.application.steps.details,
    portal.application.steps.studyPlan,
    portal.application.steps.documents,
    portal.application.steps.review,
  ];

  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: authContext.status === "signed-in" ? (authContext.profile?.fullName ?? "") : "",
    email: authContext.status === "signed-in" ? authContext.email : "",
    phone: authContext.status === "signed-in" ? (authContext.profile?.phone ?? "") : "",
    nationality: authContext.status === "signed-in" ? (authContext.profile?.nationality ?? "") : "",
    destination: presetUni?.countrySlug ?? "",
    university: presetUni?.slug ?? "",
    course: presetCourse?.slug ?? "",
    intake: "",
    notes: "",
  });
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    passport: false,
    transcripts: false,
    english_proficiency: false,
    sop: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedApplication, setSubmittedApplication] =
    useState<StudentApplicationSubmissionResult | null>(null);
  const idempotencyKeyRef = useRef<string>(createSubmissionIdempotencyKey());

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setSubmitError(null);
      setForm((f) => ({ ...f, [k]: e.target.value }));
    };

  const uniOptions = localizedUniversities.filter(
    (u) => !form.destination || u.countrySlug === form.destination,
  );
  const courseOptions = localizedCourses.filter(
    (c) => !form.university || c.universitySlug === form.university,
  );

  const requiredDocuments: Array<{ key: string; label: string }> = [
    { key: "passport", label: portal.application.form.documentsList.passport },
    { key: "transcripts", label: portal.application.form.documentsList.transcripts },
    {
      key: "english_proficiency",
      label: portal.application.form.documentsList.englishProficiency,
    },
    { key: "sop", label: portal.application.form.documentsList.sop },
  ];

  const selectedCourse = localizedCourses.find((c) => c.slug === form.course);
  const selectedUniversity = localizedUniversities.find(
    (u) => u.slug === (form.university || selectedCourse?.universitySlug),
  );
  const selectedIntake =
    form.intake === "January 2027"
      ? portal.application.form.intakeOptions.jan2027
      : form.intake === "February 2027"
        ? portal.application.form.intakeOptions.feb2027
        : form.intake;

  const createWhatsAppHandoffMessage = (reference: string) => {
    const labels = portal.application.form.summaryLabels;
    const details: Array<[string, string | undefined]> = [
      [appCopy.referenceLabel, reference],
      [labels.name, form.name.trim()],
      [labels.email, form.email.trim()],
      [labels.destination, localizedDestinations.find((d) => d.slug === form.destination)?.name],
      [labels.university, selectedUniversity?.name],
      [labels.programme, selectedCourse?.title],
      [labels.intake, selectedIntake],
    ];

    return `${portal.application.whatsappIntro}\n\n${details
      .filter(([, value]) => value)
      .map(([label, value]) => `${label}: ${value}`)
      .join("\n")}`;
  };

  async function handleFinalSubmit() {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitMyStudentApplication({
        data: {
          idempotencyKey: idempotencyKeyRef.current,
          destinationSlug: form.destination,
          universitySlug: form.university || selectedUniversity?.slug || null,
          courseSlug: form.course || null,
          universityName: selectedUniversity?.name ?? null,
          courseTitle: selectedCourse?.title ?? null,
          studyLevel: normalizeStudyLevel(selectedCourse?.level),
          intake: form.intake,
          applicantName: form.name.trim(),
          applicantPhone: form.phone.trim(),
          applicantNationality: form.nationality.trim(),
          documentChecklist: checklist,
          applicantNotes: form.notes.trim() || null,
          locale,
        },
      });

      if (result.status === "submitted") {
        setSubmittedApplication(result.application);
        idempotencyKeyRef.current = createSubmissionIdempotencyKey();
        return;
      }

      if (result.status === "duplicate") {
        idempotencyKeyRef.current = createSubmissionIdempotencyKey();
        setSubmitError(appCopy.duplicateError);
      } else if (result.status === "rate-limited") {
        idempotencyKeyRef.current = createSubmissionIdempotencyKey();
        setSubmitError(appCopy.rateLimitError);
      } else if (result.status === "email-unverified") {
        setSubmitError(appCopy.emailUnverifiedError);
      } else if (result.status === "suspended") {
        setSubmitError(appCopy.suspendedError);
      } else {
        setSubmitError(appCopy.genericError);
      }
    } catch {
      setSubmitError(appCopy.genericError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHero
        breadcrumbs={[{ label: common.footer.startApplication }]}
        eyebrow={portal.application.eyebrow}
        title={portal.application.defaultTitle}
        subtitle={
          presetUni
            ? `${portal.application.applyingTo} ${presetUni.name}${presetCourse ? ` — ${presetCourse.title}` : ""}.`
            : portal.application.defaultSubtitle
        }
      />
      <Section>
        <div className="mx-auto max-w-3xl">
          {!isAuthenticatedVerified ? (
            <div
              data-application-auth-gate
              className="card-light rounded-2xl border border-border p-6 shadow-panel sm:p-8"
            >
              <div className="flex items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-navy text-white">
                  {needsEmailVerification ? (
                    <MailCheck aria-hidden="true" className="h-6 w-6" />
                  ) : (
                    <Lock aria-hidden="true" className="h-6 w-6" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="eyebrow text-sky">
                    {needsEmailVerification ? gateCopy.verifyEyebrow : gateCopy.accountEyebrow}
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-navy">
                    {needsEmailVerification ? gateCopy.verifyTitle : gateCopy.accountTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {needsEmailVerification
                      ? gateCopy.verifyDescription
                      : gateCopy.accountDescription}
                  </p>
                </div>
              </div>

              {(presetUni || presetCourse) && (
                <div
                  data-application-preserved-selection
                  className="mt-5 rounded-xl border border-sky/25 bg-sky/5 p-4 text-sm text-navy"
                >
                  <p className="text-xs font-semibold tracking-wider text-sky uppercase">
                    {gateCopy.savedSelectionLabel}
                  </p>
                  <p className="mt-1 font-semibold">
                    {presetUni?.name}
                    {presetCourse ? ` — ${presetCourse.title}` : ""}
                  </p>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to="/login"
                  search={{ next: nextPath }}
                  data-application-gate-login
                  className="btn btn-primary min-h-11 gap-2 px-5 text-sm font-semibold"
                >
                  <span>{common.nav.login}</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <Link
                  to="/signup"
                  search={{ next: nextPath }}
                  data-application-gate-signup
                  className="btn btn-outline-dark min-h-11 gap-2 px-5 text-sm font-semibold"
                >
                  <span>{common.nav.signup}</span>
                </Link>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
                <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-sky" />
                <span>
                  {gateCopy.whatsappPrompt}{" "}
                  <a
                    href={whatsappLink()}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-navy underline underline-offset-4 hover:text-sky"
                  >
                    {gateCopy.whatsappLinkLabel}
                  </a>
                  .
                </span>
              </div>
            </div>
          ) : submittedApplication ? (
            <div
              data-application-confirmation
              className="card-light rounded-2xl border border-emerald-200 p-6 shadow-panel sm:p-8"
            >
              <div className="flex items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white">
                  <CheckCircle2 aria-hidden="true" className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="eyebrow text-emerald-700">{appCopy.confirmationEyebrow}</p>
                  <h2 className="mt-1 text-2xl font-bold text-navy">{appCopy.confirmationTitle}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {appCopy.confirmationBody}
                  </p>
                </div>
              </div>

              <div className="mt-6 rounded-xl border border-border bg-muted/60 p-4">
                <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {appCopy.referenceLabel}
                </p>
                <p
                  data-application-reference
                  className="mt-1 font-mono text-lg font-bold tracking-wide text-navy"
                >
                  {submittedApplication.reference}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to="/portal/applications/$reference"
                  params={{ reference: submittedApplication.reference }}
                  data-application-track-link
                  className="btn btn-primary min-h-11 gap-2 px-5 text-sm font-semibold"
                >
                  <span>{appCopy.trackApplicationBtn}</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <Link
                  to="/portal/applications"
                  className="btn btn-outline-dark min-h-11 px-5 text-sm font-semibold"
                >
                  {appCopy.allApplicationsBtn}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedApplication(null);
                    setSubmitError(null);
                    setStep(1);
                    setForm((f) => ({ ...f, university: "", course: "", intake: "", notes: "" }));
                  }}
                  className="min-h-11 px-3 text-sm font-semibold text-navy underline underline-offset-4 hover:text-sky"
                >
                  {appCopy.submitAnotherBtn}
                </button>
              </div>

              <div className="mt-6 rounded-xl border border-sky/20 bg-sky/5 p-4">
                <p className="text-sm font-semibold text-navy">{appCopy.whatsappHandoffTitle}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {appCopy.whatsappHandoffBody}
                </p>
                <a
                  href={whatsappLink(createWhatsAppHandoffMessage(submittedApplication.reference))}
                  target="_blank"
                  rel="noreferrer"
                  data-application-whatsapp-handoff
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-navy underline underline-offset-4 hover:text-sky"
                >
                  <span>{appCopy.whatsappHandoffBtn}</span>
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                <Link
                  to="/portal/applications"
                  className="text-sm font-semibold text-navy underline underline-offset-4 hover:text-sky"
                >
                  {appCopy.allApplicationsBtn}
                </Link>
              </div>

              <ol className="mb-8 grid grid-cols-4 gap-2">
                {steps.map((s, i) => (
                  <li key={s} className="text-center">
                    <div className={`h-1.5 rounded-full ${i <= step ? "bg-sky" : "bg-border"}`} />
                    <p
                      className={`mt-2 text-xs font-medium sm:text-sm ${i === step ? "text-navy" : "text-muted-foreground"}`}
                    >
                      {s}
                    </p>
                  </li>
                ))}
              </ol>

              <form
                className="card-light p-6 sm:p-8"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (step < steps.length - 1) setStep(step + 1);
                  else void handleFinalSubmit();
                }}
              >
                <h2 className="text-xl font-semibold">{steps[step]}</h2>

                {step === 0 && (
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm font-medium">
                      {portal.application.form.fullNamePlaceholder}
                      <input
                        className="field"
                        name="applicantName"
                        autoComplete="name"
                        placeholder={portal.application.form.fullNamePlaceholder}
                        value={form.name}
                        onChange={set("name")}
                        minLength={2}
                        required
                      />
                    </label>
                    <label className="grid gap-1 text-sm font-medium">
                      {portal.application.form.emailPlaceholder}
                      <input
                        className="field bg-muted/60 text-muted-foreground"
                        type="email"
                        name="applicantEmail"
                        autoComplete="email"
                        value={form.email}
                        readOnly
                        required
                      />
                    </label>
                    <label className="grid gap-1 text-sm font-medium">
                      {portal.application.form.phonePlaceholder}
                      <input
                        className="field"
                        type="tel"
                        name="applicantPhone"
                        autoComplete="tel"
                        placeholder={portal.application.form.phonePlaceholder}
                        value={form.phone}
                        onChange={set("phone")}
                        minLength={3}
                        required
                      />
                    </label>
                    <label className="grid gap-1 text-sm font-medium">
                      {portal.application.form.nationalityPlaceholder}
                      <input
                        className="field"
                        name="applicantNationality"
                        placeholder={portal.application.form.nationalityPlaceholder}
                        value={form.nationality}
                        onChange={set("nationality")}
                        minLength={2}
                        required
                      />
                    </label>
                  </div>
                )}

                {step === 1 && (
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm font-medium">
                      {portal.application.form.destinationOption}
                      <select
                        className="field"
                        name="destination"
                        value={form.destination}
                        onChange={(e) => {
                          setSubmitError(null);
                          setForm((f) => ({
                            ...f,
                            destination: e.target.value,
                            university: "",
                            course: "",
                          }));
                        }}
                        required
                      >
                        <option value="">{portal.application.form.destinationOption}</option>
                        {localizedDestinations.map((d) => (
                          <option key={d.slug} value={d.slug}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-1 text-sm font-medium">
                      {portal.application.form.universityOption}
                      <select
                        className="field"
                        name="university"
                        value={form.university}
                        onChange={(e) => {
                          setSubmitError(null);
                          setForm((f) => ({
                            ...f,
                            university: e.target.value,
                            course: "",
                          }));
                        }}
                      >
                        <option value="">{portal.application.form.universityOption}</option>
                        {uniOptions.map((u) => (
                          <option key={u.slug} value={u.slug}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-1 text-sm font-medium">
                      {portal.application.form.courseOption}
                      <select
                        className="field"
                        name="course"
                        value={form.course}
                        onChange={set("course")}
                      >
                        <option value="">{portal.application.form.courseOption}</option>
                        {courseOptions.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-1 text-sm font-medium">
                      {portal.application.form.intakeOption}
                      <select
                        className="field"
                        name="intake"
                        value={form.intake}
                        onChange={set("intake")}
                        required
                      >
                        <option value="">{portal.application.form.intakeOption}</option>
                        <option value="January 2027">
                          {portal.application.form.intakeOptions.jan2027}
                        </option>
                        <option value="February 2027">
                          {portal.application.form.intakeOptions.feb2027}
                        </option>
                      </select>
                    </label>
                  </div>
                )}

                {step === 2 && (
                  <div className="mt-5 grid gap-3">
                    <p className="text-xs text-muted-foreground">{appCopy.checklistHint}</p>
                    {requiredDocuments.map((doc) => (
                      <label
                        key={doc.key}
                        className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 text-sm hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-border text-sky focus:ring-sky"
                          checked={Boolean(checklist[doc.key])}
                          onChange={(e) =>
                            setChecklist((prev) => ({
                              ...prev,
                              [doc.key]: e.target.checked,
                            }))
                          }
                        />
                        <span>{doc.label}</span>
                      </label>
                    ))}
                    <label className="mt-2 grid gap-1 text-sm font-medium">
                      {appCopy.notesLabel}
                      <textarea
                        className="field min-h-24 resize-y"
                        name="applicantNotes"
                        maxLength={2000}
                        placeholder={appCopy.notesPlaceholder}
                        value={form.notes}
                        onChange={set("notes")}
                      />
                    </label>
                    <p className="text-xs text-muted-foreground">
                      {portal.application.form.uploadsNotice}
                    </p>
                  </div>
                )}

                {step === 3 && (
                  <>
                    <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                      {[
                        [portal.application.form.summaryLabels.name, form.name],
                        [portal.application.form.summaryLabels.email, form.email],
                        [portal.application.form.summaryLabels.phone, form.phone],
                        [portal.application.form.summaryLabels.nationality, form.nationality],
                        [
                          portal.application.form.summaryLabels.destination,
                          localizedDestinations.find((d) => d.slug === form.destination)?.name,
                        ],
                        [
                          portal.application.form.summaryLabels.university,
                          selectedUniversity?.name,
                        ],
                        [portal.application.form.summaryLabels.programme, selectedCourse?.title],
                        [portal.application.form.summaryLabels.studyLevel, selectedCourse?.level],
                        [portal.application.form.summaryLabels.intake, selectedIntake],
                      ].map(([k, v]) => (
                        <div key={String(k)} className="rounded-lg bg-muted p-3">
                          <dt className="text-xs text-muted-foreground">{k}</dt>
                          <dd className="font-medium break-words">{v || "—"}</dd>
                        </div>
                      ))}
                    </dl>

                    {submitError && (
                      <div
                        role="alert"
                        data-application-submit-error
                        className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900"
                      >
                        <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{submitError}</span>
                      </div>
                    )}
                  </>
                )}

                <div className="mt-6 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    className="btn btn-outline-dark"
                    disabled={step === 0 || submitting}
                    onClick={() => {
                      setSubmitError(null);
                      setStep(step - 1);
                    }}
                  >
                    {portal.application.form.backBtn}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    data-application-submit-btn
                    className="btn btn-primary"
                  >
                    {step === steps.length - 1
                      ? submitting
                        ? appCopy.submittingBtn
                        : portal.application.form.submitBtn
                      : portal.application.form.continueBtn}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </Section>
    </>
  );
}
