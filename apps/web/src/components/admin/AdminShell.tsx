import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  CopyCheck,
  CreditCard,
  FileText,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { brand } from "@/data/site";
import type { AdminCapability } from "../../../../api/src/admin-auth";
import type { AdminWorkspaceData } from "@/lib/admin-reads";
import { logOutAdmin } from "@/lib/admin-login.functions";

export type AdminNavSectionId = "platform" | "referrals" | "governance";

export interface AdminNavItem {
  to:
    | "/admin"
    | "/admin/users"
    | "/admin/applications"
    | "/admin/sessions"
    | "/admin/activity"
    | "/admin/referrals"
    | "/admin/duplicates"
    | "/admin/verifications"
    | "/admin/rewards"
    | "/admin/payments"
    | "/admin/audit"
    | "/admin/privacy"
    | "/admin/settings";
  section: AdminNavSectionId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  exact?: boolean;
  visible: (capabilities: readonly AdminCapability[]) => boolean;
}

const ADMIN_NAV_SECTIONS: ReadonlyArray<{ id: AdminNavSectionId; title: string }> = [
  { id: "platform", title: "Platform Management" },
  { id: "referrals", title: "Referral Programme" },
  { id: "governance", title: "Governance & Settings" },
];

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    to: "/admin",
    section: "platform",
    label: "Overview",
    shortLabel: "Overview",
    icon: LayoutDashboard,
    exact: true,
    visible: (caps) => caps.length > 0,
  },
  {
    to: "/admin/users",
    section: "platform",
    label: "Users & Accounts",
    shortLabel: "Users & Accounts",
    icon: Users,
    visible: (caps) => caps.includes("users.list.read"),
  },
  {
    to: "/admin/applications",
    section: "platform",
    label: "Student Applications",
    shortLabel: "Student Applications",
    icon: FileText,
    visible: (caps) => caps.includes("applications.list.read"),
  },
  {
    to: "/admin/sessions",
    section: "platform",
    label: "Active Sessions",
    shortLabel: "Active Sessions",
    icon: KeyRound,
    visible: (caps) => caps.includes("sessions.list.read"),
  },
  {
    to: "/admin/activity",
    section: "platform",
    label: "Platform Activity",
    shortLabel: "Platform Activity",
    icon: Activity,
    visible: (caps) =>
      caps.includes("audit.history.read") &&
      (caps.includes("users.list.read") || caps.includes("applications.list.read")),
  },
  {
    to: "/admin/referrals",
    section: "referrals",
    label: "Referrals",
    shortLabel: "Referrals",
    icon: ClipboardList,
    visible: (caps) => caps.includes("referrals.list.read"),
  },
  {
    to: "/admin/duplicates",
    section: "referrals",
    label: "Duplicate Review",
    shortLabel: "Duplicates",
    icon: CopyCheck,
    visible: (caps) => caps.includes("duplicates.queue.read"),
  },
  {
    to: "/admin/verifications",
    section: "referrals",
    label: "Admission & Registration Verification",
    shortLabel: "Verifications",
    icon: CheckCircle2,
    visible: (caps) => caps.includes("referrals.list.read"),
  },
  {
    to: "/admin/rewards",
    section: "referrals",
    label: "Reward Qualifications",
    shortLabel: "Rewards",
    icon: Trophy,
    visible: (caps) => caps.includes("rewards.qualification.read"),
  },
  {
    to: "/admin/payments",
    section: "referrals",
    label: "Payments",
    shortLabel: "Payments",
    icon: CreditCard,
    visible: (caps) =>
      caps.includes("rewards.qualification.read") || caps.includes("payments.record.create"),
  },
  {
    to: "/admin/audit",
    section: "governance",
    label: "Audit History",
    shortLabel: "Audit History",
    icon: History,
    visible: (caps) => caps.includes("audit.history.read"),
  },
  {
    to: "/admin/privacy",
    section: "governance",
    label: "Privacy Requests",
    shortLabel: "Privacy Requests",
    icon: ShieldAlert,
    visible: (caps) => caps.includes("privacy.requests.read"),
  },
  {
    to: "/admin/settings",
    section: "governance",
    label: "Programme Settings",
    shortLabel: "Settings",
    icon: Settings,
    visible: (caps) =>
      caps.includes("settings.student_reward.read") ||
      caps.includes("settings.partner_commission.read"),
  },
];

function environmentBadge(source?: AdminWorkspaceData["source"]) {
  if (source === "production-database") {
    return {
      label: "Live workspace",
      dotClass: "bg-emerald-500",
      pillClass: "border-emerald-200 bg-emerald-50 text-emerald-900",
    };
  }
  if (source === "staging-database") {
    return {
      label: "Staging database",
      dotClass: "bg-sky-500",
      pillClass: "border-sky-200 bg-sky-50 text-sky-900",
    };
  }
  if (source === "staging-preview-mock") {
    return {
      label: "Preview mode (mock data)",
      dotClass: "bg-amber-500",
      pillClass: "border-amber-200 bg-amber-50 text-amber-900",
    };
  }
  if (source === "local-database") {
    return {
      label: "Local database",
      dotClass: "bg-sky-500",
      pillClass: "border-sky-200 bg-sky-50 text-sky-900",
    };
  }
  return {
    label: "Local synthetic preview",
    dotClass: "bg-amber-500",
    pillClass: "border-amber-200 bg-amber-50 text-amber-900",
  };
}

const SIDEBAR_STORAGE_KEY = "franklyedu_admin_sidebar_collapsed";

export function AdminShell({
  capabilities,
  source,
  authenticated,
  children,
}: {
  capabilities: readonly AdminCapability[];
  source?: AdminWorkspaceData["source"];
  authenticated: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const logout = useServerFn(logOutAdmin);
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access failures in private browsing modes.
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write failures.
      }
      return next;
    });
  }

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  // Close mobile drawer automatically on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  const navItems = useMemo(
    () => ADMIN_NAV_ITEMS.filter((item) => item.visible(capabilities)),
    [capabilities],
  );

  const activeItem =
    navItems.find((item) =>
      item.exact
        ? pathname === item.to || pathname === `${item.to}/`
        : pathname.startsWith(item.to),
    ) ?? navItems[0];

  const badge = environmentBadge(source);

  async function handleSignOut() {
    setSigningOut(true);
    setLogoutError("");
    try {
      const result = await logout();
      if (result === "signed-out") {
        window.location.assign("/admin/login");
      } else {
        setLogoutError("Local access cleared; provider sign-out could not be confirmed.");
      }
    } catch {
      setLogoutError("Sign-out is currently unavailable.");
    } finally {
      setSigningOut(false);
    }
  }

  const navSections = useMemo(
    () =>
      ADMIN_NAV_SECTIONS.map((section) => ({
        ...section,
        items: navItems.filter((item) => item.section === section.id),
      })).filter((section) => section.items.length > 0),
    [navItems],
  );

  const renderNavLinks = (isCollapsed: boolean, onSelect?: () => void) => (
    <nav aria-label="Admin workspace" className="flex flex-1 flex-col gap-4 px-2.5 py-3">
      {navSections.map((section, sectionIdx) => (
        <div
          key={section.id}
          data-admin-nav-section={section.id}
          className={
            sectionIdx > 0 && isCollapsed
              ? "flex flex-col gap-1 border-t border-white/10 pt-3"
              : "flex flex-col gap-1"
          }
        >
          {!isCollapsed && (
            <p className="px-3 pb-1 text-[0.65rem] font-semibold tracking-wider text-slate-400 uppercase">
              {section.title}
            </p>
          )}
          {section.items.map((item) => {
            const Icon = item.icon;
            const isActive = item.exact
              ? pathname === item.to || pathname === `${item.to}/`
              : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onSelect}
                title={isCollapsed ? item.label : undefined}
                aria-current={isActive ? "page" : undefined}
                className={`group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  isCollapsed ? "justify-center px-2" : ""
                } ${
                  isActive
                    ? "bg-white/14 font-semibold text-white shadow-xs"
                    : "text-slate-300 hover:bg-white/8 hover:text-white"
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`h-5 w-5 shrink-0 ${
                    isActive ? "text-sky-contrast" : "text-slate-400 group-hover:text-white"
                  }`}
                />
                {!isCollapsed && <span className="truncate">{item.shortLabel}</span>}
                {isCollapsed && <span className="sr-only">{item.label}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div data-admin-shell className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop & Tablet Collapsible Left Sidebar */}
      <aside
        data-admin-sidebar
        data-collapsed={collapsed ? "true" : "false"}
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-800 bg-navy-deep text-white transition-[width] duration-200 md:flex ${
          collapsed ? "w-[4.5rem]" : "w-64"
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-white/10 px-3 ${
            collapsed ? "justify-center" : "justify-between gap-2"
          }`}
        >
          {!collapsed && (
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={brand.markImage}
                alt=""
                width={brand.markWidth}
                height={brand.markHeight}
                className="h-8 w-auto shrink-0 rounded bg-white p-1 object-contain"
              />
              <div className="min-w-0">
                <span className="block truncate font-display text-sm font-bold tracking-tight text-white">
                  {brand.shortName}
                </span>
                <span className="block truncate text-[0.65rem] font-semibold tracking-wider text-sky-contrast uppercase">
                  Operations
                </span>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="h-5 w-5" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="h-5 w-5" />
            )}
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {renderNavLinks(collapsed)}
        </div>

        {authenticated && (
          <div className="border-t border-white/10 p-2.5">
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              title={collapsed ? "Sign out" : undefined}
              className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50 ${
                collapsed ? "justify-center px-2" : ""
              }`}
            >
              <LogOut aria-hidden="true" className="h-5 w-5 shrink-0" />
              {!collapsed && <span>{signingOut ? "Signing out…" : "Sign out"}</span>}
              {collapsed && <span className="sr-only">Sign out</span>}
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Native Top-Layer Slide-Out Navigation Drawer */}
      <dialog
        ref={drawerRef}
        id="admin-mobile-drawer"
        aria-label="Admin workspace navigation"
        className="admin-drawer md:hidden"
        onClose={() => setDrawerOpen(false)}
        onClick={(event) => {
          if (sheetRef.current && !sheetRef.current.contains(event.target as Node)) {
            setDrawerOpen(false);
          }
        }}
      >
        <div
          ref={sheetRef}
          className="admin-drawer-sheet flex flex-col bg-navy-deep text-white shadow-2xl"
        >
          <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={brand.markImage}
                alt=""
                width={brand.markWidth}
                height={brand.markHeight}
                className="h-8 w-auto shrink-0 rounded bg-white p-1 object-contain"
              />
              <div className="min-w-0">
                <span className="block truncate font-display text-sm font-bold text-white">
                  {brand.shortName}
                </span>
                <span className="block truncate text-[0.65rem] font-semibold tracking-wider text-sky-contrast uppercase">
                  Operations
                </span>
              </div>
            </div>
            <button
              type="button"
              autoFocus
              aria-label="Close workspace navigation"
              onClick={() => setDrawerOpen(false)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {renderNavLinks(false, () => setDrawerOpen(false))}
          </div>
          {authenticated && (
            <div className="border-t border-white/10 p-3">
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <LogOut aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span>{signingOut ? "Signing out…" : "Sign out"}</span>
              </button>
            </div>
          )}
        </div>
      </dialog>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open workspace navigation"
              aria-expanded={drawerOpen}
              aria-controls="admin-mobile-drawer"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 md:hidden"
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold text-slate-900 sm:text-lg">
                {activeItem?.label ?? "Admin Workspace"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${badge.pillClass}`}
            >
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${badge.dotClass}`} />
              <span className="hidden sm:inline">{badge.label}</span>
              <span className="sm:hidden">
                {source === "production-database" ? "Live" : "Preview"}
              </span>
            </span>
            {authenticated && (
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 md:hidden"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Sign out</span>
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
          {logoutError && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {logoutError}
            </p>
          )}
          {source === "staging-preview-mock" && (
            <p
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950 sm:text-sm"
            >
              Staging preview mode: authenticated via the staging session boundary using
              representative mock data. Live production database roles are not connected to staging.
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
