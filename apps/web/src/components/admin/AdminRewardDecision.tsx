import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getRewardDecisionHistory,
  submitRewardDecision,
  submitRewardPayment,
} from "@/lib/admin-reward-decisions.functions";
import { adminLabel } from "@/lib/admin-reads";
import type { RewardHistory, RewardOutcome } from "../../../../api/src/admin-reward-decisions";

export function AdminRewardDecision({ id }: { id: string }) {
  const load = useServerFn(getRewardDecisionHistory);
  const save = useServerFn(submitRewardDecision);
  const savePayment = useServerFn(submitRewardPayment);
  const [history, setHistory] = useState<RewardHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [outcome, setOutcome] = useState<RewardOutcome | "">("");
  const [rationale, setRationale] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [internalReference, setInternalReference] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await load({ data: { id } });
      if (result.status !== "ready") {
        setHistory(null);
        setMessage(
          result.status === "denied"
            ? "Reward access is unavailable."
            : "Could not load reward history.",
        );
        return false;
      }
      setHistory(result.history);
      return true;
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_reward_ui_load_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setHistory(null);
      setMessage("Could not load reward history.");
      return false;
    } finally {
      setLoading(false);
    }
  }, [id, load]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const qualification = history?.qualification;
  const stage =
    !qualification || qualification.decision === "pending"
      ? "eligibility"
      : qualification.decision === "qualified" && qualification.approvalStatus === "pending"
        ? "approval"
        : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!history || !stage || !outcome || !rationale.trim() || !confirmed) {
      setMessage("Choose an outcome, provide a rationale and confirm the decision.");
      return;
    }
    setSaving(true);
    setMessage("");
    let recorded = false;
    try {
      const result = await save({
        data: { id, input: { stage, outcome, rationale: rationale.trim() } },
      });
      if (result === "saved") {
        recorded = true;
        setOutcome("");
        setRationale("");
        setConfirmed(false);
        setMessage(
          (await refresh())
            ? "Reward decision recorded in the audit history."
            : "Decision recorded, but history could not be refreshed.",
        );
      } else {
        if (result === "conflict" || result === "denied") setHistory(null);
        setMessage(
          result === "conflict"
            ? "The reward changed or its prerequisite is unavailable. Reload before continuing."
            : result === "invalid"
              ? "Check the decision and rationale."
              : result === "denied"
                ? "Reward access is unavailable."
                : "Reward decision unavailable. Reload before retrying.",
        );
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_reward_ui_save_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setHistory(null);
      setMessage(
        recorded
          ? "Decision recorded, but history could not be refreshed."
          : "Reward decision unavailable. Reload before retrying.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!history || !qualification || !paidAt || !paymentConfirmed) {
      setMessage("Provide the payment date and confirm the payment record.");
      return;
    }
    setSavingPayment(true);
    setMessage("");
    let recorded = false;
    try {
      const result = await savePayment({
        data: {
          id,
          input: {
            paidAt,
            ...(internalReference.trim() ? { internalReference: internalReference.trim() } : {}),
          },
        },
      });
      if (result === "saved") {
        recorded = true;
        setInternalReference("");
        setPaymentConfirmed(false);
        setMessage(
          (await refresh())
            ? "Offline payment recorded in the audit history."
            : "Payment recorded, but history could not be refreshed.",
        );
      } else {
        if (result === "conflict" || result === "denied") setHistory(null);
        setMessage(
          result === "conflict"
            ? "Payment is already recorded or reward changed. Reload before continuing."
            : result === "invalid"
              ? "Check the payment date and reference."
              : result === "denied"
                ? "Payment recording is unauthorized."
                : "Payment recording unavailable. Reload before retrying.",
        );
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_payment_ui_save_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setHistory(null);
      setMessage(
        recorded
          ? "Payment recorded, but history could not be refreshed."
          : "Payment recording unavailable. Reload before retrying.",
      );
    } finally {
      setSavingPayment(false);
    }
  }

  return (
    <section className="mt-5 grid gap-4 border-t border-border pt-5" aria-label="Reward decision">
      <h4 className="font-semibold text-navy">Reward eligibility and approval</h4>
      <p className="text-sm text-slate-600">
        Local testing only. A manually confirmed registration is required. Existing-student checks
        and first-valid attribution remain unresolved; this workflow does not establish ownership.
        Eligibility, approval and payment recording are separate. Recording an offline payment
        requires an approved reward and reflects a completed transfer; it does not execute a
        transfer. Do not include names, contact details or evidence documents in the rationale.
      </p>
      {loading && <p role="status">Loading reward history…</p>}
      {message && (
        <p role="status" className="text-sm text-navy">
          {message}
        </p>
      )}
      {!history && !loading && (
        <button
          type="button"
          className="btn w-fit border border-border"
          onClick={() => void refresh()}
        >
          Reload reward history
        </button>
      )}
      {history && (
        <>
          <p className="text-sm">
            Registration: {history.registrationConfirmed ? "Confirmed" : "Not confirmed"}
          </p>
          {qualification ? (
            <p className="text-sm">
              Eligibility: {adminLabel(qualification.decision)} · Approval:{" "}
              {adminLabel(qualification.approvalStatus)} · Amount: {qualification.amount}{" "}
              {qualification.currency} · Payment: {qualification.paid ? "Recorded" : "Not recorded"}
            </p>
          ) : (
            <p className="text-sm">
              No reward decision recorded. The current student reward is snapshotted when
              eligibility is recorded.
            </p>
          )}
          {qualification?.approvalStatus === "legacy_unknown" && (
            <p className="text-sm">
              The historical approval status is unknown and cannot be inferred.
            </p>
          )}
          {history.items.length > 0 && (
            <ol aria-label="Reward decision history" className="grid gap-3">
              {history.items.map((item) => (
                <li key={item.id} className="rounded-lg border border-border p-3 text-sm">
                  <p>
                    {adminLabel(item.stage)}: {adminLabel(item.outcome)}
                  </p>
                  <p>
                    Administrator: {item.actorId} ·{" "}
                    <time dateTime={item.decidedAt}>{item.decidedAt}</time>
                  </p>
                  <p>Rationale: {item.rationale}</p>
                </li>
              ))}
            </ol>
          )}
          {history.registrationConfirmed && stage && (
            <form onSubmit={submit} className="grid gap-3">
              <label className="grid gap-2 text-sm font-semibold">
                Decision
                <select
                  value={outcome}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (
                      value === "qualified" ||
                      value === "ineligible" ||
                      value === "approved" ||
                      value === "rejected" ||
                      value === ""
                    )
                      setOutcome(value);
                  }}
                  required
                  className="rounded-lg border border-input bg-white p-3"
                >
                  <option value="">Select a decision</option>
                  {stage === "eligibility" ? (
                    <>
                      <option value="qualified">Eligible</option>
                      <option value="ineligible">Ineligible</option>
                    </>
                  ) : (
                    <>
                      <option value="approved">Approve reward</option>
                      <option value="rejected">Reject reward</option>
                    </>
                  )}
                </select>
              </label>
              <label className="grid gap-2 text-sm font-semibold">
                Non-sensitive rationale
                <textarea
                  required
                  maxLength={1000}
                  value={rationale}
                  onChange={(event) => setRationale(event.target.value)}
                  className="min-h-24 rounded-lg border border-input bg-white p-3"
                />
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  required
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                I confirm this decision will be permanently recorded.
              </label>
              <button type="submit" disabled={saving} className="btn btn-primary w-fit">
                {saving ? "Recording…" : "Record decision"}
              </button>
            </form>
          )}
          {history.registrationConfirmed &&
            qualification?.decision === "qualified" &&
            qualification.approvalStatus === "approved" &&
            !qualification.paid && (
              <form
                onSubmit={submitPayment}
                className="grid gap-3 rounded-lg border border-border p-4 bg-slate-50"
                aria-label="Record offline payment"
              >
                <h5 className="font-semibold text-navy">Record completed offline payment</h5>
                <p className="text-sm text-slate-600">
                  Record an offline bank or cash transfer that has already taken place. The amount (
                  {qualification.amount} {qualification.currency}) is snapshotted from the approved
                  reward.
                </p>
                <label className="grid gap-2 text-sm font-semibold">
                  Payment date
                  <input
                    type="date"
                    required
                    max={new Date().toISOString().slice(0, 10)}
                    value={paidAt}
                    onChange={(event) => setPaidAt(event.target.value)}
                    className="rounded-lg border border-input bg-white p-3"
                  />
                </label>
                <label className="grid gap-2 text-sm font-semibold">
                  Internal reference (optional)
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="e.g. Bank transfer ref / receipt #"
                    value={internalReference}
                    onChange={(event) => setInternalReference(event.target.value)}
                    className="rounded-lg border border-input bg-white p-3"
                  />
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    required
                    checked={paymentConfirmed}
                    onChange={(event) => setPaymentConfirmed(event.target.checked)}
                  />
                  I confirm an offline payment of {qualification.amount} {qualification.currency}{" "}
                  has already occurred and is ready to be permanently recorded.
                </label>
                <button type="submit" disabled={savingPayment} className="btn btn-primary w-fit">
                  {savingPayment ? "Recording payment…" : "Record offline payment"}
                </button>
              </form>
            )}
        </>
      )}
    </section>
  );
}
