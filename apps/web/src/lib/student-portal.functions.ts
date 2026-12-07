import { createServerFn } from "@tanstack/react-start";
import type { PlatformLocale } from "./platform-account.server";
import type {
  PlatformOtherSessionsRevokeResult,
  PlatformProfileUpdateInput,
  PlatformProfileUpdateResult,
  PlatformSessionRevokeResult,
  PlatformSessionsListState,
  StudentPortalShellState,
} from "./student-portal.server";

const allowedLocales = new Set(["en", "tr", "fr", "sw"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const getStudentPortalShellData = createServerFn({ method: "GET" }).handler(
  async (): Promise<StudentPortalShellState> => {
    try {
      const { loadStudentPortalShellData } = await import("./student-portal.server");
      return await loadStudentPortalShellData();
    } catch {
      return { status: "unavailable" };
    }
  },
);

export const updateMyPlatformProfile = createServerFn({ method: "POST" })
  .validator((raw: unknown): PlatformProfileUpdateInput => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new Error("Invalid profile payload.");
    }
    const r = raw as Record<string, unknown>;
    const optStr = (k: string, min: number, max: number) => {
      const v = r[k];
      if (v === undefined || v === null || v === "") return null;
      if (typeof v !== "string") throw new Error(`Invalid ${k}`);
      const t = v.trim();
      if (t.length === 0) return null;
      if (t.length < min || t.length > max) throw new Error(`Invalid ${k}`);
      return t;
    };
    const locale = typeof r["preferredLocale"] === "string" ? r["preferredLocale"].trim() : "en";
    if (!allowedLocales.has(locale)) throw new Error("Invalid preferredLocale");

    return {
      fullName: optStr("fullName", 1, 200),
      phone: optStr("phone", 3, 40),
      nationality: optStr("nationality", 2, 120),
      preferredLocale: locale as PlatformLocale,
    };
  })
  .handler(async ({ data }): Promise<PlatformProfileUpdateResult> => {
    try {
      const { saveMyPlatformProfile } = await import("./student-portal.server");
      return await saveMyPlatformProfile(data);
    } catch {
      return { status: "unavailable" };
    }
  });

export const getMyPlatformSessions = createServerFn({ method: "GET" }).handler(
  async (): Promise<PlatformSessionsListState> => {
    try {
      const { loadMyPlatformSessions } = await import("./student-portal.server");
      return await loadMyPlatformSessions();
    } catch {
      return { status: "unavailable" };
    }
  },
);

export const revokeMyPlatformSession = createServerFn({ method: "POST" })
  .validator((raw: unknown): string => {
    if (typeof raw !== "string" || !uuidPattern.test(raw.trim())) {
      throw new Error("Invalid session identifier.");
    }
    return raw.trim().toLowerCase();
  })
  .handler(async ({ data }): Promise<PlatformSessionRevokeResult> => {
    try {
      const { revokePlatformSessionById } = await import("./student-portal.server");
      return await revokePlatformSessionById(data);
    } catch {
      return { status: "unavailable" };
    }
  });

export const revokeMyOtherPlatformSessions = createServerFn({ method: "POST" }).handler(
  async (): Promise<PlatformOtherSessionsRevokeResult> => {
    try {
      const { revokeOtherPlatformSessions } = await import("./student-portal.server");
      return await revokeOtherPlatformSessions();
    } catch {
      return { status: "unavailable" };
    }
  },
);
