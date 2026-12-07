import { createHash } from "node:crypto";
import { createUserScopedClient } from "./supabase-user-client.js";
import type { PlatformAccountLocale } from "./account.js";

export type StudentApplicationStatus =
  | "submitted"
  | "under_review"
  | "documents_requested"
  | "submitted_to_university"
  | "offer_received"
  | "enrolled"
  | "not_eligible"
  | "withdrawn";

export type StudentApplicationStudyLevel =
  | "bachelors"
  | "masters"
  | "phd"
  | "foundation"
  | "diploma";

export interface StudentApplicationSubmissionInput {
  destinationSlug: string;
  universitySlug: string | null;
  courseSlug: string | null;
  universityName: string | null;
  courseTitle: string | null;
  studyLevel: StudentApplicationStudyLevel;
  intake: string;
  applicantName: string;
  applicantPhone: string;
  applicantNationality: string;
  documentChecklist: Record<string, boolean>;
  applicantNotes: string | null;
  locale: PlatformAccountLocale;
}

export interface StudentApplicationSubmissionResult {
  id: string;
  reference: string;
  status: StudentApplicationStatus;
  createdAt: string;
  idempotentReplay: boolean;
}

export interface StudentApplicationSummary {
  id: string;
  reference: string;
  destinationSlug: string;
  universitySlug: string | null;
  courseSlug: string | null;
  universityName: string | null;
  courseTitle: string | null;
  studyLevel: StudentApplicationStudyLevel;
  intake: string;
  status: StudentApplicationStatus;
  advisorNote: string | null;
  locale: PlatformAccountLocale;
  createdAt: string;
  updatedAt: string;
}

export interface StudentApplicationStatusHistoryItem {
  id: number;
  fromStatus: StudentApplicationStatus | null;
  toStatus: StudentApplicationStatus;
  actorRole: "student" | "admin" | "system";
  visibleNote: string | null;
  createdAt: string;
}

export interface StudentApplicationDetail extends StudentApplicationSummary {
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  applicantNationality: string;
  documentChecklist: Record<string, boolean>;
  applicantNotes: string | null;
  statusHistory: StudentApplicationStatusHistoryItem[];
}

export class StudentApplicationDuplicateError extends Error {
  constructor() {
    super("An active application for this programme and intake already exists.");
    this.name = "StudentApplicationDuplicateError";
  }
}

export class StudentApplicationRateLimitedError extends Error {
  constructor() {
    super("Application submission rate limit reached.");
    this.name = "StudentApplicationRateLimitedError";
  }
}

export class StudentApplicationIdempotencyConflictError extends Error {
  constructor() {
    super("Idempotency-Key was already used with a different payload.");
    this.name = "StudentApplicationIdempotencyConflictError";
  }
}

export class StudentApplicationEmailUnverifiedError extends Error {
  constructor() {
    super("Email verification is required before submitting an application.");
    this.name = "StudentApplicationEmailUnverifiedError";
  }
}

export class StudentApplicationAccountSuspendedError extends Error {
  constructor() {
    super("Account is suspended or closed.");
    this.name = "StudentApplicationAccountSuspendedError";
  }
}

const supportedLocales = new Set<string>(["en", "tr", "fr", "sw"]);
const supportedStudyLevels = new Set<string>([
  "bachelors",
  "masters",
  "phd",
  "foundation",
  "diploma",
]);
const supportedStatuses = new Set<string>([
  "submitted",
  "under_review",
  "documents_requested",
  "submitted_to_university",
  "offer_received",
  "enrolled",
  "not_eligible",
  "withdrawn",
]);
const referencePattern = /^FE-APP-[0-9]{8}-[A-Z0-9]{6}$/;
const idempotencyKeyPattern = /^[A-Za-z0-9._:-]{8,128}$/;

function isLocale(value: unknown): value is PlatformAccountLocale {
  return typeof value === "string" && supportedLocales.has(value);
}

function isStudyLevel(value: unknown): value is StudentApplicationStudyLevel {
  return typeof value === "string" && supportedStudyLevels.has(value);
}

function isStatus(value: unknown): value is StudentApplicationStatus {
  return typeof value === "string" && supportedStatuses.has(value);
}

function parseRequiredTrimmedString(
  value: unknown,
  minLength: number,
  maxLength: number,
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) return null;
  return trimmed;
}

function parseOptionalTrimmedString(
  value: unknown,
  minLength: number,
  maxLength: number,
): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length < minLength || trimmed.length > maxLength)
    return undefined;
  return trimmed;
}

function parseDocumentChecklist(
  value: unknown,
): Record<string, boolean> | null {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 20) return null;
  const result: Record<string, boolean> = {};
  for (const [key, itemValue] of entries) {
    const trimmedKey = key.trim();
    if (
      trimmedKey.length < 1 ||
      trimmedKey.length > 64 ||
      typeof itemValue !== "boolean"
    ) {
      return null;
    }
    result[trimmedKey] = itemValue;
  }
  return result;
}

export function parseIdempotencyKey(value: string | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return idempotencyKeyPattern.test(trimmed) ? trimmed : null;
}

export function parseStudentApplicationReference(
  value: unknown,
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toUpperCase();
  return referencePattern.test(trimmed) ? trimmed : null;
}

export function parseStudentApplicationSubmission(
  body: unknown,
): StudentApplicationSubmissionInput | null {
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return null;
  const record = body as Record<string, unknown>;
  const allowedKeys = new Set([
    "destinationSlug",
    "universitySlug",
    "courseSlug",
    "universityName",
    "courseTitle",
    "studyLevel",
    "intake",
    "applicantName",
    "applicantPhone",
    "applicantNationality",
    "documentChecklist",
    "applicantNotes",
    "locale",
  ]);
  if (Object.keys(record).some((key) => !allowedKeys.has(key))) return null;

  const destinationSlug = parseRequiredTrimmedString(
    record["destinationSlug"],
    2,
    80,
  )?.toLowerCase();
  const universitySlug = parseOptionalTrimmedString(
    record["universitySlug"],
    1,
    120,
  );
  const courseSlug = parseOptionalTrimmedString(record["courseSlug"], 1, 160);
  const universityName = parseOptionalTrimmedString(
    record["universityName"],
    1,
    200,
  );
  const courseTitle = parseOptionalTrimmedString(record["courseTitle"], 1, 240);
  const studyLevel =
    typeof record["studyLevel"] === "string"
      ? record["studyLevel"].trim().toLowerCase()
      : null;
  const intake = parseRequiredTrimmedString(record["intake"], 2, 80);
  const applicantName = parseRequiredTrimmedString(
    record["applicantName"],
    2,
    200,
  );
  const applicantPhone = parseRequiredTrimmedString(
    record["applicantPhone"],
    3,
    40,
  );
  const applicantNationality = parseRequiredTrimmedString(
    record["applicantNationality"],
    2,
    120,
  );
  const documentChecklist = parseDocumentChecklist(record["documentChecklist"]);
  const applicantNotes = parseOptionalTrimmedString(
    record["applicantNotes"],
    1,
    2000,
  );
  const locale = record["locale"] === undefined ? "en" : record["locale"];

  if (
    !destinationSlug ||
    universitySlug === undefined ||
    courseSlug === undefined ||
    universityName === undefined ||
    courseTitle === undefined ||
    !isStudyLevel(studyLevel) ||
    !intake ||
    !applicantName ||
    !applicantPhone ||
    !applicantNationality ||
    !documentChecklist ||
    applicantNotes === undefined ||
    !isLocale(locale)
  ) {
    return null;
  }

  return {
    destinationSlug,
    universitySlug: universitySlug ? universitySlug.toLowerCase() : null,
    courseSlug: courseSlug ? courseSlug.toLowerCase() : null,
    universityName,
    courseTitle,
    studyLevel,
    intake,
    applicantName,
    applicantPhone,
    applicantNationality,
    documentChecklist,
    applicantNotes,
    locale,
  };
}

export function hashStudentApplicationSubmission(
  input: StudentApplicationSubmissionInput,
): string {
  const sortedChecklist = Object.keys(input.documentChecklist)
    .sort()
    .reduce<Record<string, boolean>>((acc, key) => {
      acc[key] = Boolean(input.documentChecklist[key]);
      return acc;
    }, {});

  const canonical = JSON.stringify({
    destinationSlug: input.destinationSlug,
    universitySlug: input.universitySlug,
    courseSlug: input.courseSlug,
    universityName: input.universityName,
    courseTitle: input.courseTitle,
    studyLevel: input.studyLevel,
    intake: input.intake.toLowerCase(),
    applicantName: input.applicantName,
    applicantPhone: input.applicantPhone,
    applicantNationality: input.applicantNationality,
    documentChecklist: sortedChecklist,
    applicantNotes: input.applicantNotes,
    locale: input.locale,
  });

  return createHash("sha256").update(canonical).digest("hex");
}

function mapSummaryRow(
  row: Record<string, unknown>,
): StudentApplicationSummary | null {
  if (
    typeof row["id"] !== "string" ||
    typeof row["reference"] !== "string" ||
    typeof row["destination_slug"] !== "string" ||
    !isStudyLevel(row["study_level"]) ||
    typeof row["intake"] !== "string" ||
    !isStatus(row["status"]) ||
    !isLocale(row["locale"]) ||
    typeof row["created_at"] !== "string" ||
    typeof row["updated_at"] !== "string"
  ) {
    return null;
  }

  return {
    id: row["id"],
    reference: row["reference"],
    destinationSlug: row["destination_slug"],
    universitySlug:
      typeof row["university_slug"] === "string"
        ? row["university_slug"]
        : null,
    courseSlug:
      typeof row["course_slug"] === "string" ? row["course_slug"] : null,
    universityName:
      typeof row["university_name"] === "string"
        ? row["university_name"]
        : null,
    courseTitle:
      typeof row["course_title"] === "string" ? row["course_title"] : null,
    studyLevel: row["study_level"],
    intake: row["intake"],
    status: row["status"],
    advisorNote:
      typeof row["advisor_note"] === "string" ? row["advisor_note"] : null,
    locale: row["locale"],
    createdAt: row["created_at"],
    updatedAt: row["updated_at"],
  };
}

function mapHistoryRow(
  row: Record<string, unknown>,
): StudentApplicationStatusHistoryItem | null {
  if (
    typeof row["id"] !== "number" ||
    !isStatus(row["to_status"]) ||
    (row["actor_role"] !== "student" &&
      row["actor_role"] !== "admin" &&
      row["actor_role"] !== "system") ||
    typeof row["created_at"] !== "string"
  ) {
    return null;
  }

  const fromStatus =
    row["from_status"] === null
      ? null
      : isStatus(row["from_status"])
        ? row["from_status"]
        : null;

  return {
    id: row["id"],
    fromStatus,
    toStatus: row["to_status"],
    actorRole: row["actor_role"],
    visibleNote:
      typeof row["visible_note"] === "string" ? row["visible_note"] : null,
    createdAt: row["created_at"],
  };
}

export function createStudentApplicationSubmitter(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (
    accessToken: string,
    idempotencyKey: string,
    input: StudentApplicationSubmissionInput,
  ): Promise<StudentApplicationSubmissionResult> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const requestHash = hashStudentApplicationSubmission(input);
    const { data, error } = await client.rpc("submit_student_application", {
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
      p_destination_slug: input.destinationSlug,
      p_university_slug: input.universitySlug,
      p_course_slug: input.courseSlug,
      p_university_name: input.universityName,
      p_course_title: input.courseTitle,
      p_study_level: input.studyLevel,
      p_intake: input.intake,
      p_applicant_name: input.applicantName,
      p_applicant_phone: input.applicantPhone,
      p_applicant_nationality: input.applicantNationality,
      p_document_checklist: input.documentChecklist,
      p_applicant_notes: input.applicantNotes,
      p_locale: input.locale,
    });

    if (error) {
      if (error.code === "P1301") throw new StudentApplicationDuplicateError();
      if (error.code === "P1302")
        throw new StudentApplicationRateLimitedError();
      if (error.code === "P1303")
        throw new StudentApplicationIdempotencyConflictError();
      if (error.code === "P1304")
        throw new StudentApplicationEmailUnverifiedError();
      if (error.code === "42501")
        throw new StudentApplicationAccountSuspendedError();
      throw new Error("Application submission service is unavailable.");
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") {
      throw new Error("Application submission returned no record.");
    }
    const record = row as Record<string, unknown>;
    if (
      typeof record["id"] !== "string" ||
      typeof record["reference"] !== "string" ||
      !isStatus(record["status"]) ||
      typeof record["created_at"] !== "string"
    ) {
      throw new Error("Application submission returned an invalid record.");
    }

    return {
      id: record["id"],
      reference: record["reference"],
      status: record["status"],
      createdAt: record["created_at"],
      idempotentReplay: record["idempotent_replay"] === true,
    };
  };
}

export function createStudentApplicationsListReader(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (accessToken: string): Promise<StudentApplicationSummary[]> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client
      .from("student_applications")
      .select(
        "id, reference, destination_slug, university_slug, course_slug, university_name, course_title, study_level, intake, status, advisor_note, locale, created_at, updated_at",
      )
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error("Applications list is unavailable.");
    }

    return (data ?? [])
      .map((item) => mapSummaryRow(item as Record<string, unknown>))
      .filter((item): item is StudentApplicationSummary => item !== null);
  };
}

export function createStudentApplicationDetailReader(
  supabaseUrl: string,
  anonKey: string,
) {
  return async (
    accessToken: string,
    reference: string,
  ): Promise<StudentApplicationDetail | null> => {
    const client = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const { data, error } = await client
      .from("student_applications")
      .select(
        "id, reference, destination_slug, university_slug, course_slug, university_name, course_title, study_level, intake, applicant_name, applicant_email, applicant_phone, applicant_nationality, document_checklist, applicant_notes, advisor_note, status, locale, created_at, updated_at",
      )
      .eq("reference", reference)
      .maybeSingle();

    if (error) {
      throw new Error("Application detail is unavailable.");
    }
    if (!data || typeof data !== "object") return null;

    const record = data as Record<string, unknown>;
    const summary = mapSummaryRow(record);
    if (
      !summary ||
      typeof record["applicant_name"] !== "string" ||
      typeof record["applicant_email"] !== "string" ||
      typeof record["applicant_phone"] !== "string" ||
      typeof record["applicant_nationality"] !== "string"
    ) {
      return null;
    }

    const checklistRaw = record["document_checklist"];
    const documentChecklist: Record<string, boolean> =
      checklistRaw &&
      typeof checklistRaw === "object" &&
      !Array.isArray(checklistRaw)
        ? Object.fromEntries(
            Object.entries(checklistRaw as Record<string, unknown>).map(
              ([k, v]) => [k, Boolean(v)],
            ),
          )
        : {};

    const { data: historyRows, error: historyError } = await client
      .from("student_application_status_history")
      .select("id, from_status, to_status, actor_role, visible_note, created_at")
      .eq("application_id", summary.id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    if (historyError) {
      throw new Error("Application status history is unavailable.");
    }

    const statusHistory = (historyRows ?? [])
      .map((item) => mapHistoryRow(item as Record<string, unknown>))
      .filter(
        (item): item is StudentApplicationStatusHistoryItem => item !== null,
      );

    return {
      ...summary,
      applicantName: record["applicant_name"],
      applicantEmail: record["applicant_email"],
      applicantPhone: record["applicant_phone"],
      applicantNationality: record["applicant_nationality"],
      documentChecklist,
      applicantNotes:
        typeof record["applicant_notes"] === "string"
          ? record["applicant_notes"]
          : null,
      statusHistory,
    };
  };
}
