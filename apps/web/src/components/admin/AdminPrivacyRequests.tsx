import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  validatePrivacyRequestHistory,
  validatePrivacyRequestPage,
  validatePrivacyRequestCreateResult,
  type PrivacyRequestType,
} from "../../../../api/src/admin-privacy-requests";
import { isLiveAdminDatabase, type AdminWorkspaceData } from "@/lib/admin-reads";
import { runPrivacyRequestOperation } from "@/lib/admin-privacy-requests.functions";
import type { PrivacyOperation } from "@/lib/admin-privacy-requests.functions";
import { AdminConfirmDialog } from "./AdminConfirmDialog";

const requestTypes: { value: PrivacyRequestType; label: string }[] = [
  { value: "access", label: "Access" },
  { value: "correction", label: "Correction" },
  { value: "withdrawal", label: "Withdrawal" },
  { value: "account_closure", label: "Account closure" },
  { value: "erasure", label: "Erasure" },
];

const resolutionCodes = [
  ["fulfilled", "Fulfilled"],
  ["partially_fulfilled", "Partially fulfilled"],
  ["withdrawn_by_requester", "Withdrawn by requester"],
  ["unable_to_complete", "Unable to complete"],
] as const;

function messageFor(status: string) {
  if (status === "closure-unavailable")
    return "Account closure cannot be fulfilled until access deactivation is implemented.";
  if (status === "forbidden") return "Your privacy-request permissions are unavailable.";
  if (status === "conflict") return "This request changed elsewhere. Reload it before continuing.";
  if (status === "invalid") return "The request was rejected. Check the entered information.";
  return "The privacy-request service is unavailable. No action was confirmed.";
}

function readable(value: string) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function AdminPrivacyRequests({
  data,
  loading,
}: {
  data: AdminWorkspaceData;
  loading: boolean;
}) {
  const canRead = data.capabilities.includes("privacy.requests.read");
  if (!isLiveAdminDatabase(data.source) || !canRead) return null;
  return <PrivacyRegister data={data} loading={loading} />;
}

function PrivacyRegister({ data, loading }: { data: AdminWorkspaceData; loading: boolean }) {
  const run = useServerFn(runPrivacyRequestOperation);
  const router = useRouter();
  const canManage = data.capabilities.includes("privacy.requests.manage");
  const canErase = data.capabilities.includes("privacy.data.erase");
  const [items, setItems] = useState<ReturnType<typeof validatePrivacyRequestPage>["items"]>([]);
  const [selectedCase, setSelectedCase] = useState<string | null>(null);
  const [history, setHistory] = useState<ReturnType<typeof validatePrivacyRequestHistory> | null>(
    null,
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const [requestType, setRequestType] = useState<PrivacyRequestType>("access");
  const [subjectType, setSubjectType] = useState<"participant" | "referral">("participant");
  const [subjectId, setSubjectId] = useState("");
  const [assignee, setAssignee] = useState("");
  const [resolutionCode, setResolutionCode] = useState<
    "fulfilled" | "partially_fulfilled" | "withdrawn_by_requester" | "unable_to_complete"
  >("fulfilled");
  const [busy, setBusy] = useState(false);
  const [confirmEraseOpen, setConfirmEraseOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [listUnavailable, setListUnavailable] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);

  const loadList = useCallback(
    async (before: string | null = null) => {
      setLoadingList(true);
      try {
        const result = await run({ data: { kind: "list", before } });
        if (result.status !== "success") {
          setListUnavailable(true);
          setMessage(messageFor(result.status));
          return;
        }
        if (!result.data || !("nextBefore" in result.data))
          throw new Error("Invalid privacy request page.");
        const page = result.data;
        setItems((current) =>
          before
            ? [
                ...current,
                ...page.items.filter(
                  (item) => !current.some((existing) => existing.caseNumber === item.caseNumber),
                ),
              ]
            : page.items,
        );
        setNextBefore(page.nextBefore);
        setListUnavailable(false);
        setMessage("");
      } catch (error) {
        console.error(
          JSON.stringify({
            event: "admin_privacy_request_list_ui_failure",
            errorType: error instanceof Error ? error.name : "UnknownError",
          }),
        );
        setListUnavailable(true);
        setMessage("The privacy-request register is unavailable.");
      } finally {
        setLoadingList(false);
      }
    },
    [run],
  );

  const loadHistory = useCallback(
    async (caseNumber: string) => {
      setHistoryLoading(true);
      setHistoryUnavailable(false);
      try {
        const result = await run({ data: { kind: "history", caseNumber } });
        if (result.status !== "success") {
          setHistoryUnavailable(true);
          setMessage(messageFor(result.status));
          setHistory(null);
          return;
        }
        const currentHistory = validatePrivacyRequestHistory(result.data);
        setHistory(currentHistory);
        const current = currentHistory.request;
        setAssignee(current.assignedAdminId ?? "");
        setResolutionCode(current.resolutionCode ?? "fulfilled");
      } catch (error) {
        console.error(
          JSON.stringify({
            event: "admin_privacy_request_history_ui_failure",
            errorType: error instanceof Error ? error.name : "UnknownError",
          }),
        );
        setHistoryUnavailable(true);
        setHistory(null);
        setMessage("The request history is unavailable.");
      } finally {
        setHistoryLoading(false);
      }
    },
    [run],
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedCase) void loadHistory(selectedCase);
  }, [loadHistory, selectedCase]);

  async function submit(event: FormEvent<HTMLFormElement>, operation: PrivacyOperation) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await run({ data: operation });
      if (result.status !== "success") {
        setMessage(messageFor(result.status));
        return;
      }
      if (operation.kind === "create" && result.data) {
        const created = validatePrivacyRequestCreateResult(result.data);
        setSelectedCase(created.caseNumber);
        setMessage(`Created ${created.reference}.`);
      } else if (operation.kind === "verify") {
        setSubjectId("");
        setMessage("Identity and record binding were recorded.");
      } else if (operation.kind === "erase") {
        setMessage("Anonymization completed and recorded in the audit history.");
      } else {
        setMessage("The request was updated and recorded in its history.");
      }
      await loadList();
      await router.invalidate();
      if (selectedCase) await loadHistory(selectedCase);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_privacy_request_action_ui_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setMessage("The request could not be updated. No success was confirmed.");
    } finally {
      setBusy(false);
    }
  }

  const selected = history?.request;
  const targetStatus =
    selected?.status === "received"
      ? "in_progress"
      : selected?.status === "in_progress"
        ? "resolved"
        : selected?.status === "resolved"
          ? "archived"
          : null;

  return (
    <section
      id="privacy-requests"
      aria-labelledby="admin-privacy-title"
      className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="admin-privacy-title" className="font-display text-2xl font-bold text-navy">
            Restricted privacy-request register
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">
            Minimal case metadata only. Verify identity before processing; the case target is held
            only until archive. Financial, consent and audit history are retained.
          </p>
          <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-600">
            Access, correction, withdrawal and account-closure responses remain manual. This
            register does not search by name or email, send disclosures, or automate those requests.
          </p>
          <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-600">
            Account-closure requests cannot be marked fulfilled until access deactivation is
            implemented. Erasure and case closure do not establish account deactivation.
          </p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
          Dedicated privacy access
        </span>
      </div>

      {canManage && (
        <form
          onSubmit={(event) => void submit(event, { kind: "create", requestType })}
          className="mt-5 flex flex-col gap-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4 sm:flex-row sm:items-end"
        >
          <label className="grid flex-1 gap-1 text-sm font-semibold text-navy">
            Request type
            <select
              value={requestType}
              onChange={(event) => setRequestType(event.target.value as PrivacyRequestType)}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
            >
              {requestTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={busy || loading}
            className="min-h-11 rounded-lg bg-blue-800 px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            Create minimal case
          </button>
        </form>
      )}

      <div className="mt-5 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="min-w-0">
          <h3 className="font-semibold text-navy">Cases</h3>
          {loadingList ? (
            <p className="mt-3 text-sm text-slate-600">Loading privacy requests…</p>
          ) : listUnavailable && items.length === 0 ? (
            <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm">
              The privacy-request register is unavailable.
            </p>
          ) : items.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
              No privacy requests are recorded.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {items.map((item) => (
                <li key={item.caseNumber}>
                  <button
                    type="button"
                    aria-current={selectedCase === item.caseNumber ? "true" : undefined}
                    onClick={() => {
                      setSelectedCase(item.caseNumber);
                      setHistory(null);
                      setSubjectId("");
                    }}
                    className={`grid min-h-16 w-full grid-cols-[1fr_auto] items-center gap-2 rounded-xl border p-3 text-left ${
                      selectedCase === item.caseNumber
                        ? "border-blue-700 bg-blue-50"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span>
                      <span className="block font-semibold text-navy">{item.reference}</span>
                      <span className="block text-xs text-slate-600">
                        {readable(item.requestType)} ·{" "}
                        {new Date(item.receivedAt).toLocaleDateString()}
                      </span>
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      {readable(item.status)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {nextBefore && !listUnavailable && (
            <button
              type="button"
              onClick={() => void loadList(nextBefore)}
              disabled={loadingList}
              className="mt-3 min-h-11 rounded-lg border border-blue-800 px-4 text-sm font-semibold text-blue-900 disabled:opacity-60"
            >
              {loadingList ? "Loading…" : "Load older cases"}
            </button>
          )}
          {listUnavailable && (
            <button
              type="button"
              onClick={() => void loadList()}
              disabled={loadingList}
              className="mt-3 min-h-11 rounded-lg border border-slate-400 px-4 text-sm font-semibold text-slate-800 disabled:opacity-60"
            >
              Retry loading cases
            </button>
          )}
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 p-4 sm:p-5">
          {!selected ? (
            <p className="text-sm text-slate-600">
              {historyLoading
                ? "Loading request history…"
                : historyUnavailable
                  ? "Request history is unavailable."
                  : selectedCase
                    ? "Select the case again to retry its history."
                    : "Select a case to review its status and audit history."}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-xl font-bold text-navy">
                    {history?.request.reference ?? "Loading case…"}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {readable(selected.requestType)} · {readable(selected.status)}
                  </p>
                </div>
                <span className="text-xs text-slate-600">
                  {selected.identityVerified ? "Identity verified" : "Identity not verified"}
                </span>
              </div>
              {selected.verifiedSubjectType && (
                <p className="mt-2 text-xs text-slate-600">
                  Bound record:{" "}
                  {selected.verifiedSubjectType === "participant"
                    ? "participant account"
                    : "referral"}
                </p>
              )}
              {history && (
                <p className="mt-1 text-xs text-slate-600">
                  Assigned: {selected.assignedAdminId ?? "Unassigned"}
                  {selected.resolutionCode
                    ? ` · Resolution: ${readable(selected.resolutionCode)}`
                    : ""}
                </p>
              )}

              {history && (
                <ol aria-label="Privacy request audit history" className="mt-4 grid gap-2">
                  {history.items.map((event) => (
                    <li
                      key={event.id}
                      className="grid min-w-0 gap-1 border-l-2 border-blue-200 pl-3 text-xs text-slate-600 sm:grid-cols-[minmax(0,1fr)_auto]"
                    >
                      <span className="break-all">
                        {readable(event.eventType)} · {readable(event.status)} · By {event.actorId}
                      </span>
                      <time dateTime={event.occurredAt}>
                        {new Date(event.occurredAt).toLocaleString()}
                      </time>
                    </li>
                  ))}
                  {history.dataActions.map((action) => (
                    <li
                      key={`action-${action.id}`}
                      className="grid min-w-0 gap-1 border-l-2 border-amber-400 pl-3 text-xs text-slate-600 sm:grid-cols-[minmax(0,1fr)_auto]"
                    >
                      <span className="break-all">
                        {" "}
                        Data anonymized · {action.changedFields.map(readable).join(", ")} · By{" "}
                        {action.actorId}
                      </span>
                      <time dateTime={action.occurredAt}>
                        {new Date(action.occurredAt).toLocaleString()}
                      </time>
                    </li>
                  ))}
                </ol>
              )}

              {canManage && selected.status === "received" && !selected.identityVerified && (
                <form
                  onSubmit={(event) => {
                    if (!selectedCase) return;
                    void submit(event, {
                      kind: "verify",
                      caseNumber: selectedCase,
                      subjectType,
                      subjectId,
                    });
                  }}
                  className="mt-5 grid gap-3 border-t border-slate-200 pt-4"
                >
                  <h4 className="font-semibold text-navy">Verify identity and bind the case</h4>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Abraham or Frank must confirm the requester and record's identity independently.
                    Enter only the existing participant or referral record UUID obtained through an
                    independently authorized process. Do not enter names, emails, evidence notes or
                    other personal data; the register does not search by name or email.
                  </p>
                  <label className="grid gap-1 text-sm font-semibold text-navy">
                    Record type
                    <select
                      value={subjectType}
                      onChange={(event) =>
                        setSubjectType(
                          event.target.value === "referral" ? "referral" : "participant",
                        )
                      }
                      className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
                    >
                      <option value="participant">Participant account</option>
                      <option value="referral">Referral record</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-semibold text-navy">
                    Verified record UUID
                    <input
                      value={subjectId}
                      onChange={(event) => setSubjectId(event.target.value.trim())}
                      autoComplete="off"
                      spellCheck={false}
                      required
                      className="min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || !subjectId}
                    className="min-h-11 rounded-lg bg-blue-800 px-4 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    Record identity verification
                  </button>
                </form>
              )}

              {canManage && targetStatus && history && (
                <form
                  onSubmit={(event) => {
                    if (!selectedCase) return;
                    void submit(event, {
                      kind: "update",
                      caseNumber: selectedCase,
                      expectedRevision: selected.revision,
                      nextStatus: targetStatus,
                      assignedAdminId: assignee || null,
                      resolutionCode:
                        targetStatus === "resolved" || targetStatus === "archived"
                          ? resolutionCode
                          : null,
                    });
                  }}
                  className="mt-5 grid gap-3 border-t border-slate-200 pt-4"
                >
                  <h4 className="font-semibold text-navy">Assignment and request status</h4>
                  {selected.status === "received" && (
                    <p className="text-xs text-slate-600">
                      Verify identity before moving a request into progress.
                    </p>
                  )}
                  <label className="grid gap-1 text-sm font-semibold text-navy">
                    Assigned privacy administrator UUID
                    <input
                      value={assignee}
                      onChange={(event) => setAssignee(event.target.value.trim())}
                      autoComplete="off"
                      spellCheck={false}
                      required={selected.status === "received"}
                      className="min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm"
                    />
                  </label>
                  {(targetStatus === "resolved" || targetStatus === "archived") && (
                    <label className="grid gap-1 text-sm font-semibold text-navy">
                      Resolution
                      <select
                        value={resolutionCode}
                        onChange={(event) =>
                          setResolutionCode(event.target.value as typeof resolutionCode)
                        }
                        className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
                      >
                        {resolutionCodes.map(([value, label]) => (
                          <option
                            key={value}
                            value={value}
                            disabled={
                              selected.requestType === "account_closure" &&
                              selected.status === "in_progress" &&
                              value === "fulfilled"
                            }
                          >
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      (selected.status === "received" && !selected.identityVerified) ||
                      (selected.requestType === "account_closure" &&
                        selected.status === "in_progress" &&
                        resolutionCode === "fulfilled")
                    }
                    className="min-h-11 rounded-lg border border-blue-800 px-4 text-sm font-semibold text-blue-900 disabled:opacity-50"
                  >
                    {selected.status === "received"
                      ? "Assign and begin processing"
                      : selected.status === "in_progress"
                        ? "Resolve request"
                        : "Archive request"}
                  </button>
                </form>
              )}

              {canErase &&
                selected.requestType === "erasure" &&
                selected.status === "in_progress" &&
                selected.identityVerified && (
                  <div className="mt-5 border-t border-slate-200 pt-4">
                    <p className="mb-3 text-xs leading-relaxed text-slate-600">
                      The database uses the target bound during identity verification. It will not
                      accept a different target at erasure time.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmEraseOpen(true)}
                      className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      Anonymize verified record
                    </button>
                    <AdminConfirmDialog
                      open={confirmEraseOpen}
                      title="Confirm personal data anonymization"
                      description="Anonymize the verified record's direct personal data? This irreversible action cannot be undone. Financial, consent, referral-status, and audit history records will remain."
                      confirmLabel="Anonymize personal data"
                      tone="danger"
                      busy={busy}
                      onCancel={() => setConfirmEraseOpen(false)}
                      onConfirm={() => {
                        setConfirmEraseOpen(false);
                        if (!selectedCase) return;
                        void run({ data: { kind: "erase", caseNumber: selectedCase } }).then(
                          async (result) => {
                            if (result.status !== "success") {
                              setMessage(messageFor(result.status));
                              return;
                            }
                            setMessage(
                              "Anonymization completed and recorded in the audit history.",
                            );
                            await loadList();
                            await router.invalidate();
                            if (selectedCase) await loadHistory(selectedCase);
                          },
                        );
                      }}
                    />
                  </div>
                )}
            </>
          )}
        </div>
      </div>

      {message && (
        <p role="status" aria-live="polite" className="mt-4 text-sm text-navy">
          {message}
        </p>
      )}
    </section>
  );
}
