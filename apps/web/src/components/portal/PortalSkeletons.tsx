export function PortalShellSkeleton() {
  return (
    <div
      data-portal-loading-skeleton
      aria-busy="true"
      aria-label="Loading Student Portal"
      className="flex min-h-screen w-full overflow-x-clip bg-slate-50 text-navy"
    >
      <aside className="hidden w-64 shrink-0 flex-col justify-between bg-navy px-4 py-6 lg:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div className="h-8 w-8 animate-pulse rounded-lg bg-white/15" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-24 animate-pulse rounded bg-white/20" />
              <div className="h-2.5 w-20 animate-pulse rounded bg-white/10" />
            </div>
          </div>
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-11 w-full animate-pulse rounded-xl bg-white/10" />
            ))}
          </div>
        </div>
        <div className="space-y-2 border-t border-white/15 pt-4">
          <div className="h-3.5 w-32 animate-pulse rounded bg-white/15" />
          <div className="h-3 w-40 animate-pulse rounded bg-white/10" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-14 border-b border-border bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center justify-between">
            <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
            <div className="h-8 w-16 animate-pulse rounded-lg bg-slate-200" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <PortalOverviewSkeleton />
        </div>
      </div>
    </div>
  );
}

export function PortalOverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading overview" className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
          <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
        </div>
        <div className="h-11 w-36 animate-pulse rounded-xl bg-slate-200" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-2xl border border-border bg-white p-5">
            <div className="h-3.5 w-24 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-7 w-12 animate-pulse rounded bg-slate-200" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-white p-6">
        <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-16 w-full animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function PortalApplicationsSkeleton() {
  return (
    <div
      data-portal-applications-loading
      aria-busy="true"
      aria-label="Loading applications"
      className="grid gap-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
          <div className="h-7 w-48 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-72 animate-pulse rounded bg-slate-200" />
        </div>
        <div className="h-11 w-40 animate-pulse rounded-xl bg-slate-200" />
      </div>
      <div className="grid gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="rounded-2xl border border-border bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 space-y-2.5">
                <div className="flex gap-2">
                  <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                  <div className="h-5 w-20 animate-pulse rounded-full bg-slate-200" />
                </div>
                <div className="h-5 w-64 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-52 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-10 w-28 animate-pulse rounded-xl bg-slate-200" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PortalApplicationDetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading application details" className="grid gap-6">
      <div className="flex items-center justify-between">
        <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
        <div className="h-6 w-24 animate-pulse rounded-full bg-slate-200" />
      </div>
      <div className="space-y-2">
        <div className="h-3.5 w-32 animate-pulse rounded bg-slate-200" />
        <div className="h-8 w-72 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-56 animate-pulse rounded bg-slate-100" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-white p-6 lg:col-span-2">
          <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="h-14 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-white p-6">
          <div className="h-5 w-32 animate-pulse rounded bg-slate-200" />
          <div className="mt-4 space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PortalFormSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading page" className="grid max-w-2xl gap-6">
      <div className="space-y-2">
        <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
        <div className="h-7 w-40 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-72 animate-pulse rounded bg-slate-100" />
      </div>
      <div className="grid gap-4 rounded-2xl border border-border bg-white p-6">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="space-y-2">
            <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
            <div className="h-11 w-full animate-pulse rounded-xl bg-slate-100" />
          </div>
        ))}
        <div className="h-11 w-32 animate-pulse rounded-xl bg-slate-200" />
      </div>
    </div>
  );
}
