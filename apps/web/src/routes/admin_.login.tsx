import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { brand } from "@/data/site";
import { getAdminSession, logInAdmin, logOutAdmin } from "@/lib/admin-login.functions";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin_/login")({
  loader: () => getAdminSession(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  head: () =>
    pageMeta(
      "Administrator sign-in",
      "Administrator access is not enabled. Participant sign-in does not provide administrator access.",
      { noindex: true },
    ),
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const initialState = Route.useLoaderData();
  const [state, setState] = useState(initialState);
  useEffect(() => {
    setState(initialState);
  }, [initialState]);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"error" | "info">("error");
  const [busy, setBusy] = useState(false);
  const login = useServerFn(logInAdmin);
  const logout = useServerFn(logOutAdmin);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setMessageTone("error");
    const form = new FormData(event.currentTarget);
    try {
      const result = await login({
        data: {
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
        },
      });
      setState(result);
      if (result === "signed-in") {
        await router.navigate({
          to: "/admin",
        });
      } else {
        setMessageTone("error");
        setMessage(
          result === "signed-out" ? "Sign-in was not accepted." : "Sign-in is unavailable.",
        );
      }
    } catch (error: unknown) {
      setMessageTone("error");
      const status =
        error instanceof Response
          ? error.status
          : typeof error === "object" &&
              error !== null &&
              "status" in error &&
              typeof error.status === "number"
            ? error.status
            : undefined;
      if (error === "signed-out" || status === 401 || status === 403) {
        setState("signed-out");
        setMessage("Sign-in was not accepted.");
      } else {
        setMessage("Sign-in is unavailable.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      const result = await logout();
      setState(result === "signed-out" ? result : "unavailable");
      setMessageTone(result === "signed-out" ? "info" : "error");
      setMessage(
        result === "signed-out"
          ? "Signed out."
          : "Local access cleared; provider sign-out is unconfirmed.",
      );
    } catch {
      setMessageTone("error");
      setMessage("Sign-out is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-border bg-white">
        <div className="container-site flex min-h-20 items-center justify-between gap-4 py-3">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-3 rounded-lg"
            aria-label={`${brand.name} home`}
          >
            <img
              src={brand.markImage}
              alt=""
              width={brand.markWidth}
              height={brand.markHeight}
              className="h-11 w-auto shrink-0 object-contain"
            />
            <span className="min-w-0">
              <span className="block font-display text-lg leading-tight font-bold tracking-tight text-navy">
                {brand.shortName}
              </span>
              <span className="eyebrow text-[0.65rem] text-sky">ADMINISTRATION</span>
            </span>
          </Link>
          <Link
            to="/login"
            className="btn btn-light min-h-11 shrink-0 px-3 text-xs sm:px-4 sm:text-sm"
          >
            <span className="hidden sm:inline">Participant sign-in</span>
            <span className="sm:hidden">Participant</span>
          </Link>
        </div>
      </header>

      <main className="container-site grid flex-1 items-center gap-6 py-10 sm:py-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(18rem,0.95fr)] lg:gap-8">
        <section
          aria-labelledby="admin-login-title"
          className="rounded-3xl border border-border bg-white p-6 shadow-panel sm:p-9 lg:p-11"
        >
          <p className="eyebrow text-sky">Secure administration</p>
          <h1
            id="admin-login-title"
            className="mt-3 text-[clamp(2rem,6vw,3rem)] leading-[1.08] font-bold text-navy"
          >
            Administrator sign-in
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {state === "disabled"
              ? "Administrator access is not enabled. No credentials are accepted, and no administrator session can be created from this page."
              : "Use your separate administrator sign-in. Participant accounts cannot access this workspace."}
          </p>
          {state !== "disabled" &&
            (state === "signed-in" ? (
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/admin" className="btn btn-primary min-h-11">
                  Open workspace
                </Link>
                <button
                  type="button"
                  className="btn border border-border"
                  disabled={busy}
                  onClick={signOut}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <form className="mt-6 grid gap-4" onSubmit={submit}>
                <label className="grid gap-2 text-sm font-medium">
                  Email
                  <input
                    className="min-h-11 rounded-lg border border-border px-3"
                    type="email"
                    name="email"
                    autoComplete="username"
                    required
                    maxLength={254}
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Password
                  <input
                    className="min-h-11 rounded-lg border border-border px-3"
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    required
                    maxLength={256}
                  />
                </label>
                <button className="btn btn-primary min-h-11" type="submit" disabled={busy}>
                  Sign in
                </button>
              </form>
            ))}
          {message && (
            <p
              role="alert"
              className={
                messageTone === "error"
                  ? "mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
                  : "mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
              }
            >
              {message}
            </p>
          )}
          <p
            role="status"
            className="mt-6 rounded-2xl border border-sky/20 bg-sky/5 p-4 text-sm leading-relaxed text-navy"
          >
            {state === "disabled"
              ? "The referral programme remains closed to real data and operations while the required access, privacy, and security approvals are pending."
              : "Administrator access is governed by FranklyEdu access, privacy, and security approvals. All actions are recorded in the audit history."}
          </p>
          <Link
            to="/login"
            className="btn btn-primary mt-7 min-h-12 w-full justify-center sm:w-auto"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Go to participant sign-in
          </Link>
        </section>

        <aside className="card-navy flex min-h-64 flex-col justify-center p-6 sm:p-8 lg:p-10">
          <span className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-sky-contrast">
            <ShieldCheck aria-hidden="true" className="h-6 w-6" />
          </span>
          <p className="eyebrow text-sky-contrast">Separate access boundary</p>
          <h2 className="mt-2 text-2xl font-bold leading-tight text-white">
            Participant access is not administrator access
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-navy-muted">
            Signing in to the participant portal cannot grant administrator permissions. Admin
            sign-in uses a separate provider session and never loads participant cookies.
          </p>
        </aside>
      </main>

      <footer className="border-t border-border bg-white">
        <div className="container-site flex flex-wrap items-center justify-between gap-3 py-4 text-xs text-muted-foreground">
          <span>{brand.name}</span>
          <Link to="/" className="min-h-11 inline-flex items-center font-semibold text-navy">
            Return to the public site
          </Link>
        </div>
      </footer>
    </div>
  );
}
