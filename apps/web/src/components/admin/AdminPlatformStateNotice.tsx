import { AlertCircle, RefreshCw, ShieldAlert } from "lucide-react";

export function AdminStagingIsolationNotice({ areaLabel }: { areaLabel: string }) {
  return (
    <div
      data-admin-staging-isolated
      role="status"
      className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="min-w-0 space-y-2">
          <h2 className="text-base font-bold text-navy">
            Live {areaLabel} data is isolated from Preview mode
          </h2>
          <p className="text-sm leading-relaxed text-amber-950/90">
            Preview currently shares a Supabase project with production, so live production records
            and administrator credentials are intentionally blocked here. Mock data is not
            substituted for platform records.
          </p>
          <p className="text-xs leading-relaxed text-amber-900/80">
            To enable live staging administration for {areaLabel}, provision a dedicated staging
            Supabase project, apply the migrations there, and configure{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
              ADMIN_STAGING_READ_ENABLED=true
            </code>{" "}
            with{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
              ADMIN_STAGING_PREVIEW_MOCK_ENABLED=false
            </code>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

export function AdminUnavailableNotice({
  title,
  message,
  onRetry,
  retrying = false,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <div
      data-admin-unavailable
      role="alert"
      className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-950"
    >
      <div className="flex items-start gap-3">
        <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-navy">{title}</h2>
          <p className="mt-1 text-sm text-rose-900">{message}</p>
          {onRetry && (
            <button
              type="button"
              disabled={retrying}
              onClick={onRetry}
              className="btn btn-primary mt-4 min-h-10 gap-2 px-4 text-sm font-semibold"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`}
              />
              <span>{retrying ? "Retrying..." : "Try again"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
