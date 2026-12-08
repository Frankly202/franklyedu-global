import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  FileText,
  Globe,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PlusCircle,
  Shield,
  User,
  Users,
  X,
} from "lucide-react";
import { brand } from "@/data/site";

interface StudentPortalShellProps {
  email: string;
  fullName: string | null;
  onSignOut: () => void;
  signingOut: boolean;
  children: ReactNode;
}

const navItems = [
  { to: "/portal", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/portal/applications", label: "My Applications", icon: FileText, exact: false },
  { to: "/application", label: "Submit Application", icon: PlusCircle, exact: true },
  { to: "/portal/referrals", label: "Referral Programme", icon: Users, exact: false },
  { to: "/portal/profile", label: "Profile", icon: User, exact: false },
  { to: "/portal/account", label: "Account & Security", icon: Shield, exact: false },
] as const;

export function StudentPortalShell({
  email,
  fullName,
  onSignOut,
  signingOut,
  children,
}: StudentPortalShellProps) {
  const { pathname, isPending, pendingPath } = useRouterState({
    select: (state) => ({
      pathname: state.resolvedLocation?.pathname ?? state.location.pathname,
      isPending: state.status === "pending",
      pendingPath: state.location.pathname,
    }),
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (mobileOpen && !dialog.open) dialog.showModal();
    if (!mobileOpen && dialog.open) dialog.close();
  }, [mobileOpen]);

  const isActive = (to: string, exact: boolean) => {
    if (exact) return pathname === to;
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  const isPendingLink = (to: string, exact: boolean) => {
    if (!isPending || pendingPath === pathname) return false;
    if (exact) return pendingPath === to;
    return pendingPath === to || pendingPath.startsWith(`${to}/`);
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Student portal navigation" className="grid gap-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.to, item.exact);
        const loading = isPendingLink(item.to, item.exact);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-busy={loading}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-white/15 text-white shadow-sm"
                : loading
                  ? "bg-white/10 text-white"
                  : "text-white/80 hover:bg-white/10 hover:text-white"
            }`}
          >
            {loading ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div
      data-student-portal-workspace
      className="flex min-h-screen w-full overflow-x-clip bg-slate-50 text-navy"
    >
      {/* Desktop Sidebar */}
      <aside
        data-student-portal-sidebar
        className="hidden w-64 shrink-0 flex-col justify-between bg-navy px-4 py-6 text-white lg:flex"
      >
        <div>
          <Link
            to="/portal"
            className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-white transition-opacity hover:opacity-90"
          >
            <img
              src={brand.markImage}
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg bg-white/10 object-contain p-0.5"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">{brand.shortName}</p>
              <p className="truncate text-[11px] text-white/70">Student Portal</p>
            </div>
          </Link>

          <div className="mt-6">{renderNavLinks()}</div>
        </div>

        <div className="border-t border-white/15 pt-4">
          <div className="mb-3 px-2">
            {fullName && <p className="truncate text-sm font-semibold text-white">{fullName}</p>}
            <p className="truncate text-xs text-white/70">{email}</p>
          </div>
          <div className="grid gap-1">
            <Link
              to="/"
              className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white"
            >
              <Globe aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Public Website</span>
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={onSignOut}
              className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-left text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-60"
            >
              <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setMobileOpen(false);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setMobileOpen(false);
        }}
        className="m-0 h-full max-h-none w-72 max-w-[85vw] bg-navy p-0 text-white backdrop:bg-navy/60"
      >
        <div className="flex h-full flex-col justify-between p-4">
          <div>
            <div className="flex items-center justify-between pb-4">
              <span className="text-sm font-bold text-white">{brand.shortName} · Portal</span>
              <button
                type="button"
                aria-label="Close portal navigation"
                onClick={() => setMobileOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
          </div>

          <div className="border-t border-white/15 pt-4">
            <p className="mb-3 truncate px-2 text-xs text-white/75">{email}</p>
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white"
            >
              <Globe aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Public Website</span>
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => {
                setMobileOpen(false);
                onSignOut();
              }}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white"
            >
              <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </div>
      </dialog>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <button
            type="button"
            aria-label="Open student portal navigation"
            onClick={() => setMobileOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-navy hover:bg-muted"
          >
            <Menu aria-hidden="true" className="h-4 w-4" />
            <span>Menu</span>
          </button>
          <span className="truncate text-sm font-bold text-navy">Student Portal</span>
          <Link
            to="/application"
            className="inline-flex min-h-9 items-center rounded-lg bg-navy px-3 text-xs font-semibold text-white"
          >
            Apply
          </Link>
        </header>

        <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </div>
    </div>
  );
}
