import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { GraduationCap, Handshake, LockKeyhole } from "lucide-react";
import { parseSettingUpdate, type ProgrammeSetting } from "../../../../api/src/admin-settings";
import { saveAdminSetting } from "@/lib/admin-settings.functions";
import { isLiveAdminDatabase, type AdminWorkspaceData } from "@/lib/admin-reads";

function SettingEditor({ setting }: { setting: ProgrammeSetting }) {
  const [amount, setAmount] = useState(setting.amount ?? "");
  const [currency, setCurrency] = useState<"" | "EUR" | "GBP">(setting.currency ?? "");
  const [approvalReference, setApprovalReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const save = useServerFn(saveAdminSetting);
  const router = useRouter();

  useEffect(() => {
    setAmount(setting.amount ?? "");
    setCurrency(setting.currency ?? "");
    setApprovalReference("");
  }, [setting.amount, setting.currency, setting.revision]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = parseSettingUpdate(
      { amount, currency, revision: setting.revision, approvalReference },
      setting.kind,
    );
    if (!input) {
      setMessage("Enter a positive amount with two decimals and a valid approval reference.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const result = await save({ data: { kind: setting.kind, input } });
      if (result === "saved") {
        await router.invalidate();
        setMessage("Setting saved and recorded in the audit history.");
      } else if (result === "conflict") {
        setMessage("This setting changed elsewhere. Reload the page before saving.");
      } else if (result === "signed-out") {
        setMessage("Administrator access expired or was revoked. Sign in again.");
      } else if (result === "invalid") {
        setMessage("The setting was rejected. Check the amount and approval reference.");
      } else {
        setMessage("Settings are unavailable. No change was confirmed.");
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_settings_ui_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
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
        <p role="status" className="text-sm text-navy">
          {message}
        </p>
      )}
    </form>
  );
}

export function AdminSettings({ data, loading }: { data: AdminWorkspaceData; loading: boolean }) {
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

  return (
    <section
      id="settings"
      aria-labelledby="admin-settings-title"
      className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="admin-settings-title" className="font-display text-2xl font-bold text-navy">
            Reward and commission settings
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Separate settings. Changes require external management approval and are audited.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
          <LockKeyhole aria-hidden="true" className="h-4 w-4" /> Local access only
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
