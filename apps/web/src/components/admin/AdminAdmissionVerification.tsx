import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getAdmissionVerificationHistory,
  recordAdmissionVerificationConfirmation,
} from "@/lib/admin-admission-verification.functions";
import type {
  ManualVerificationHistory,
  ManualVerificationType,
} from "../../../../api/src/admin-admissions-verification";

type Result = Awaited<ReturnType<typeof getAdmissionVerificationHistory>>;

const verificationLabels: Record<ManualVerificationType, string> = {
  admission: "University admission",
  successful_registration: "Successful registration",
};

function stateForType(history: ManualVerificationHistory, type: ManualVerificationType) {
  return type === "admission" ? history.admission : history.successfulRegistration;
}

export function AdminAdmissionVerification({ id }: { id: string }) {
  const load = useServerFn(getAdmissionVerificationHistory);
  const save = useServerFn(recordAdmissionVerificationConfirmation);
  const [history, setHistory] = useState<Extract<Result, { status: "ready" }>["history"] | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<ManualVerificationType | null>(null);
  const [confirming, setConfirming] = useState<ManualVerificationType | null>(null);
  const [checked, setChecked] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const result = await load({ data: { id } });
      if (result.status === "ready") {
        setHistory(result.history);
        return true;
      }
      setHistory(null);
      setMessage(
        result.status === "denied"
          ? "Admission verification access is unavailable."
          : "Could not load admission verification history.",
      );
      return false;
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_admission_verification_ui_load_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setHistory(null);
      setMessage("Could not load admission verification history.");
      return false;
    } finally {
      setLoading(false);
    }
  }, [id, load]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function confirm(type: ManualVerificationType) {
    if (!checked) {
      setMessage("Confirm that the university outcome has been verified.");
      return;
    }
    setSaving(type);
    setMessage("");
    let recorded = false;
    try {
      const result = await save({ data: { id, input: { type } } });
      if (result === "saved") {
        recorded = true;
        setConfirming(null);
        setChecked(false);
        const refreshed = await refresh();
        setMessage(
          refreshed
            ? `${verificationLabels[type]} confirmation recorded in the audit history.`
            : "Confirmation recorded, but history could not be refreshed.",
        );
      } else if (result === "conflict") {
        setHistory(null);
        setMessage("This confirmation was already recorded. Reload the history.");
      } else if (result === "denied") {
        setHistory(null);
        setMessage("Admission verification access is unavailable.");
      } else if (result === "invalid") {
        setMessage("The confirmation request is invalid.");
      } else {
        setMessage("Admission verification is unavailable. Reload before retrying.");
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_admission_verification_ui_save_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setHistory(null);
      setMessage(
        recorded
          ? "Confirmation recorded, but history could not be refreshed."
          : "Admission verification is unavailable. Reload before retrying.",
      );
    } finally {
      setSaving(null);
    }
  }

  return (
    <section
      className="mt-5 grid gap-4 border-t border-border pt-5"
      aria-label="Manual admission and successful-registration confirmation"
    >
      <div>
        <h4 className="font-semibold text-navy">Manual university confirmation</h4>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Record only an outcome Abraham or Frank has confirmed directly with the university.
          Admission, successful registration, referral review, and reward eligibility remain
          separate. This does not approve or qualify a reward.
        </p>
      </div>
      {loading && <p role="status">Loading confirmation history…</p>}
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
          Reload verification history
        </button>
      )}
      {history && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["admission", "successful_registration"] as const).map((type) => {
              const state = stateForType(history, type);
              return (
                <article key={type} className="rounded-lg border border-border bg-white p-3">
                  <h5 className="text-sm font-semibold text-navy">{verificationLabels[type]}</h5>
                  <p className="mt-2 text-sm">
                    Status:{" "}
                    <strong>{state.status === "confirmed" ? "Confirmed" : "Not confirmed"}</strong>
                  </p>
                  {state.status === "confirmed" && state.confirmedBy && state.confirmedAt && (
                    <p className="mt-1 break-all text-xs text-muted-foreground">
                      Administrator {state.confirmedBy} ·{" "}
                      <time dateTime={state.confirmedAt}>{state.confirmedAt}</time>
                    </p>
                  )}
                  {state.status === "unconfirmed" && (
                    <div className="mt-3 grid gap-3">
                      {confirming === type ? (
                        <>
                          <label className="flex items-start gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => setChecked(event.target.checked)}
                              disabled={saving !== null}
                            />
                            I confirmed this outcome directly with the university and am recording
                            it accurately.
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={saving !== null || !checked}
                              onClick={() => void confirm(type)}
                              className="btn btn-primary"
                            >
                              {saving === type ? "Recording…" : "Record confirmation"}
                            </button>
                            <button
                              type="button"
                              disabled={saving !== null}
                              onClick={() => {
                                setConfirming(null);
                                setChecked(false);
                                setMessage("");
                              }}
                              className="btn border border-border text-navy"
                            >
                              Cancel
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={saving !== null}
                          onClick={() => {
                            setConfirming(type);
                            setChecked(false);
                            setMessage("");
                          }}
                          className="btn w-fit border border-border text-navy"
                        >
                          Confirm {verificationLabels[type].toLowerCase()}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          {history.items.length > 0 && (
            <ol aria-label="Admission and registration confirmation history" className="grid gap-2">
              {history.items.map((item) => (
                <li key={item.id} className="rounded-lg border border-border bg-white p-3 text-sm">
                  <p>
                    {verificationLabels[item.type]} confirmed by administrator{" "}
                    <span className="break-all font-mono">{item.actorId}</span>
                  </p>
                  <time className="text-xs text-muted-foreground" dateTime={item.confirmedAt}>
                    {item.confirmedAt}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
