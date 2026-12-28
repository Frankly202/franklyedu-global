import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Menu, ShieldCheck, X } from "lucide-react";
import { brand } from "@/data/site";
import type { AdminWorkspaceMode } from "@/lib/admin-preview";
import {
  adminAreas,
  canManageProgramme,
  isLiveAdminDatabase,
  type AdminArea,
  type AdminWorkspaceData,
} from "@/lib/admin-reads";
import { AdminReadQueue } from "./AdminReadQueue";
import { AdminOverview } from "./AdminOverview";
import { AdminSettings } from "./AdminSettings";
import { AdminPrivacyRequests } from "./AdminPrivacyRequests";
import { logOutAdmin } from "@/lib/admin-login.functions";

export function AdminWorkspace({
  mode,
  data,
  loading,
  authenticated,
}: {
  mode: AdminWorkspaceMode;
  data: AdminWorkspaceData;
  loading: boolean;
  authenticated?: boolean;
}) {
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const focusQueueRef = useRef(false);
  const [logoutMessage, setLogoutMessage] = useState("");
  const logout = useServerFn(logOutAdmin);
  const localDatabase = isLiveAdminDatabase(data.source);
  const stagingDatabase = data.source === "staging-database";
  const productionDatabase = data.source === "production-database";
  const localOperationsEnabled = localDatabase && canManageProgramme(data.capabilities);

  useEffect(() => {
    if (!loading && focusQueueRef.current) {
      document.getElementById("admin-queue-title")?.focus();
      focusQueueRef.current = false;
    }
  }, [data, loading]);

  useEffect(() => {
    if (!mobileNavigationOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileNavigationOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavigationOpen]);

  const navigation = (
    <nav aria-label="Admin workspace" className="grid gap-1 lg:flex lg:flex-wrap lg:items-center">
      <a
        href="#overview"
        onClick={() => setMobileNavigationOpen(false)}
        className="flex min-h-11 items-center rounded-xl bg-primary/10 px-3 text-sm font-semibold text-primary"
      >
        Overview
      </a>
      {(Object.keys(adminAreas) as AdminArea[])
        .filter((key) => data.capabilities.includes(adminAreas[key].definition.capability))
        .map((key) => (
          <Link
            key={key}
            to="/admin"
            search={{ view: key, filter: "", cursor: "", limit: 5, invalid: false }}
            onClick={() => {
              focusQueueRef.current = true;
              setMobileNavigationOpen(false);
            }}
            aria-current={data.search.view === key ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-xl px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:bg-muted ${data.search.view === key ? "bg-primary/10 text-primary" : "text-foreground"}`}
          >
            {adminAreas[key].title}
          </Link>
        ))}
      {(data.capabilities.includes("settings.student_reward.read") ||
        data.capabilities.includes("settings.partner_commission.read")) && (
        <a
          href="#settings"
          onClick={() => setMobileNavigationOpen(false)}
          className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:bg-muted"
        >
          Settings
        </a>
      )}
      {data.capabilities.includes("privacy.requests.read") && (
        <a
          href="#privacy-requests"
          onClick={() => setMobileNavigationOpen(false)}
          className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:bg-muted"
        >
          Privacy requests
        </a>
      )}
      <p className="mt-3 border-t border-border px-3 pt-4 text-xs leading-relaxed text-muted-foreground lg:hidden">
        {productionDatabase
          ? "Operational actions depend on administrator permissions and are recorded in the audit history."
          : localOperationsEnabled
            ? "Local actions depend on administrator permissions. Payment recording, account management and exports are unavailable."
            : "No operational actions are enabled. Payment recording, account management and exports are unavailable."}
      </p>
    </nav>
  );

  return (
    <div data-admin-shell className="min-h-screen bg-slate-50 text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur">
        <div className="container-site flex min-h-16 items-center justify-between gap-3 py-2 sm:min-h-20">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 rounded-lg sm:gap-3"
            aria-label={`${brand.name} home`}
          >
            <img
              src={brand.markImage}
              alt=""
              width={brand.markWidth}
              height={brand.markHeight}
              className="h-10 w-auto shrink-0 object-contain sm:h-12"
            />
            <span className="min-w-0">
              <span className="block font-display text-base leading-tight font-bold tracking-tight text-navy sm:text-lg">
                {brand.shortName}
              </span>
              <span className="eyebrow text-[0.6rem] text-sky sm:text-[0.65rem]">
                ADMIN WORKSPACE
              </span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden border-l border-blue-900 pl-5 text-sm font-bold text-navy xl:block">
              Study · Invest · Build Your Future
            </span>
            <Link
              to="/referrals"
              className="hidden min-h-11 items-center border-b-2 border-blue-700 px-2 text-sm font-bold text-blue-800 xl:inline-flex"
            >
              Referral Programme
            </Link>
            <Link
              to="/contact"
              className="hidden min-h-11 items-center px-2 text-sm font-semibold text-navy xl:inline-flex"
            >
              Support
            </Link>
            {authenticated && (
              <button
                type="button"
                className="min-h-11 rounded-lg px-3 text-sm font-semibold text-navy"
                onClick={async () => {
                  try {
                    const result = await logout();
                    if (result === "signed-out") window.location.assign("/admin/login");
                    else
                      setLogoutMessage("Local access cleared; provider sign-out is unconfirmed.");
                  } catch {
                    setLogoutMessage("Sign-out is unavailable.");
                  }
                }}
              >
                Sign out
              </button>
            )}
            <span className="hidden items-center gap-2 rounded-full border border-sky/20 bg-sky/5 px-3 py-1.5 text-xs font-semibold text-navy sm:inline-flex">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sky" />
              {productionDatabase
                ? "Live workspace"
                : stagingDatabase
                  ? "Staging preview"
                  : localDatabase
                    ? "Local database reads"
                    : "Local synthetic preview"}
            </span>
            <Link
              to="/"
              className="hidden min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-navy hover:bg-muted sm:inline-flex"
            >
              Public site
            </Link>
            <button
              ref={menuButtonRef}
              type="button"
              className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-white text-navy hover:bg-muted lg:hidden"
              aria-label={
                mobileNavigationOpen ? "Close workspace navigation" : "Open workspace navigation"
              }
              aria-expanded={mobileNavigationOpen}
              aria-controls="admin-mobile-navigation"
              onClick={() => setMobileNavigationOpen((open) => !open)}
            >
              {mobileNavigationOpen ? (
                <X aria-hidden="true" className="h-5 w-5" />
              ) : (
                <Menu aria-hidden="true" className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
        {mobileNavigationOpen && (
          <div
            id="admin-mobile-navigation"
            className="border-t border-border bg-white px-4 py-3 lg:hidden"
          >
            {navigation}
          </div>
        )}
      </header>

      <div className="container-site space-y-5 py-5 sm:py-8">
        {logoutMessage && <p role="alert">{logoutMessage}</p>}
        <aside
          data-admin-sidebar
          className="hidden rounded-2xl border border-border bg-white p-2 shadow-sm lg:block"
        >
          {navigation}
        </aside>

        <main className="min-w-0 space-y-6">
          <section
            id="overview"
            aria-labelledby="admin-overview-title"
            className="overflow-hidden rounded-2xl bg-[#063b8c] text-white shadow-panel"
          >
            <div className="grid lg:grid-cols-[45%_55%]">
              <div
                aria-hidden="true"
                className="h-44 bg-[url('/background/referral-students.png')] bg-cover bg-center sm:h-60 lg:h-full lg:min-h-64"
              />
              <div className="flex flex-wrap items-center justify-between gap-5 p-6 sm:p-8">
                <div>
                  <p className="eyebrow text-sky-contrast">FranklyEdu Global</p>
                  <h1
                    id="admin-overview-title"
                    className="mt-3 text-[clamp(2rem,5vw,3rem)] leading-[1.08] font-bold"
                  >
                    Programme operations
                  </h1>
                  <p className="mt-2 font-display text-2xl font-bold text-amber-300">
                    Referral Programme
                  </p>
                  <p className="mt-3 text-base font-semibold">
                    Refer students. Support their journey. Grow together.
                  </p>
                </div>
                <span className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white">
                  <ShieldCheck aria-hidden="true" className="h-4 w-4 text-sky-contrast" />
                  {productionDatabase
                    ? "Live workspace"
                    : stagingDatabase
                      ? "Staging preview"
                      : localDatabase
                        ? "Local database"
                        : mode === "synthetic-preview"
                          ? "Synthetic preview"
                          : "Access disabled"}
                </span>
                <div className="rounded-2xl bg-amber-300 px-5 py-3 text-center font-bold text-blue-950">
                  <span className="block text-xs">Student referral reward</span>
                  <span className="block text-xl">Separate from partner commission</span>
                  <span className="block text-xs">Subject to eligibility</span>
                </div>
              </div>
            </div>
          </section>

          <section
            role="status"
            aria-label={
              productionDatabase
                ? "Administrator workspace boundary"
                : stagingDatabase
                  ? "Staging preview boundary"
                  : localDatabase
                    ? "Local database boundary"
                    : "Synthetic preview boundary"
            }
            aria-live="polite"
            className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950 sm:p-5"
          >
            {productionDatabase
              ? "Administrator workspace is active. Actions are restricted to authorized administrators and recorded in the audit history."
              : stagingDatabase
                ? "Staging preview administrator workspace is active. Actions are restricted to authorized administrators and recorded in the audit history."
                : localDatabase
                  ? localOperationsEnabled
                    ? "Local database access is enabled. Authorized local actions depend on your permissions; production access and payment recording remain disabled."
                    : "Local database reads are enabled. Production access and all write operations remain disabled."
                  : "Production administrator authentication is not implemented. This local preview uses mocked sessions and synthetic records only. Production access and all write operations remain disabled."}
          </section>

          <AdminOverview data={data} loading={loading} />
          <AdminReadQueue data={data} loading={loading} />
          <AdminSettings data={data} loading={loading} />
          <AdminPrivacyRequests data={data} loading={loading} />

          <p className="pb-3 text-center text-xs text-muted-foreground sm:text-left">
            {productionDatabase
              ? `${brand.name} · Authorized administrator workspace · All actions audited`
              : stagingDatabase
                ? `${brand.name} · Staging preview · Actions recorded in audit history`
                : `${brand.name} · ${localDatabase ? "Local database reads" : "Local synthetic preview"} · ${localDatabase ? "No production operations" : "No real programme operations"}`}
          </p>
        </main>
      </div>
    </div>
  );
}
