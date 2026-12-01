import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { GraduationCap, Handshake, ShieldCheck } from "lucide-react";
import { parseSettingUpdate, type ProgrammeSetting } from "../../../../api/src/admin-settings";
import { saveAdminSetting } from "@/lib/admin-settings.functions";
import { isLiveAdminDatabase, type AdminWorkspaceData } from "@/lib/admin-reads";
import { AdminConfirmDialog } from "./AdminConfirmDialog";

function SettingEditor({ setting }: { setting: ProgrammeSetting }) {
  const [amount, setAmount] = useState(setting.amount ?? "");
  const [currency, setCurrency] = useState<"" | "EUR" | "GBP">(setting.currency ?? "");
  const [approvalReference, setApprovalReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error">("success");
  const save = useServerFn(saveAdminSetting);
  const router = useRouter();

  useEffect(() => {
    setAmount(setting.amount ?? "");
    setCurrency(setting.currency ?? "");
    setApprovalReference("");
  }, [setting.amount, setting.currency, setting.revision]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = parseSettingUpdate(
      { amount, currency, revision: setting.revision, approvalReference },
      setting.kind,
    );
    if (!input) {
      setMessageTone("error");
      setMessage("Enter a positive amount with two decimals and a valid approval reference.");
      return;
    }
    setMessage("");
    setConfirmOpen(true);
  }

  async function executeSave() {
    const input = parseSettingUpdate(
      { amount, currency, revision: setting.revision, approvalReference },
      setting.kind,
    );
    if (!input) {
      setConfirmOpen(false);
      setMessageTone("error");
      setMessage("Enter a positive amount with two decimals and a valid approval reference.");
      return;
    }
    setConfirmOpen(false);
    setSaving(true);
    setMessage("");
    try {
      const result = await save({ data: { kind: setting.kind, input } });
      if (result === "saved") {
        await router.invalidate();
        setMessageTone("success");
        setMessage("Setting saved and recorded in the audit history.");
      } else if (result === "conflict") {
        setMessageTone("error");
        setMessage("This setting changed elsewhere. Reload the page before saving.");
      } else if (result === "signed-out") {
        setMessageTone("error");
        setMessage("Administrator access expired or was revoked. Sign in again.");
      } else if (result === "invalid") {
        setMessageTone("error");
        setMessage("The setting was rejected. Check the amount and approval reference.");
      } else {
        setMessageTone("error");
        setMessage("Settings are unavailable. No change was confirmed.");
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_settings_ui_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      setMessageTone("error");
      setMessage("Settings are unavailable. No change was confirmed.");
    } finally {
      setSaving(false);
    }
  }

  const id = setting.kind;
  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 border-t border-blue-100 pt-4">
      <label htmlFor={`${id}-amount`} className="text-sm font-semibold text-navy">
        Approved amount
      </label>
      <input
        id={`${id}-amount`}
        type="text"
        inputMode="decimal"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        placeholder="0.00"
        maxLength={7}
        required
        className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-navy"
        aria-describedby={`${id}-hint`}
      />
      {setting.kind === "partner_commission" && (
        <label className="grid gap-2 text-sm font-semibold text-navy">
          Currency
          <select
            value={currency}
            onChange={(event) =>
              setCurrency(
                event.target.value === "GBP" ? "GBP" : event.target.value === "EUR" ? "EUR" : "",
              )
            }
            required
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">Choose currency</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>
        </label>
      )}
      <label htmlFor={`${id}-approval`} className="text-sm font-semibold text-navy">
        Management approval reference
      </label>
      <input
        id={`${id}-approval`}
        value={approvalReference}
        onChange={(event) => setApprovalReference(event.target.value)}
        maxLength={64}
        required
        className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-navy"
      />
      <p id={`${id}-hint`} className="text-xs leading-relaxed text-slate-600">
        Use 0.01–9999.99 with two decimals. Approval must be verified outside this application;
        references use letters, numbers, periods, underscores, colons, slashes or hyphens.
      </p>
      <button
        type="submit"
        disabled={saving}
        className="min-h-11 rounded-lg bg-blue-800 px-4 text-sm font-semibold text-white disabled:opacity-60"
      >
        {saving ? "Saving…" : "Save approved setting"}
      </button>
      {message && (
        <p
          role={messageTone === "error" ? "alert" : "status"}
          className={
            messageTone === "error"
              ? "rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              : "rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          }
        >
          {message}
        </p>
      )}
      <AdminConfirmDialog
        open={confirmOpen}
        title="Confirm programme setting update"
        description={`Update ${setting.kind === "student_reward" ? "student referral reward" : "partner / agent commission"} to ${amount} ${setting.kind === "student_reward" ? "EUR" : currency} with approval reference "${approvalReference}"? Existing reward qualifications keep their snapshotted amounts.`}
        confirmLabel="Confirm & save setting"
        busy={saving}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void executeSave()}
      />
    </form>
  );
}

export function AdminSettings({
  data,
  loading,
  standaloneHeading = false,
}: {
  data: AdminWorkspaceData;
  loading: boolean;
  standaloneHeading?: boolean;
}) {
  const student = data.capabilities.includes("settings.student_reward.read");
  const partner = data.capabilities.includes("settings.partner_commission.read");
  if (!student && !partner) return null;
  const studentSetting =
    !loading && data.settings?.studentReward?.status === "ready"
      ? data.settings.studentReward.data
      : null;
  const partnerSetting =
    !loading && data.settings?.partnerCommission?.status === "ready"
      ? data.settings.partnerCommission.data
      : null;
  const canEdit = isLiveAdminDatabase(data.source);
  const HeadingTag = standaloneHeading ? "h1" : "h2";

  return (
    <section
      id="settings"
      aria-labelledby="admin-settings-title"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <HeadingTag
            id="admin-settings-title"
            className={
              standaloneHeading
                ? "font-display text-2xl font-bold text-slate-900 sm:text-3xl"
                : "font-display text-2xl font-bold text-navy"
            }
          >
            Programme Settings
          </HeadingTag>
          <p className="mt-1 text-sm text-slate-600">
            Student referral reward and partner commission rates are configured separately. All
            updates require an external management approval reference and are audited.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-navy" />
          {canEdit ? "Audited configuration" : "Read-only preview"}
        </span>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {student && (
          <article className="rounded-xl border border-blue-100 bg-blue-50/60 p-5">
            <h3 className="flex items-center gap-2 font-display text-lg font-bold text-navy">
              <GraduationCap aria-hidden="true" className="h-5 w-5 text-blue-700" />
              Student referral reward
            </h3>
            {studentSetting ? (
              <>
                <p className="mt-3 text-2xl font-bold text-navy">€{studentSetting.amount} EUR</p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  New qualifications use this amount. Existing qualifications and payments keep
                  their recorded amounts.
                </p>
                {canEdit && data.capabilities.includes("settings.student_reward.manage") && (
                  <SettingEditor setting={studentSetting} />
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-600">
                {loading ? "Loading setting…" : "Setting unavailable."}
              </p>
            )}
          </article>
        )}
        {partner && (
          <article className="rounded-xl border border-blue-100 bg-blue-50/60 p-5">
            <h3 className="flex items-center gap-2 font-display text-lg font-bold text-navy">
              <Handshake aria-hidden="true" className="h-5 w-5 text-blue-700" />
              Partner / agent commission
            </h3>
            {partnerSetting ? (
              <>
                <p className="mt-3 font-semibold text-navy">
                  {partnerSetting.amount === null
                    ? "Configuration pending"
                    : `${partnerSetting.amount} ${partnerSetting.currency}`}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  The approximate €300–€400 or agreed GBP equivalent is guidance, not a default or
                  entitlement.
                </p>
                {canEdit && data.capabilities.includes("settings.partner_commission.manage") && (
                  <SettingEditor setting={partnerSetting} />
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-600">
                {loading ? "Loading setting…" : "Setting unavailable."}
              </p>
            )}
          </article>
        )}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-slate-600">
        Student rewards and partner commissions are separate. A reference records approval but does
        not verify it.
      </p>
    </section>
  );
}
