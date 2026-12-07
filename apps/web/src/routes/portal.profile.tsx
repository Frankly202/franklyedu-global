import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Save } from "lucide-react";
import type { PlatformLocale } from "@/lib/platform-account.server";
import { getStudentPortalShellData, updateMyPlatformProfile } from "@/lib/student-portal.functions";

export const Route = createFileRoute("/portal/profile")({
  loader: () => getStudentPortalShellData(),
  staleTime: 0,
  gcTime: 0,
  preload: false,
  component: PortalProfilePage,
});

function PortalProfilePage() {
  const data = Route.useLoaderData();
  const initialProfile = data.status === "ready" ? data.profile : null;
  const email = data.status === "ready" ? data.email : "";

  const [fullName, setFullName] = useState(initialProfile?.fullName ?? "");
  const [phone, setPhone] = useState(initialProfile?.phone ?? "");
  const [nationality, setNationality] = useState(initialProfile?.nationality ?? "");
  const [preferredLocale, setPreferredLocale] = useState<PlatformLocale>(
    initialProfile?.preferredLocale ?? "en",
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (data.status !== "ready") return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const result = await updateMyPlatformProfile({
        data: {
          fullName: fullName.trim() || null,
          phone: phone.trim() || null,
          nationality: nationality.trim() || null,
          preferredLocale,
        },
      });
      if (result.status === "saved") {
        setFullName(result.profile.fullName ?? "");
        setPhone(result.profile.phone ?? "");
        setNationality(result.profile.nationality ?? "");
        setPreferredLocale(result.profile.preferredLocale);
        setSaved(true);
      } else if (result.status === "suspended") {
        setError("This account is currently unable to update profile details.");
      } else if (result.status === "invalid") {
        setError("Please check your profile fields and try again.");
      } else {
        setError("We could not save your profile right now. Please try again.");
      }
    } catch {
      setError("We could not save your profile right now. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-portal-profile className="grid max-w-2xl gap-6">
      <div>
        <p className="text-xs font-semibold tracking-wider text-sky uppercase">Student Portal</p>
        <h1 className="mt-1 text-2xl font-bold text-navy">Profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your profile details prefill university application requests automatically.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="grid gap-4 rounded-2xl border border-border bg-white p-6"
      >
        <label className="grid gap-1 text-sm font-medium text-navy">
          Email address
          <input
            type="email"
            value={email}
            readOnly
            className="field bg-muted/60 text-muted-foreground"
          />
        </label>

        <label className="grid gap-1 text-sm font-medium text-navy">
          Full name
          <input
            type="text"
            name="fullName"
            autoComplete="name"
            maxLength={200}
            placeholder="Your full name"
            value={fullName}
            onChange={(e) => {
              setSaved(false);
              setFullName(e.target.value);
            }}
            className="field"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium text-navy">
            Phone / WhatsApp number
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              maxLength={40}
              placeholder="+90 555 123 4567"
              value={phone}
              onChange={(e) => {
                setSaved(false);
                setPhone(e.target.value);
              }}
              className="field"
            />
          </label>

          <label className="grid gap-1 text-sm font-medium text-navy">
            Nationality
            <input
              type="text"
              name="nationality"
              maxLength={120}
              placeholder="Country of citizenship"
              value={nationality}
              onChange={(e) => {
                setSaved(false);
                setNationality(e.target.value);
              }}
              className="field"
            />
          </label>
        </div>

        <label className="grid gap-1 text-sm font-medium text-navy">
          Preferred language
          <select
            name="preferredLocale"
            value={preferredLocale}
            onChange={(e) => {
              setSaved(false);
              setPreferredLocale(e.target.value as PlatformLocale);
            }}
            className="field"
          >
            <option value="en">English</option>
            <option value="tr">Türkçe</option>
            <option value="fr">Français</option>
            <option value="sw">Kiswahili</option>
          </select>
        </label>

        {saved && (
          <div
            role="status"
            data-profile-saved
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
          >
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>Profile saved.</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900"
          >
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            data-profile-save-btn
            className="btn btn-primary min-h-11 gap-2 px-5 text-sm font-semibold"
          >
            <Save aria-hidden="true" className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Save profile"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
