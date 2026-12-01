import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getReferralReviewHistory,
  submitReferralReviewTransition,
} from "@/lib/admin-referral-review.functions";
import { adminLabel } from "@/lib/admin-reads";
import type { ReferralReviewStatus } from "../../../../api/src/admin-referral-review";

type History = Awaited<ReturnType<typeof getReferralReviewHistory>>;

export function AdminReferralReview({
  id,
  initialStatus,
  initialRevision,
}: {
  id: string;
  initialStatus: ReferralReviewStatus;
  initialRevision: string;
}) {
  const load = useServerFn(getReferralReviewHistory);
  const save = useServerFn(submitReferralReviewTransition);
  const [history, setHistory] = useState<Extract<History, { status: "ready" }>["history"] | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rationale, setRationale] = useState("");
  const [decision, setDecision] = useState<"approved" | "rejected" | "">("");
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const result = await load({ data: { id } });
      if (result.status === "ready") {
        setHistory(result.history);
        return true;
      } else {
        setHistory(null);
        setMessage(
          result.status === "denied"
            ? "Referral review access is unavailable."
            : "Could not load referral review history.",
        );
        return false;
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_referral_review_ui_load_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setHistory(null);
      setMessage("Could not load referral review history.");
      return false;
    } finally {
      setLoading(false);
    }
  }, [id, load]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!history || !rationale.trim() || !confirmed) {
      setMessage("A rationale and confirmation are required.");
      return;
    }
    const nextStatus =
      history.status === "pending"
        ? "under_review"
        : history.status === "under_review"
          ? decision
          : "";
    if (nextStatus !== "under_review" && nextStatus !== "approved" && nextStatus !== "rejected") {
      setMessage("Choose a valid review transition.");
      return;
    }
    setSaving(true);
    setMessage("");
    let recorded = false;
    try {
      const result = await save({
        data: {
          id,
          input: {
            expectedStatus: history.status,
            nextStatus,
            revision: history.revision,
            rationale: rationale.trim(),
          },
        },
      });
      if (result === "saved") {
        recorded = true;
        setRationale("");
        setDecision("");
        setConfirmed(false);
        const refreshed = await refresh();
        setMessage(
          refreshed
            ? "Referral review transition recorded in the audit history."
            : "Transition recorded, but the history could not be refreshed.",
        );
      } else if (result === "conflict") {
        setHistory(null);
        setMessage("This referral changed concurrently. Reload before continuing.");
      } else if (result === "invalid") {
        setMessage("Transition rejected. Provide a valid rationale and try again.");
      } else if (result === "denied") {
        setHistory(null);
        setMessage("Referral review access is unavailable.");
      } else {
        setMessage("Referral review is unavailable. Reload before retrying.");
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_referral_review_ui_save_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setHistory(null);
      setMessage(
        recorded
          ? "Transition recorded, but history could not be refreshed."
          : "Referral review is unavailable. Reload before retrying.",
      );
    } finally {
      setSaving(false);
    }
  }

  const status = history?.status ?? initialStatus;
  const revision = history?.revision ?? initialRevision;
  return (
    <section className="mt-5 grid gap-4 border-t border-border pt-5" aria-label="Referral review">
      <div>
        <h4 className="font-semibold text-navy">Referral review</h4>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          This decision applies only to referral review. It does not determine duplicate status,
          admission, successful registration or reward eligibility. Use a concise, non-sensitive
          rationale; do not include student names, contact details or evidence documents.
        </p>
      </div>
      <p className="text-sm font-semibold">
        Review status: {adminLabel(status)} · Revision {revision}
      </p>
      {loading && <p role="status">Loading referral review history…</p>}
      {message && (
        <p role="status" className="text-sm text-navy">
          {message}
        </p>
      )}
      {!history && !loading && (
        <button
          type="button"
          onClick={() => void refresh()}
          className="btn w-fit border border-border"
        >
          Reload review history
        </button>
      )}
      {history && (
        <>
          {history.items.length > 0 && (
            <ol aria-label="Referral review history" className="grid gap-3">
              {history.items.map((item) => (
                <li key={item.id} className="rounded-lg border border-border p-3 text-sm">
                  <p>
                    {adminLabel(item.previousStatus)} → {adminLabel(item.status)}
                  </p>
                  <p>
                    Administrator: {item.actorId} ·{" "}
                    <time dateTime={item.changedAt}>{item.changedAt}</time>
                  </p>
                  <p>Rationale: {item.rationale}</p>
                </li>
              ))}
            </ol>
          )}
          {status !== "approved" && status !== "rejected" && (
            <form onSubmit={submit} className="grid gap-3">
              {status === "under_review" && (
                <fieldset className="grid gap-2">
                  <legend className="text-sm font-semibold text-navy">Decision</legend>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={`review-${id}`}
                      value="approved"
                      checked={decision === "approved"}
                      onChange={() => setDecision("approved")}
                      required
                    />
                    Approve referral submission
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={`review-${id}`}
                      value="rejected"
                      checked={decision === "rejected"}
                      onChange={() => setDecision("rejected")}
                      required
                    />
                    Reject referral submission
                  </label>
                </fieldset>
              )}
              <label className="grid gap-2 text-sm font-semibold">
                Decision rationale
                <textarea
                  value={rationale}
                  onChange={(event) => setRationale(event.target.value)}
                  required
                  maxLength={1000}
                  className="min-h-24 rounded-lg border border-input bg-white p-3"
                />
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  required
                />
                I confirm this transition will be permanently recorded.
              </label>
              <button type="submit" disabled={saving || loading} className="btn btn-primary w-fit">
                {saving
                  ? "Recording…"
                  : status === "pending"
                    ? "Start review"
                    : "Record final decision"}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
