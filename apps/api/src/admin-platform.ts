import { createUserScopedClient } from "./supabase-user-client.js";
import type { AdminAuthorizationContext } from "./admin-auth.js";
import type { StudentApplicationStatus } from "./applications.js";

export interface AdminPlatformUserSummary {
  userId: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  nationality: string | null;
  preferredLocale: string;
  accountStatus: "active" | "suspended" | "erased";
  emailVerified: boolean;
  referralEnrolled: boolean;
  referralRole: string | null;
  applicationCount: number;
  privacyErasedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPlatformUserDetail {
  userId: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  nationality: string | null;
  preferredLocale: string;
  accountStatus: "active" | "suspended" | "erased";
  emailVerified: boolean;
  referralEnrolled: boolean;
  referralRole: string | null;
  privacyErasedAt: string | null;
  createdAt: string;
  updatedAt: string;
  activeSessionCount: number;
  applicationCount: number;
  recentApplications: Array<{
    id: string;
    reference: string;
    destinationSlug: string;
    universityName: string | null;
    courseTitle: string | null;
    intake: string;
    status: StudentApplicationStatus;
    createdAt: string;
  }>;
}

export interface AdminStudentApplicationSummary {
  id: string;
  reference: string;
  userId: string;
  destinationSlug: string;
  universitySlug: string | null;
  courseSlug: string | null;
  universityName: string | null;
  courseTitle: string | null;
  studyLevel: string;
  intake: string;
  applicantName: string;
  applicantEmail: string;
  status: StudentApplicationStatus;
  advisorNote: string | null;
  locale: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStudentApplicationDetail
  extends AdminStudentApplicationSummary {
  applicantPhone: string;
  applicantNationality: string;
  documentChecklist: Record<string, boolean>;
  applicantNotes: string | null;
  statusHistory: Array<{
    id: number;
    fromStatus: StudentApplicationStatus | null;
    toStatus: StudentApplicationStatus;
    actorUserId: string | null;
    actorRole: string;
    visibleNote: string | null;
    createdAt: string;
  }>;
  internalNotes: Array<{
    id: number;
    authorUserId: string | null;
    note: string;
    createdAt: string;
  }>;
}

export interface AdminAuthSessionSummary {
  sessionId: string;
  userId: string;
  userEmail: string | null;
  userFullName: string | null;
  createdAt: string;
  updatedAt: string | null;
  notAfter: string | null;
  userAgent: string | null;
  isOwnSession: boolean;
}

export interface AdminPlatformActivityEvent {
  id: number;
  eventType: string;
  entityType: string;
  entityId: string;
  actorUserId: string | null;
  metadata: Record<string, unknown>;
  occurredAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  limit: number;
  offset: number;
}

export class AdminPlatformDeniedError extends Error {
  constructor(message = "Administrator authorization is required.") {
    super(message);
    this.name = "AdminPlatformDeniedError";
  }
}

export class AdminPlatformNotFoundError extends Error {
  constructor(message = "Record not found.") {
    super(message);
    this.name = "AdminPlatformNotFoundError";
  }
}

export class AdminPlatformConflictError extends Error {
  constructor(message = "Action conflicts with current record state.") {
    super(message);
    this.name = "AdminPlatformConflictError";
  }
}

export interface AdminPlatformOperations {
  listUsers: (
    context: AdminAuthorizationContext,
    query: {
      search: string | null;
      status: "active" | "suspended" | "erased" | null;
      limit: number;
      offset: number;
    },
  ) => Promise<PaginatedResult<AdminPlatformUserSummary>>;
  getUserDetail: (
    context: AdminAuthorizationContext,
    userId: string,
  ) => Promise<AdminPlatformUserDetail | null>;
  setUserStatus: (
    context: AdminAuthorizationContext,
    userId: string,
    input: { status: "active" | "suspended"; reason: string },
  ) => Promise<{
    userId: string;
    accountStatus: "active" | "suspended";
    revokedSessions: number;
  }>;
  listApplications: (
    context: AdminAuthorizationContext,
    query: {
      status: StudentApplicationStatus | null;
      search: string | null;
      limit: number;
      offset: number;
    },
  ) => Promise<PaginatedResult<AdminStudentApplicationSummary>>;
  getApplicationDetail: (
    context: AdminAuthorizationContext,
    applicationId: string,
  ) => Promise<AdminStudentApplicationDetail | null>;
  updateApplicationStatus: (
    context: AdminAuthorizationContext,
    applicationId: string,
    input: {
      status: StudentApplicationStatus;
      visibleNote: string | null;
      advisorNote: string | null;
    },
  ) => Promise<{
    id: string;
    reference: string;
    fromStatus: StudentApplicationStatus;
    toStatus: StudentApplicationStatus;
    updatedAt: string;
  }>;
  addApplicationInternalNote: (
    context: AdminAuthorizationContext,
    applicationId: string,
    note: string,
  ) => Promise<{
    id: number;
    applicationId: string;
    authorUserId: string | null;
    note: string;
    createdAt: string;
  }>;
  listSessions: (
    context: AdminAuthorizationContext,
    query: { userId: string | null; limit: number; offset: number },
  ) => Promise<PaginatedResult<AdminAuthSessionSummary>>;
  revokeSession: (
    context: AdminAuthorizationContext,
    sessionId: string,
    reason: string,
  ) => Promise<{ sessionId: string; targetUserId: string; revoked: true }>;
  listActivity: (
    context: AdminAuthorizationContext,
    query: {
      eventType: string | null;
      actorUserId: string | null;
      entityType: string | null;
      from: string | null;
      to: string | null;
      limit: number;
      offset: number;
    },
  ) => Promise<PaginatedResult<AdminPlatformActivityEvent>>;
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const appStatusSet = new Set<string>([
  "submitted",
  "under_review",
  "documents_requested",
  "submitted_to_university",
  "offer_received",
  "enrolled",
  "not_eligible",
  "withdrawn",
]);
const userStatusSet = new Set<string>(["active", "suspended", "erased"]);

export function parseAdminUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  return uuidPattern.test(trimmed) ? trimmed : null;
}

export function parsePagination(
  query: Record<string, unknown>,
): { limit: number; offset: number } | null {
  const rawLimit = query["limit"];
  const rawOffset = query["offset"];
  const limit =
    rawLimit === undefined || rawLimit === ""
      ? 25
      : Number.parseInt(String(rawLimit), 10);
  const offset =
    rawOffset === undefined || rawOffset === ""
      ? 0
      : Number.parseInt(String(rawOffset), 10);
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return null;
  }
  return { limit, offset };
}

export function parseAdminUserStatusUpdate(
  body: unknown,
): { status: "active" | "suspended"; reason: string } | null {
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return null;
  const r = body as Record<string, unknown>;
  const allowed = new Set(["status", "reason"]);
  if (Object.keys(r).some((k) => !allowed.has(k))) return null;
  if (r["status"] !== "active" && r["status"] !== "suspended") return null;
  if (typeof r["reason"] !== "string") return null;
  const reason = r["reason"].trim();
  if (reason.length < 3 || reason.length > 500) return null;
  return { status: r["status"], reason };
}

export function parseAdminApplicationStatusUpdate(body: unknown): {
  status: StudentApplicationStatus;
  visibleNote: string | null;
  advisorNote: string | null;
} | null {
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return null;
  const r = body as Record<string, unknown>;
  const allowed = new Set(["status", "visibleNote", "advisorNote"]);
  if (Object.keys(r).some((k) => !allowed.has(k))) return null;
  if (typeof r["status"] !== "string" || !appStatusSet.has(r["status"]))
    return null;

  const parseOptNote = (val: unknown, max: number): string | null | undefined => {
    if (val === undefined || val === null || val === "") return null;
    if (typeof val !== "string") return undefined;
    const t = val.trim();
    if (t.length === 0) return null;
    if (t.length > max) return undefined;
    return t;
  };
  const visibleNote = parseOptNote(r["visibleNote"], 1000);
  const advisorNote = parseOptNote(r["advisorNote"], 2000);
  if (visibleNote === undefined || advisorNote === undefined) return null;

  return {
    status: r["status"] as StudentApplicationStatus,
    visibleNote,
    advisorNote,
  };
}

export function parseAdminSessionRevokeBody(
  body: unknown,
): { reason: string } | null {
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return null;
  const r = body as Record<string, unknown>;
  if (Object.keys(r).some((k) => k !== "reason")) return null;
  if (typeof r["reason"] !== "string") return null;
  const reason = r["reason"].trim();
  if (reason.length < 3 || reason.length > 500) return null;
  return { reason };
}

export function parseAdminInternalNoteBody(
  body: unknown,
): { note: string } | null {
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return null;
  const r = body as Record<string, unknown>;
  if (Object.keys(r).some((k) => k !== "note")) return null;
  if (typeof r["note"] !== "string") return null;
  const note = r["note"].trim();
  if (note.length < 1 || note.length > 2000) return null;
  return { note };
}

export function parseAdminUserStatusFilter(
  value: unknown,
): "active" | "suspended" | "erased" | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().toLowerCase();
  if (!userStatusSet.has(trimmed)) return undefined;
  return trimmed as "active" | "suspended" | "erased";
}

export function parseAdminAppStatusFilter(
  value: unknown,
): StudentApplicationStatus | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().toLowerCase();
  if (!appStatusSet.has(trimmed)) return undefined;
  return trimmed as StudentApplicationStatus;
}

function mapRpcError(error: { code?: string; message?: string }): Error {
  if (error.code === "42501")
    return new AdminPlatformDeniedError(error.message);
  if (error.code === "P0002")
    return new AdminPlatformNotFoundError(error.message);
  if (error.code === "P1401" || error.code === "P1402")
    return new AdminPlatformConflictError(error.message);
  return new Error("Administrator platform operation is unavailable.");
}

export function createSupabaseAdminPlatformOperations(
  supabaseUrl: string,
  anonKey: string,
): AdminPlatformOperations {
  return {
    listUsers: async (context, query) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc("admin_list_platform_users", {
        p_search: query.search,
        p_status: query.status,
        p_limit: query.limit,
        p_offset: query.offset,
      });
      if (error) throw mapRpcError(error);
      const rows = (Array.isArray(data) ? data : []) as Record<
        string,
        unknown
      >[];
      const totalCount =
        rows.length > 0 && rows[0]?.["total_count"] !== undefined
          ? Number(rows[0]["total_count"])
          : 0;
      const items: AdminPlatformUserSummary[] = rows.map((r) => ({
        userId: String(r["user_id"]),
        fullName: typeof r["full_name"] === "string" ? r["full_name"] : null,
        email: typeof r["email"] === "string" ? r["email"] : null,
        phone: typeof r["phone"] === "string" ? r["phone"] : null,
        nationality:
          typeof r["nationality"] === "string" ? r["nationality"] : null,
        preferredLocale: String(r["preferred_locale"] ?? "en"),
        accountStatus: String(r["account_status"] ?? "active") as
          | "active"
          | "suspended"
          | "erased",
        emailVerified: Boolean(r["email_verified"]),
        referralEnrolled: Boolean(r["referral_enrolled"]),
        referralRole:
          typeof r["referral_role"] === "string" ? r["referral_role"] : null,
        applicationCount: Number(r["application_count"] ?? 0),
        privacyErasedAt:
          typeof r["privacy_erased_at"] === "string"
            ? r["privacy_erased_at"]
            : null,
        createdAt: String(r["created_at"]),
        updatedAt: String(r["updated_at"]),
      }));
      return { items, totalCount, limit: query.limit, offset: query.offset };
    },

    getUserDetail: async (context, userId) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc(
        "admin_get_platform_user_detail",
        { p_user_id: userId },
      );
      if (error) throw mapRpcError(error);
      if (!data || typeof data !== "object") return null;
      return data as AdminPlatformUserDetail;
    },

    setUserStatus: async (context, userId, input) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc(
        "admin_set_platform_user_status",
        {
          p_user_id: userId,
          p_status: input.status,
          p_reason: input.reason,
        },
      );
      if (error) throw mapRpcError(error);
      return data as {
        userId: string;
        accountStatus: "active" | "suspended";
        revokedSessions: number;
      };
    },

    listApplications: async (context, query) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc(
        "admin_list_student_applications",
        {
          p_status: query.status,
          p_search: query.search,
          p_limit: query.limit,
          p_offset: query.offset,
        },
      );
      if (error) throw mapRpcError(error);
      const rows = (Array.isArray(data) ? data : []) as Record<
        string,
        unknown
      >[];
      const totalCount =
        rows.length > 0 && rows[0]?.["total_count"] !== undefined
          ? Number(rows[0]["total_count"])
          : 0;
      const items: AdminStudentApplicationSummary[] = rows.map((r) => ({
        id: String(r["id"]),
        reference: String(r["reference"]),
        userId: String(r["user_id"]),
        destinationSlug: String(r["destination_slug"]),
        universitySlug:
          typeof r["university_slug"] === "string"
            ? r["university_slug"]
            : null,
        courseSlug:
          typeof r["course_slug"] === "string" ? r["course_slug"] : null,
        universityName:
          typeof r["university_name"] === "string"
            ? r["university_name"]
            : null,
        courseTitle:
          typeof r["course_title"] === "string" ? r["course_title"] : null,
        studyLevel: String(r["study_level"]),
        intake: String(r["intake"]),
        applicantName: String(r["applicant_name"]),
        applicantEmail: String(r["applicant_email"]),
        status: String(r["status"]) as StudentApplicationStatus,
        advisorNote:
          typeof r["advisor_note"] === "string" ? r["advisor_note"] : null,
        locale: String(r["locale"] ?? "en"),
        createdAt: String(r["created_at"]),
        updatedAt: String(r["updated_at"]),
      }));
      return { items, totalCount, limit: query.limit, offset: query.offset };
    },

    getApplicationDetail: async (context, applicationId) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc(
        "admin_get_student_application_detail",
        { p_application_id: applicationId },
      );
      if (error) throw mapRpcError(error);
      if (!data || typeof data !== "object") return null;
      return data as AdminStudentApplicationDetail;
    },

    updateApplicationStatus: async (context, applicationId, input) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc(
        "admin_update_student_application_status",
        {
          p_application_id: applicationId,
          p_new_status: input.status,
          p_visible_note: input.visibleNote,
          p_advisor_note: input.advisorNote,
        },
      );
      if (error) throw mapRpcError(error);
      return data as {
        id: string;
        reference: string;
        fromStatus: StudentApplicationStatus;
        toStatus: StudentApplicationStatus;
        updatedAt: string;
      };
    },

    addApplicationInternalNote: async (context, applicationId, note) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc(
        "admin_add_student_application_internal_note",
        {
          p_application_id: applicationId,
          p_note: note,
        },
      );
      if (error) throw mapRpcError(error);
      return data as {
        id: number;
        applicationId: string;
        authorUserId: string | null;
        note: string;
        createdAt: string;
      };
    },

    listSessions: async (context, query) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc("admin_list_auth_sessions", {
        p_user_id: query.userId,
        p_limit: query.limit,
        p_offset: query.offset,
      });
      if (error) throw mapRpcError(error);
      const rows = (Array.isArray(data) ? data : []) as Record<
        string,
        unknown
      >[];
      const totalCount =
        rows.length > 0 && rows[0]?.["total_count"] !== undefined
          ? Number(rows[0]["total_count"])
          : 0;
      const items: AdminAuthSessionSummary[] = rows.map((r) => ({
        sessionId: String(r["session_id"]),
        userId: String(r["user_id"]),
        userEmail: typeof r["user_email"] === "string" ? r["user_email"] : null,
        userFullName:
          typeof r["user_full_name"] === "string" ? r["user_full_name"] : null,
        createdAt: String(r["created_at"]),
        updatedAt: typeof r["updated_at"] === "string" ? r["updated_at"] : null,
        notAfter: typeof r["not_after"] === "string" ? r["not_after"] : null,
        userAgent: typeof r["user_agent"] === "string" ? r["user_agent"] : null,
        isOwnSession: Boolean(r["is_own_session"]),
      }));
      return { items, totalCount, limit: query.limit, offset: query.offset };
    },

    revokeSession: async (context, sessionId, reason) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc("admin_revoke_auth_session", {
        p_session_id: sessionId,
        p_reason: reason,
      });
      if (error) throw mapRpcError(error);
      return data as {
        sessionId: string;
        targetUserId: string;
        revoked: true;
      };
    },

    listActivity: async (context, query) => {
      const client = createUserScopedClient(
        supabaseUrl,
        anonKey,
        context.userAccessToken,
      );
      const { data, error } = await client.rpc("admin_list_platform_activity", {
        p_event_type: query.eventType,
        p_actor_user_id: query.actorUserId,
        p_entity_type: query.entityType,
        p_from: query.from,
        p_to: query.to,
        p_limit: query.limit,
        p_offset: query.offset,
      });
      if (error) throw mapRpcError(error);
      const rows = (Array.isArray(data) ? data : []) as Record<
        string,
        unknown
      >[];
      const totalCount =
        rows.length > 0 && rows[0]?.["total_count"] !== undefined
          ? Number(rows[0]["total_count"])
          : 0;
      const items: AdminPlatformActivityEvent[] = rows.map((r) => ({
        id: Number(r["id"]),
        eventType: String(r["event_type"]),
        entityType: String(r["entity_type"]),
        entityId: String(r["entity_id"]),
        actorUserId:
          typeof r["actor_user_id"] === "string" ? r["actor_user_id"] : null,
        metadata:
          r["metadata"] &&
          typeof r["metadata"] === "object" &&
          !Array.isArray(r["metadata"])
            ? (r["metadata"] as Record<string, unknown>)
            : {},
        occurredAt: String(r["occurred_at"]),
      }));
      return { items, totalCount, limit: query.limit, offset: query.offset };
    },
  };
}
