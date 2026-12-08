import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { brand } from "@/data/site";
import { LocaleProvider } from "@/lib/locale";
import { useTranslations } from "@/data/translations";
import { getLocalizedRouteMetadata } from "@/data/translations/metadata";
import { useLocale } from "@/lib/locale";
import { absoluteUrl } from "@/lib/seo";

function NotFoundContent() {
  const { common } = useTranslations();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">
          {common.errors.notFoundHeading}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{common.errors.notFoundDesc}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {common.errors.goHome}
          </Link>
        </div>
      </div>
    </div>
  );
}

function NotFoundComponent() {
  return (
    <LocaleProvider>
      <NotFoundContent />
    </LocaleProvider>
  );
}

function ErrorContent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const { common } = useTranslations();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {common.errors.errorHeading}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{common.errors.errorDesc}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {common.errors.tryAgain}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {common.errors.goHome}
          </a>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent(props: ErrorComponentProps) {
  return (
    <LocaleProvider>
      <ErrorContent {...props} />
    </LocaleProvider>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "author", content: brand.name },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: brand.name },
      { property: "og:image", content: absoluteUrl(brand.ogImage) },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: brand.name },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: brand.faviconPath, sizes: "any" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
      { rel: "apple-touch-icon", href: brand.appleTouchIconPath },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { pathname, isPending } = useRouterState({
    select: (state) => ({
      pathname: state.location.pathname,
      isPending: state.status === "pending",
    }),
  });
  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  const isParticipantArea = pathname === "/participant" || pathname.startsWith("/participant/");
  const isPortalArea = pathname === "/portal" || pathname.startsWith("/portal/");
  const isAppShell = isAdminArea || isParticipantArea || isPortalArea;

  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <LocalizedMetadata pathname={pathname} />
        {isPending && (
          <div
            role="progressbar"
            aria-label="Navigating"
            aria-busy="true"
            data-route-pending-bar
            className="fixed inset-x-0 top-0 z-[100] h-1 overflow-hidden bg-sky/20"
          >
            <div className="h-full w-1/2 animate-pulse bg-sky" />
          </div>
        )}
        <div className="flex min-h-screen flex-col">
          {!isAppShell && <Navbar />}
          <main className="flex-1">
            {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
            <Outlet />
          </main>
          {!isAppShell && <Footer />}
        </div>
      </LocaleProvider>
    </QueryClientProvider>
  );
}

function LocalizedMetadata({ pathname }: { pathname: string }) {
  const { locale } = useLocale();

  useEffect(() => {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) return;

    const metadata = getLocalizedRouteMetadata(locale, pathname);
    document.title = metadata.title;
    const tags: Array<[string, string]> = [
      ['meta[name="description"]', metadata.description],
      ['meta[property="og:title"]', metadata.title],
      ['meta[property="og:description"]', metadata.description],
      ['meta[name="twitter:title"]', metadata.title],
      ['meta[name="twitter:description"]', metadata.description],
    ];
    for (const [selector, content] of tags) {
      const element = document.querySelector<HTMLMetaElement>(selector);
      if (element) element.content = content;
    }
  }, [locale, pathname]);

  return null;
}
