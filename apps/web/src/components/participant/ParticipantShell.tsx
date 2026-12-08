import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Trophy,
  UserPlus,
  X,
  type LucideIcon,
} from "lucide-react";
import { brand } from "@/data/site";
import { useTranslations } from "@/data/translations";
import type { ParticipantDashboard } from "@/lib/referral-auth.server";

type ParticipantRoutePath =
  | "/participant"
  | "/participant/referrals"
  | "/participant/refer"
  | "/participant/rewards"
  | "/participant/account";

interface ParticipantNavItem {
  to: ParticipantRoutePath;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  exact?: boolean;
}

const STORAGE_KEY = "franklyedu.participant.sidebar.collapsed";

function getPageMeta(pathname: string, dashboardTitle: string, submissionTitle: string) {
  if (pathname === "/participant/referrals") {
    return {
      title: "My Referrals",
      subtitle: "Track submitted student referrals and verification progress.",
    };
  }
  if (pathname === "/participant/refer") {
    return {
      title: submissionTitle,
      subtitle: "Refer a prospective student with required privacy consent.",
    };
  }
  if (pathname === "/participant/rewards") {
    return {
      title: "Rewards",
      subtitle: "View qualification, approval, and offline payment records.",
    };
  }
  if (pathname === "/participant/account") {
    return {
      title: "Account & Privacy",
      subtitle: "Manage your referral link, password security, and privacy details.",
    };
  }
  return {
    title: dashboardTitle,
    subtitle: "Monitor your referrals, rewards, and next actions.",
  };
}

export function ParticipantShell({
  overview,
  onLogout,
  logoutError = false,
  isLoggingOut = false,
  children,
}: {
  overview: ParticipantDashboard | null;
  onLogout?: (() => void) | undefined;
  logoutError?: boolean;
  isLoggingOut?: boolean;
  children: ReactNode;
}) {
  const { referral } = useTranslations();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const navItems: readonly ParticipantNavItem[] = useMemo(
    () => [
      {
        to: "/participant",
        label: "Overview",
        shortLabel: "Overview",
        icon: LayoutDashboard,
        exact: true,
      },
      {
        to: "/participant/referrals",
        label: "My Referrals",
        shortLabel: "Referrals",
        icon: ClipboardList,
      },
      {
        to: "/participant/refer",
        label: "Submit Referral",
        shortLabel: "Submit",
        icon: UserPlus,
      },
      {
        to: "/participant/rewards",
        label: "Rewards",
        shortLabel: "Rewards",
        icon: Trophy,
      },
      {
        to: "/participant/account",
        label: "Account & Privacy",
        shortLabel: "Account",
        icon: ShieldCheck,
      },
    ],
    [],
  );

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "1") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access errors in restricted browsing modes.
    }
  }, []);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (mobileOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
      openerRef.current?.focus();
    }
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  function toggleCollapsed() {
    setCollapsed((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  }

  function isActive(item: ParticipantNavItem): boolean {
    if (item.exact) {
      return pathname === item.to || pathname === `${item.to}/`;
    }
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  }

  const pageMeta = getPageMeta(
    pathname,
    referral.participant.title,
    referral.participant.submission.title,
  );
  const participantTag = overview?.referralCode
    ? `ID ${overview.referralCode.slice(0, 8)}`
    : "Participant";

  return (
    <div data-participant-workspace className="flex min-h-screen w-full bg-slate-50 text-slate-900">
      {/* Desktop & Tablet Collapsible Left Sidebar */}
      <aside
        data-participant-sidebar
        data-collapsed={collapsed ? "true" : "false"}
        aria-label="Participant navigation"
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-navy-deep text-white transition-[width] duration-200 md:flex ${
          collapsed ? "w-[4.5rem]" : "w-64"
        }`}
      >
        {/* Brand header */}
        <div
          className={`flex h-16 items-center border-b border-white/10 ${
            collapsed ? "justify-center px-2" : "justify-between gap-2 px-4"
          }`}
        >
          <Link
            to="/participant"
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            aria-label={`${brand.shortName} Participant Portal`}
          >
            <img
              src={brand.markImage}
              alt=""
              width={brand.markWidth}
              height={brand.markHeight}
              className="h-8 w-auto shrink-0 rounded bg-white p-1 object-contain"
            />
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate font-display text-sm font-bold leading-tight text-white">
                  {brand.shortName}
                </span>
                <span className="block truncate text-[0.65rem] font-semibold tracking-wider text-sky-200 uppercase">
                  Participant Portal
                </span>
              </span>
            )}
          </Link>
        </div>

        {/* Navigation links */}
        <nav
          aria-label="Participant sections"
          className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={`group flex min-h-11 items-center rounded-xl text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  collapsed ? "justify-center px-2" : "gap-3 px-3"
                } ${
                  active
                    ? "bg-white/15 text-white shadow-xs"
                    : "text-slate-300 hover:bg-white/8 hover:text-white"
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 ${active ? "text-gold-contrast" : "text-slate-400 group-hover:text-white"}`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar footer: portal return, collapse toggle & sign out */}
        <div className="space-y-1 border-t border-white/10 p-2.5">
          <Link
            to="/portal"
            data-back-to-student-portal
            title={collapsed ? "Back to Student Portal" : undefined}
            aria-label="Back to Student Portal"
            className={`flex min-h-10 w-full items-center rounded-xl text-xs font-semibold text-sky-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              collapsed ? "justify-center px-2" : "gap-2.5 px-3"
            }`}
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Back to Student Portal</span>}
          </Link>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`flex min-h-10 w-full items-center rounded-xl text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              collapsed ? "justify-center px-2" : "gap-2.5 px-3"
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              disabled={isLoggingOut}
              aria-label={referral.authForm.signOut}
              title={collapsed ? referral.authForm.signOut : undefined}
              className={`flex min-h-10 w-full items-center rounded-xl text-xs font-medium text-slate-300 transition-colors hover:bg-red-500/20 hover:text-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60 ${
                collapsed ? "justify-center px-2" : "gap-2.5 px-3"
              }`}
            >
              <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
              {!collapsed && (
                <span>
                  {isLoggingOut ? referral.authForm.signingOut : referral.authForm.signOut}
                </span>
              )}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Out Drawer (< 768px) */}
      <dialog
        ref={drawerRef}
        aria-label="Participant navigation"
        onCancel={(event) => {
          event.preventDefault();
          setMobileOpen(false);
        }}
        onClick={(event) => {
          if (event.target === drawerRef.current) setMobileOpen(false);
        }}
        className="admin-drawer m-0 h-dvh max-h-none w-[min(19rem,86vw)] border-0 bg-navy-deep p-0 text-white shadow-2xl md:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={brand.markImage}
                alt=""
                width={brand.markWidth}
                height={brand.markHeight}
                className="h-8 w-auto shrink-0 rounded bg-white p-1 object-contain"
              />
              <span className="min-w-0">
                <span className="block truncate font-display text-sm font-bold leading-tight text-white">
                  {brand.shortName}
                </span>
                <span className="block truncate text-[0.65rem] font-semibold tracking-wider text-sky-200 uppercase">
                  Participant Portal
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          <nav
            aria-label="Mobile participant sections"
            className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                    active
                      ? "bg-white/15 text-white"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 ${active ? "text-gold-contrast" : "text-slate-400"}`}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="space-y-1.5 border-t border-white/10 p-3">
            <Link
              to="/portal"
              data-back-to-student-portal-mobile
              onClick={() => setMobileOpen(false)}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-xs font-semibold text-sky-200 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Back to Student Portal</span>
            </Link>
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Visit website</span>
            </Link>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                disabled={isLoggingOut}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-red-100 hover:bg-red-500/20 disabled:opacity-60"
              >
                <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>
                  {isLoggingOut ? referral.authForm.signingOut : referral.authForm.signOut}
                </span>
              </button>
            )}
          </div>
        </div>
      </dialog>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Topbar */}
        <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={openerRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open participant navigation"
              aria-expanded={mobileOpen}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 md:hidden"
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {pageMeta.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{pageMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {pathname !== "/participant/refer" && (
              <Link
                to="/participant/refer"
                className="btn btn-primary min-h-9 gap-1.5 px-3 text-xs sm:min-h-10 sm:px-3.5 sm:text-sm"
              >
                <UserPlus aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Submit Referral</span>
                <span className="sm:hidden">Refer</span>
              </Link>
            )}

            <span
              data-participant-identity
              className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 lg:inline-flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {participantTag}
            </span>

            <Link
              to="/"
              className="hidden min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-navy sm:inline-flex"
            >
              <span>Visit website</span>
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                disabled={isLoggingOut}
                className="hidden min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-navy disabled:opacity-60 md:inline-flex"
              >
                <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                <span>
                  {isLoggingOut ? referral.authForm.signingOut : referral.authForm.signOut}
                </span>
              </button>
            )}
          </div>
        </header>

        {logoutError && (
          <div className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 sm:px-6 lg:px-8">
            <p role="alert">{referral.authForm.unavailable}</p>
          </div>
        )}

        {/* Main workspace canvas */}
        <div
          data-referral-panel
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export function ParticipantPageSkeleton() {
  return (
    <div
      data-participant-loading
      data-participant-dashboard-loading
      className="space-y-6"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="h-[13.5rem] animate-pulse rounded-2xl border border-slate-200 bg-white p-5 motion-reduce:animate-none sm:h-[14rem]" />
        <div className="h-[14.5rem] animate-pulse rounded-2xl border border-slate-200 bg-white p-5 motion-reduce:animate-none sm:h-[14rem]" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-4 motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="h-12 animate-pulse rounded-xl border border-slate-200 bg-white motion-reduce:animate-none" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 motion-reduce:animate-none lg:h-44" />
        <div className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 motion-reduce:animate-none lg:h-44" />
      </div>
      <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 motion-reduce:animate-none lg:h-32" />
    </div>
  );
}

export function ParticipantUnavailableCard({
  onRetry,
  signedOut = false,
}: {
  onRetry?: (() => void) | undefined;
  signedOut?: boolean;
}) {
  const { referral } = useTranslations();
  return (
    <section
      role="alert"
      className="mx-auto max-w-xl rounded-2xl border border-amber-200 bg-white p-6 shadow-xs sm:p-8"
    >
      <h2 className="font-display text-lg font-bold text-slate-900">
        {referral.participant.title}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {signedOut ? referral.participant.submission.signedOut : referral.participant.unavailable}
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {!signedOut && onRetry && (
          <button type="button" onClick={onRetry} className="btn btn-primary min-h-11 px-5 text-sm">
            {referral.participant.retry}
          </button>
        )}
        <Link
          to="/login"
          className={
            signedOut
              ? "btn btn-primary min-h-11 px-5 text-sm"
              : "btn btn-outline-dark min-h-11 px-5 text-sm"
          }
        >
          {referral.authForm.submit}
        </Link>
      </div>
    </section>
  );
}
