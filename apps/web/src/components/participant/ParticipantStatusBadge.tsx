import type { ParticipantBadgeTone } from "@/lib/participant-workspace";

const TONE_CLASSES: Record<ParticipantBadgeTone, string> = {
  neutral: "border-slate-200 bg-slate-100 text-slate-700",
  info: "border-sky/30 bg-sky/10 text-navy",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  danger: "border-red-200 bg-red-50 text-red-800",
};

export function ParticipantStatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: ParticipantBadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}
