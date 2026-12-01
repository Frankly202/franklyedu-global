import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, Headphones, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { contact, siteUrl } from "@/data/site";
import { useTranslations } from "@/data/translations";
import type { ParticipantDashboard } from "@/lib/referral-auth.server";

export function ParticipantAccountContent({
  overview,
  onLogout,
  isLoggingOut = false,
}: {
  overview: ParticipantDashboard;
  onLogout?: (() => void) | undefined;
  isLoggingOut?: boolean;
}) {
  const { referral } = useTranslations();
  const dashboard = referral.participant.dashboard;
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(null);
  const copyStatusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(copyStatusTimer.current);
    },
    [],
  );

  const referralUrl = new URL(
    `/referrals?ref=${encodeURIComponent(overview.referralCode)}`,
    siteUrl,
  ).toString();

  const copyReferralLink = async () => {
    clearTimeout(copyStatusTimer.current);
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
    copyStatusTimer.current = setTimeout(() => setCopyStatus(null), 2500);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Account & Referral Identity */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900">
            {referral.participant.referralLinkTitle}
          </h2>
          <span
            role="status"
            className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600"
          >
            {dashboard.verificationUnavailable}
          </span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {referral.participant.referralLinkDescription}
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              {referral.participant.referralCodeLabel}
            </p>
            <code className="mt-1 block break-all rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-navy">
              {overview.referralCode}
            </code>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={referralUrl}
                className="min-w-0 flex-1 break-all rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-sky underline underline-offset-4 hover:text-navy"
              >
                {referralUrl}
              </a>
              <button
                type="button"
                data-copy-referral-link
                onClick={copyReferralLink}
                className="btn btn-outline-dark min-h-10 shrink-0 gap-1.5 px-3.5 text-xs font-semibold"
              >
                {copyStatus === "copied" ? (
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                {referral.participant.copyLink}
              </button>
            </div>
            {copyStatus && (
              <p
                data-referral-copy-status
                role="status"
                aria-live="polite"
                className={`mt-2 text-xs font-medium ${
                  copyStatus === "copied" ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {copyStatus === "copied"
                  ? referral.participant.linkCopied
                  : referral.participant.linkCopyFailed}
              </p>
            )}
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            {referral.participant.referralLinkNotice}
          </p>
        </div>
      </section>

      {/* Password, Security & Session */}
      <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <KeyRound aria-hidden="true" className="h-4 w-4 text-navy" />
            Password &amp; Session Security
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Reset your password at any time using a single-use email link. Your participant portal
            session is strictly isolated to your own referral and reward records.
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
          <Link
            to="/referrals/recovery"
            className="btn btn-outline-dark min-h-10 gap-2 px-4 text-xs font-semibold"
          >
            <KeyRound aria-hidden="true" className="h-3.5 w-3.5" />
            {referral.recovery.title}
          </Link>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              disabled={isLoggingOut}
              className="btn min-h-10 gap-2 border border-red-200 bg-red-50 px-4 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60"
            >
              <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
              {isLoggingOut ? referral.authForm.signingOut : referral.authForm.signOut}
            </button>
          )}
        </div>
      </section>

      {/* Privacy & Data Rights */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-navy" />
          {dashboard.securityTitle}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {dashboard.securityDescription}
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          For privacy enquiries, data access requests, or account erasure requests under applicable
          data protection rules, contact{" "}
          <a
            href={`mailto:${contact.email}`}
            className="font-semibold text-sky underline underline-offset-4 hover:text-navy"
          >
            {contact.email}
          </a>
          .
        </p>
      </section>

      {/* Programme Process & Support */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
          <Headphones aria-hidden="true" className="h-4 w-4 text-navy" />
          {dashboard.processTitle}
        </h2>
        <ol className="mt-3 space-y-2.5 text-sm text-slate-700">
          {dashboard.processSteps.map((step, index) => (
            <li key={step} className="flex items-start gap-2.5">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-navy">
                {index + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
