import { createServerFn } from "@tanstack/react-start";
import type {
  StudentApplicationDetailState,
  StudentApplicationsListState,
  StudentApplicationSubmissionPayload,
  StudentApplicationSubmitActionResult,
} from "./student-applications";

const allowedLocales = new Set(["en", "tr", "fr", "sw"]);
const allowedLevels = new Set(["bachelors", "masters", "phd", "foundation", "diploma"]);

export const getMyStudentApplications = createServerFn({ method: "GET" }).handler(
  async (): Promise<StudentApplicationsListState> => {
    try {
      const { loadMyStudentApplications } = await import("./student-applications.server");
      return await loadMyStudentApplications();
    } catch {
      return { status: "unavailable" };
    }
  },
);

export const getMyStudentApplicationDetail = createServerFn({ method: "GET" })
  .validator((raw: unknown): string => {
    if (typeof raw !== "string" || raw.trim().length < 5 || raw.trim().length > 40) {
      throw new Error("Invalid application reference.");
    }
    return raw.trim().toUpperCase();
  })
  .handler(async ({ data }): Promise<StudentApplicationDetailState> => {
    try {
      const { loadMyStudentApplicationDetail } = await import("./student-applications.server");
      return await loadMyStudentApplicationDetail(data);
    } catch {
      return { status: "unavailable" };
    }
  });

export const submitMyStudentApplication = createServerFn({ method: "POST" })
  .validator((raw: unknown): StudentApplicationSubmissionPayload => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new Error("Invalid application payload.");
    }
    const r = raw as Record<string, unknown>;
    const reqStr = (k: string, min: number, max: number) => {
      const v = r[k];
      if (typeof v !== "string") throw new Error(`Invalid ${k}`);
      const t = v.trim();
      if (t.length < min || t.length > max) throw new Error(`Invalid ${k}`);
      return t;
    };
    const optStr = (k: string, max: number) => {
      const v = r[k];
      if (v === undefined || v === null || v === "") return null;
      if (typeof v !== "string") throw new Error(`Invalid ${k}`);
      const t = v.trim();
      if (t.length === 0) return null;
      if (t.length > max) throw new Error(`Invalid ${k}`);
      return t;
    };

    const studyLevel = reqStr("studyLevel", 3, 20).toLowerCase();
    if (!allowedLevels.has(studyLevel)) throw new Error("Invalid studyLevel");

    const locale = reqStr("locale", 2, 5).toLowerCase();
    if (!allowedLocales.has(locale)) throw new Error("Invalid locale");

    const checklistRaw = r["documentChecklist"];
    const documentChecklist: Record<string, boolean> = {};
    if (checklistRaw && typeof checklistRaw === "object" && !Array.isArray(checklistRaw)) {
      for (const [k, v] of Object.entries(checklistRaw as Record<string, unknown>)) {
        if (k.trim().length > 0 && k.trim().length <= 64 && typeof v === "boolean") {
          documentChecklist[k.trim()] = v;
        }
      }
    }

    return {
      idempotencyKey: reqStr("idempotencyKey", 8, 128),
      destinationSlug: reqStr("destinationSlug", 2, 80).toLowerCase(),
      universitySlug: optStr("universitySlug", 120),
      courseSlug: optStr("courseSlug", 160),
      universityName: optStr("universityName", 200),
      courseTitle: optStr("courseTitle", 240),
      studyLevel: studyLevel as StudentApplicationSubmissionPayload["studyLevel"],
      intake: reqStr("intake", 2, 80),
      applicantName: reqStr("applicantName", 2, 200),
      applicantPhone: reqStr("applicantPhone", 3, 40),
      applicantNationality: reqStr("applicantNationality", 2, 120),
      documentChecklist,
      applicantNotes: optStr("applicantNotes", 2000),
      locale: locale as StudentApplicationSubmissionPayload["locale"],
    };
  })
  .handler(async ({ data }): Promise<StudentApplicationSubmitActionResult> => {
    try {
      const { submitStudentApplicationRequest } = await import("./student-applications.server");
      return await submitStudentApplicationRequest(data);
    } catch {
      return { status: "unavailable" };
    }
  });
