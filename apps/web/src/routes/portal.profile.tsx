import { createFileRoute, useLoaderData, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Lock, Save } from "lucide-react";
import { PortalFormSkeleton } from "@/components/portal/PortalSkeletons";
import { SearchableSelect } from "@/components/site/SearchableSelect";
import { countries } from "@/data/countries";
import type { PlatformLocale } from "@/lib/platform-account.server";
import { updateMyPlatformProfile } from "@/lib/student-portal.functions";

export const Route = createFileRoute("/portal/profile")({
  pendingMs: 120,
  pendingMinMs: 250,
  pendingComponent: PortalFormSkeleton,
  component: PortalProfilePage,
});

function PortalProfilePage() {
  const data = useLoaderData({ from: "/portal" });
  const router = useRouter();
  const initialProfile = data.status === "ready" ? data.profile : null;
  const email = data.status === "ready" ? data.email : "";

  const initialFullName = initialProfile?.fullName ?? "";
  const initialPhone = initialProfile?.phone ?? "";
  const initialNationality = initialProfile?.nationality ?? "";
  const initialLocale: PlatformLocale = initialProfile?.preferredLocale ?? "en";

  const [fullName, setFullName] = useState(initialFullName);
  const [phone, setPhone] = useState(initialPhone);
  const [nationality, setNationality] = useState(initialNationality);
  const [preferredLocale, setPreferredLocale] = useState<PlatformLocale>(initialLocale);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (data.status !== "ready") return;
    setFullName(initialFullName);
    setPhone(initialPhone);
    setNationality(initialNationality);
    setPreferredLocale(initialLocale);
  }, [data.status, initialFullName, initialPhone, initialNationality, initialLocale]);

  const nationalityOptions = useMemo(() => {
    const base = countries.map((country) => ({ value: country, label: country }));
    if (nationality && !countries.includes(nationality)) {
      return [{ value: nationality, label: nationality }, ...base];
    }
    return base;
  }, [nationality]);

  if (data.status !== "ready") return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (savingRef.current || saving) return;
    savingRef.current = true;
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
        void router.invalidate();
      } else if (result.status === "suspended") {
        setError("This account is currently unable to update profile details.");
      } else if (result.status === "unauthorized") {
        setError("Your session has expired. Please sign in again to save your profile.");
      } else if (result.status === "invalid") {
        setError("Please check your profile fields and try again.");
      } else {
        setError("We could not save your profile right now. Please try again.");
      }
    } catch {
      setError("We could not save your profile right now. Please try again.");
    } finally {
      savingRef.current = false;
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

      {data.profileUnavailable && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            We could not load your saved profile details right now. You can refresh or save updated
            details below.
          </span>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        aria-busy={saving}
        className="grid gap-4 rounded-2xl border border-border bg-white p-6"
      >
        <div className="grid gap-1">
          <label htmlFor="portal-profile-email" className="text-sm font-medium text-navy">
            Email address
          </label>
          <div className="relative flex items-center">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground"
            />
            <input
              id="portal-profile-email"
              data-profile-email
              type="email"
              value={email}
              readOnly
              aria-readonly="true"
              aria-describedby="portal-profile-email-note"
              className="field min-h-11 w-full cursor-not-allowed bg-muted/60 pl-9 text-muted-foreground"
            />
          </div>
          <p id="portal-profile-email-note" className="text-xs text-muted-foreground">
            Your verified email is permanently linked to this account and cannot be changed.
          </p>
        </div>

        <label className="grid gap-1 text-sm font-medium text-navy">
          Full name
          <input
            type="text"
            name="fullName"
            autoComplete="name"
            maxLength={200}
            disabled={saving}
            placeholder="Your full name"
            value={fullName}
            onChange={(e) => {
              setSaved(false);
              setError(null);
              setFullName(e.target.value);
            }}
            className="field min-h-11"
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
              disabled={saving}
              placeholder="+90 555 123 4567"
              value={phone}
              onChange={(e) => {
                setSaved(false);
                setError(null);
                setPhone(e.target.value);
              }}
              className="field min-h-11"
            />
          </label>

          <SearchableSelect
            name="nationality"
            label="Nationality"
            value={nationality}
            options={nationalityOptions}
            disabled={saving}
            allowClear
            placeholder="Select country of citizenship"
            searchPlaceholder="Search countries..."
            emptyMessage="No matching country found."
            onChange={(nextValue) => {
              setSaved(false);
              setError(null);
              setNationality(nextValue);
            }}
          />
        </div>

        <label className="grid gap-1 text-sm font-medium text-navy">
          Preferred language
          <select
            name="preferredLocale"
            disabled={saving}
            value={preferredLocale}
            onChange={(e) => {
              setSaved(false);
              setError(null);
              setPreferredLocale(e.target.value as PlatformLocale);
            }}
            className="field min-h-11"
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
            data-profile-error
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
            aria-busy={saving}
            data-profile-save-btn
            className="btn btn-primary min-h-11 gap-2 px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-70"
          >
            {saving ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : (
              <Save aria-hidden="true" className="h-4 w-4" />
            )}
            <span>{saving ? "Saving..." : "Save profile"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
