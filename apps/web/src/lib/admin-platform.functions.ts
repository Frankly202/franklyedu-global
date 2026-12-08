import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import type {
  AdminAuthSessionSummary,
  AdminPlatformUserDetail,
  AdminPlatformUserSummary,
  AdminStudentApplicationDetail,
  AdminStudentApplicationSummary,
  PaginatedResult,
} from "../../../api/src/admin-platform";
import type { StudentApplicationStatus } from "./student-applications";

export type AdminActivityMetadataValue =
  string | number | boolean | null | Array<string | number | boolean | null>;

export interface AdminPlatformActivityItem {
  id: number;
  eventType: string;
  entityType: string;
  entityId: string;
  actorUserId: string | null;
  metadata: Record<string, AdminActivityMetadataValue>;
  occurredAt: string;
}

export type AdminPlatformActionState<T> =
  | { status: "ready"; data: T }
  | { status: "staging-isolated" }
  | { status: "signed-out" }
  | { status: "forbidden"; message: string }
  | { status: "conflict"; message: string }
  | { status: "not-found" }
  | { status: "invalid"; message: string }
  | { status: "unavailable" };

async function callAdminPlatformApi<T>(
  path: string,
  init: RequestInit = { method: "GET" },
): Promise<AdminPlatformActionState<T>> {
  setResponseHeader("Cache-Control", "private, no-store, max-age=0");
  try {
    const {
      isLocalAdminDev,
      isStagingAdminEnabled,
      isStagingPreviewMockEnabled,
      localAdminReadTransport,
    } = await import("./admin-login.server");

    // Preserve staging security boundary: never expose shared-DB production records or fake mock data
    if (!isLocalAdminDev() && isStagingAdminEnabled() && isStagingPreviewMockEnabled()) {
      return { status: "staging-isolated" };
    }

    const connection = await localAdminReadTransport();
    if (!connection) return { status: "signed-out" };

    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    headers.set("Authorization", `Bearer ${connection.credential}`);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const response = await connection.transport(path, { ...init, headers });
    if (response.status === 401) return { status: "signed-out" };
    if (response.status === 404) return { status: "not-found" };

    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (response.status === 403) {
      return { status: "forbidden", message: body.error ?? "Insufficient permissions." };
    }
    if (response.status === 409) {
      return { status: "conflict", message: body.error ?? "Conflict with current state." };
    }
    if (response.status === 400) {
      return { status: "invalid", message: body.error ?? "Invalid request." };
    }
    if (!response.ok) return { status: "unavailable" };

    return { status: "ready", data: body as T };
  } catch {
    return { status: "unavailable" };
  }
}

export const getAdminPlatformUsers = createServerFn({ method: "GET" })
  .validator((raw: unknown) => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    return {
      search: typeof r["search"] === "string" ? r["search"].trim().slice(0, 120) : "",
      status: typeof r["status"] === "string" ? r["status"].trim() : "",
      limit: typeof r["limit"] === "number" ? Math.min(Math.max(r["limit"], 1), 100) : 25,
      offset: typeof r["offset"] === "number" ? Math.max(r["offset"], 0) : 0,
    };
  })
  .handler(async ({ data }) => {
    const qs = new URLSearchParams({
      limit: String(data.limit),
      offset: String(data.offset),
    });
    if (data.search) qs.set("search", data.search);
    if (data.status) qs.set("status", data.status);
    return callAdminPlatformApi<PaginatedResult<AdminPlatformUserSummary>>(
      `/admin/v1/users?${qs.toString()}`,
    );
  });

export const getAdminPlatformUserDetail = createServerFn({ method: "GET" })
  .validator((raw: unknown) => {
    if (typeof raw !== "string" || !raw.trim()) throw new Error("Invalid userId");
    return raw.trim();
  })
  .handler(async ({ data }) =>
    callAdminPlatformApi<{ user: AdminPlatformUserDetail }>(
      `/admin/v1/users/${encodeURIComponent(data)}`,
    ),
  );

export const setAdminPlatformUserStatus = createServerFn({ method: "POST" })
  .validator((raw: unknown) => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (
      typeof r["userId"] !== "string" ||
      (r["status"] !== "active" && r["status"] !== "suspended") ||
      typeof r["reason"] !== "string"
    ) {
      throw new Error("Invalid user status payload.");
    }
    return {
      userId: r["userId"].trim(),
      status: r["status"] as "active" | "suspended",
      reason: r["reason"].trim(),
    };
  })
  .handler(async ({ data }) =>
    callAdminPlatformApi<{
      userId: string;
      accountStatus: "active" | "suspended";
      revokedSessions: number;
    }>(`/admin/v1/users/${encodeURIComponent(data.userId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: data.status, reason: data.reason }),
    }),
  );

export const getAdminStudentApplications = createServerFn({ method: "GET" })
  .validator((raw: unknown) => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    return {
      search: typeof r["search"] === "string" ? r["search"].trim().slice(0, 120) : "",
      status: typeof r["status"] === "string" ? r["status"].trim() : "",
      limit: typeof r["limit"] === "number" ? Math.min(Math.max(r["limit"], 1), 100) : 25,
      offset: typeof r["offset"] === "number" ? Math.max(r["offset"], 0) : 0,
    };
  })
  .handler(async ({ data }) => {
    const qs = new URLSearchParams({
      limit: String(data.limit),
      offset: String(data.offset),
    });
    if (data.search) qs.set("search", data.search);
    if (data.status) qs.set("status", data.status);
    return callAdminPlatformApi<PaginatedResult<AdminStudentApplicationSummary>>(
      `/admin/v1/applications?${qs.toString()}`,
    );
  });

export const getAdminStudentApplicationDetail = createServerFn({ method: "GET" })
  .validator((raw: unknown) => {
    if (typeof raw !== "string" || !raw.trim()) throw new Error("Invalid applicationId");
    return raw.trim();
  })
  .handler(async ({ data }) =>
    callAdminPlatformApi<{ application: AdminStudentApplicationDetail }>(
      `/admin/v1/applications/${encodeURIComponent(data)}`,
    ),
  );

export const updateAdminStudentApplicationStatus = createServerFn({ method: "POST" })
  .validator((raw: unknown) => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (typeof r["applicationId"] !== "string" || typeof r["status"] !== "string") {
      throw new Error("Invalid application status update.");
    }
    return {
      applicationId: r["applicationId"].trim(),
      status: r["status"].trim() as StudentApplicationStatus,
      visibleNote:
        typeof r["visibleNote"] === "string" && r["visibleNote"].trim()
          ? r["visibleNote"].trim()
          : null,
      advisorNote:
        typeof r["advisorNote"] === "string" && r["advisorNote"].trim()
          ? r["advisorNote"].trim()
          : null,
    };
  })
  .handler(async ({ data }) =>
    callAdminPlatformApi<{
      id: string;
      reference: string;
      fromStatus: StudentApplicationStatus;
      toStatus: StudentApplicationStatus;
      updatedAt: string;
    }>(`/admin/v1/applications/${encodeURIComponent(data.applicationId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({
        status: data.status,
        visibleNote: data.visibleNote,
        advisorNote: data.advisorNote,
      }),
    }),
  );

export const addAdminStudentApplicationInternalNote = createServerFn({ method: "POST" })
  .validator((raw: unknown) => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (typeof r["applicationId"] !== "string" || typeof r["note"] !== "string") {
      throw new Error("Invalid internal note payload.");
    }
    return {
      applicationId: r["applicationId"].trim(),
      note: r["note"].trim(),
    };
  })
  .handler(async ({ data }) =>
    callAdminPlatformApi<{
      note: {
        id: number;
        applicationId: string;
        authorUserId: string | null;
        note: string;
        createdAt: string;
      };
    }>(`/admin/v1/applications/${encodeURIComponent(data.applicationId)}/internal-notes`, {
      method: "POST",
      body: JSON.stringify({ note: data.note }),
    }),
  );

export const getAdminAuthSessions = createServerFn({ method: "GET" })
  .validator((raw: unknown) => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    return {
      userId: typeof r["userId"] === "string" ? r["userId"].trim() : "",
      limit: typeof r["limit"] === "number" ? Math.min(Math.max(r["limit"], 1), 100) : 25,
      offset: typeof r["offset"] === "number" ? Math.max(r["offset"], 0) : 0,
    };
  })
  .handler(async ({ data }) => {
    const qs = new URLSearchParams({
      limit: String(data.limit),
      offset: String(data.offset),
    });
    if (data.userId) qs.set("userId", data.userId);
    return callAdminPlatformApi<PaginatedResult<AdminAuthSessionSummary>>(
      `/admin/v1/sessions?${qs.toString()}`,
    );
  });

export const revokeAdminAuthSession = createServerFn({ method: "POST" })
  .validator((raw: unknown) => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (typeof r["sessionId"] !== "string" || typeof r["reason"] !== "string") {
      throw new Error("Invalid session revocation.");
    }
    return { sessionId: r["sessionId"].trim(), reason: r["reason"].trim() };
  })
  .handler(async ({ data }) =>
    callAdminPlatformApi<{ sessionId: string; targetUserId: string; revoked: true }>(
      `/admin/v1/sessions/${encodeURIComponent(data.sessionId)}/revoke`,
      {
        method: "POST",
        body: JSON.stringify({ reason: data.reason }),
      },
    ),
  );

export const getAdminPlatformActivity = createServerFn({ method: "GET" })
  .validator((raw: unknown) => {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    return {
      eventType: typeof r["eventType"] === "string" ? r["eventType"].trim() : "",
      entityType: typeof r["entityType"] === "string" ? r["entityType"].trim() : "",
      actorUserId: typeof r["actorUserId"] === "string" ? r["actorUserId"].trim() : "",
      from: typeof r["from"] === "string" ? r["from"].trim() : "",
      to: typeof r["to"] === "string" ? r["to"].trim() : "",
      limit: typeof r["limit"] === "number" ? Math.min(Math.max(r["limit"], 1), 100) : 25,
      offset: typeof r["offset"] === "number" ? Math.max(r["offset"], 0) : 0,
    };
  })
  .handler(async ({ data }) => {
    const qs = new URLSearchParams({
      limit: String(data.limit),
      offset: String(data.offset),
    });
    if (data.eventType) qs.set("eventType", data.eventType);
    if (data.entityType) qs.set("entityType", data.entityType);
    if (data.actorUserId) qs.set("actorUserId", data.actorUserId);
    if (data.from) qs.set("from", data.from);
    if (data.to) qs.set("to", data.to);
    return callAdminPlatformApi<PaginatedResult<AdminPlatformActivityItem>>(
      `/admin/v1/activity?${qs.toString()}`,
    );
  });
