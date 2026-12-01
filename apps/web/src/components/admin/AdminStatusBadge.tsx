import { adminLabel } from "@/lib/admin-reads";

const positiveStatuses = new Set([
  "approved",
  "confirmed",
  "enrolled",
  "qualified",
  "recorded",
  "paid",
  "fulfilled",
  "resolved",
  "not_duplicate",
]);

const warningStatuses = new Set([
  "pending",
  "under_review",
  "submitted",
  "contacted",
  "application_in_progress",
  "in_progress",
  "received",
  "legacy_unknown",
  "awaiting_payment",
]);

const dangerStatuses = new Set([
  "rejected",
  "ineligible",
  "not_eligible",
  "confirmed_duplicate",
  "unable_to_complete",
]);

export function AdminStatusBadge({ status, label }: { status: string; label?: string }) {
  const normalized = status.trim().toLowerCase().replaceAll(" ", "_");
  const tone = positiveStatuses.has(normalized)
    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
    : dangerStatuses.has(normalized)
      ? "border-red-200 bg-red-50 text-red-800"
      : warningStatuses.has(normalized)
        ? "border-amber-200 bg-amber-50 text-amber-900"
        : "border-slate-200 bg-slate-100 text-slate-700";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tone}`}
    >
      {label ?? adminLabel(status)}
    </span>
  );
}
