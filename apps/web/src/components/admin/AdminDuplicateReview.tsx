import { useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getDuplicateHistory, submitDuplicateDecision } from "@/lib/admin-duplicates.functions";
import { adminLabel } from "@/lib/admin-reads";
import type { DuplicateHistory, DuplicateOutcome } from "../../../../api/src/admin-duplicates";

export function AdminDuplicateReview({
  id,
  onOutcomeChange,
}: {
  id: string;
  onOutcomeChange: (outcome: DuplicateOutcome) => void;
}) {
  const load = useServerFn(getDuplicateHistory);
  const save = useServerFn(submitDuplicateDecision);
  const [history, setHistory] = useState<DuplicateHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [outcome, setOutcome] = useState<DuplicateOutcome | "">("");
  const [rationale, setRationale] = useState("");
  const [reference, setReference] = useState("");
  const [reviewedEvidence, setReviewedEvidence] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const hasPriorDecision = Boolean(history?.items[0]?.previousDecisionId);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void load({ data: { id, before: null } })
      .then((result) => {
        if (!active) return;
        if (result.status === "ready") setHistory(result.history);
        else
          setMessage(
            result.status === "denied"
              ? "Review access is unavailable."
              : "Could not load review history.",
          );
      })
      .catch((error: unknown) => {
        console.error(
          JSON.stringify({
            event: "admin_duplicate_ui_load_failure",
            errorType: error instanceof Error ? error.name : "UnknownError",
          }),
        );
        if (active) setMessage("Could not load review history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, load]);

  async function older() {
    if (!history?.nextBefore) return;
    setLoading(true);
    try {
      const result = await load({ data: { id, before: history.nextBefore } });
      if (result.status !== "ready") {
        setMessage("Could not load earlier review history.");
      } else if (
        result.history.revision !== history.revision ||
        result.history.status !== history.status
      ) {
        setHistory(null);
        setMessage("This review changed. Close and reopen it before continuing.");
      } else {
        setHistory({
          ...history,
          items: [...history.items, ...result.history.items],
          nextBefore: result.history.nextBefore,
        });
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_duplicate_ui_history_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setMessage("Could not load earlier review history.");
    } finally {
      setLoading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !history ||
      !outcome ||
      !rationale.trim() ||
      !confirmed ||
      ((history.status !== "pending" || outcome !== "pending") && !reviewedEvidence)
    ) {
      setMessage("Choose an outcome, provide a rationale and complete the required confirmations.");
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
            outcome,
            rationale: rationale.trim(),
            reference: reference || null,
            revision: history.revision,
            reviewedEvidence,
          },
        },
      });
      if (result === "saved") {
        recorded = true;
        const fresh = await load({ data: { id, before: null } });
        setHistory(fresh.status === "ready" ? fresh.history : null);
        if (fresh.status === "ready") onOutcomeChange(fresh.history.status);
        setOutcome("");
        setRationale("");
        setReference("");
        setReviewedEvidence(false);
        setConfirmed(false);
        setMessage(
          fresh.status === "ready"
            ? "Review recorded in the audit history."
            : "Review recorded, but history could not be refreshed.",
        );
      } else if (result === "conflict") {
        setHistory(null);
        setMessage("This review changed. Close and reopen it before continuing.");
      } else if (result === "invalid")
        setMessage("Review rejected. Check your rationale, reference and confirmations.");
      else if (result === "denied") {
        setHistory(null);
        setMessage("Review access is unavailable.");
      } else setMessage("Review unavailable. No change was confirmed; reload before retrying.");
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_duplicate_ui_save_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setHistory(null);
      setMessage(
        recorded
          ? "Review recorded, but history could not be refreshed."
          : "Review unavailable. No change was confirmed; reload before retrying.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="mt-5 grid gap-4 border-t border-border pt-5"
      aria-label="Duplicate investigation"
    >
      <h4 className="font-semibold text-navy">Duplicate investigation</h4>
      <p className="text-sm text-slate-600">
        Confirm a duplicate only with reliable evidence of the same student; a name, email or phone
        match alone is insufficient. Choose not duplicate only when evidence establishes different
        students. Otherwise keep pending. Review available student details and admission records
        together, preferring an independently verified authoritative student or admission identifier
        when available.
      </p>
      <p className="text-sm text-slate-600">
        Review evidence externally. Do not enter student names, contact details, sensitive documents
        or other personal information in the rationale or reference. This decision changes only this
        pair.
      </p>
      <p className="text-sm text-slate-600">
        This system does not check existing students or prior leads, or award referral credit.
        Earlier submission in this pair does not establish first-valid priority.
      </p>
      {loading && <p role="status">Loading review history…</p>}
      {message && (
        <p role="status" className="text-sm text-navy">
          {message}
        </p>
      )}
      {history && (
        <>
          <p className="text-sm font-semibold">Current outcome: {adminLabel(history.status)}</p>
          <ol aria-label="Review history" className="grid gap-3">
            {history.items.map((item) => (
              <li key={item.id} className="rounded-lg border border-border p-3 text-sm">
                <p>
                  {adminLabel(item.eventType)}: {adminLabel(item.previousStatus)} →{" "}
                  {adminLabel(item.outcome)}
                </p>
                <p>
                  Administrator: {item.actorId} ·{" "}
                  <time dateTime={item.occurredAt}>{item.occurredAt}</time>
                </p>
                <p>Rationale: {item.rationale ?? "Not recorded in the older decision"}</p>
                {item.reference && <p>Evidence reference: {item.reference}</p>}
                {item.previousDecisionId && <p>Previous decision: {item.previousDecisionId}</p>}
              </li>
            ))}
          </ol>
          {history.nextBefore && (
            <button
              type="button"
              disabled={loading || saving}
              onClick={() => void older()}
              className="btn border border-border"
            >
              Load older history
            </button>
          )}
          <form onSubmit={submit} className="grid gap-3">
            <label className="grid gap-2 text-sm font-semibold">
              Outcome
              <select
                value={outcome}
                onChange={(event) => {
                  const value = event.target.value;
                  setOutcome(
                    value === "pending" ||
                      value === "confirmed_duplicate" ||
                      value === "not_duplicate"
                      ? value
                      : "",
                  );
                }}
                required
                className="min-h-11 rounded-lg border border-input bg-white px-3"
              >
                <option value="">Choose outcome</option>
                <option value="pending">
                  {history.status === "pending"
                    ? "Still pending / insufficient evidence"
                    : "Reopen as pending"}
                </option>
                {history.status !== "confirmed_duplicate" && (
                  <option value="confirmed_duplicate">Confirmed duplicate</option>
                )}
                {history.status !== "not_duplicate" && (
                  <option value="not_duplicate">Not a duplicate</option>
                )}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              Non-sensitive rationale
              <textarea
                value={rationale}
                onChange={(event) => setRationale(event.target.value)}
                required
                maxLength={1000}
                className="min-h-24 rounded-lg border border-input bg-white p-3"
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              External evidence reference (if available)
              <input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                maxLength={64}
                pattern="[A-Za-z0-9._:/-]+"
                className="min-h-11 rounded-lg border border-input bg-white px-3"
              />
            </label>
            {(history.status !== "pending" || (outcome && outcome !== "pending")) && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={reviewedEvidence}
                  onChange={(event) => setReviewedEvidence(event.target.checked)}
                  required
                />
                {history.status !== "pending" || hasPriorDecision
                  ? "I reviewed the original evidence before correcting this decision."
                  : "I reviewed the evidence required for this outcome."}
              </label>
            )}
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                required
              />{" "}
              I confirm this pair-only review will be permanently recorded.
            </label>
            <button type="submit" disabled={saving || loading} className="btn btn-primary">
              {saving ? "Recording…" : "Record review"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
