import type { AdminAuthorizationContext } from "./admin-auth.js";

export type PrivacyRequestType =
  "access" | "correction" | "withdrawal" | "account_closure" | "erasure";
export type PrivacyRequestStatus =
  "received" | "in_progress" | "resolved" | "archived";
export type PrivacyResolutionCode =
  | "fulfilled"
  | "partially_fulfilled"
  | "withdrawn_by_requester"
  | "unable_to_complete";
export type PrivacySubjectType = "participant" | "referral";

export interface PrivacyRequestSummary {
  caseNumber: string;
  reference: string;
  requestType: PrivacyRequestType;
  status: PrivacyRequestStatus;
  receivedAt: string;
  assignedAdminId: string | null;
  resolutionCode: PrivacyResolutionCode | null;
  identityVerified: boolean;
  verifiedSubjectType: PrivacySubjectType | null;
  verifiedSubjectId: string | null;
  revision: string;
}

export interface PrivacyRequestPage {
  items: PrivacyRequestSummary[];
  nextBefore: string | null;
}

export interface PrivacyRequestUpdate {
  expectedRevision: string;
  nextStatus: PrivacyRequestStatus;
  assignedAdminId: string | null;
  resolutionCode: PrivacyResolutionCode | null;
}

export interface AdminPrivacyRequestOperations {
  list(
    context: AdminAuthorizationContext,
    beforeCaseNumber: string | null,
    limit: number,
  ): Promise<unknown>;
  history(
    context: AdminAuthorizationContext,
    caseNumber: string,
  ): Promise<unknown>;
  create(
    context: AdminAuthorizationContext,
    requestType: PrivacyRequestType,
  ): Promise<unknown>;
  verifyIdentity(
    context: AdminAuthorizationContext,
    caseNumber: string,
    subjectType: PrivacySubjectType,
    subjectId: string,
  ): Promise<void>;
  update(
    context: AdminAuthorizationContext,
    caseNumber: string,
    input: PrivacyRequestUpdate,
  ): Promise<void>;
  erase(
    context: AdminAuthorizationContext,
    caseNumber: string,
  ): Promise<unknown>;
}

export class PrivacyRequestDenied extends Error {}
export class PrivacyRequestConflict extends Error {}
export class PrivacyRequestInvalid extends Error {}
export class PrivacyRequestClosureUnavailable extends Error {}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const requestTypes = new Set<PrivacyRequestType>([
  "access",
  "correction",
  "withdrawal",
  "account_closure",
  "erasure",
]);
const statuses = new Set<PrivacyRequestStatus>([
  "received",
  "in_progress",
  "resolved",
  "archived",
]);
const resolutionCodes = new Set<PrivacyResolutionCode>([
  "fulfilled",
  "partially_fulfilled",
  "withdrawn_by_requester",
  "unable_to_complete",
]);
const privacyChangedFields = new Set([
  "referred_student_name",
  "referred_student_email",
  "referred_student_phone",
  "auth.users.email",
  "auth.users.phone",
  "auth.users.raw_user_meta_data",
  "auth.users.encrypted_password",
  "auth.users.email_change",
  "auth.users.phone_change",
  "auth.users.confirmation_token",
  "auth.users.recovery_token",
  "auth.users.email_change_token_new",
  "auth.users.email_change_token_current",
  "auth.users.phone_change_token",
  "auth.users.reauthentication_token",
  "auth.identities",
  "auth.sessions",
  "auth.mfa_factors",
  "auth.one_time_tokens",
  "user_profiles.full_name",
  "user_profiles.phone",
  "user_profiles.nationality",
  "user_profiles.privacy_erased_at",
  "student_applications.applicant_name",
  "student_applications.applicant_email",
  "student_applications.applicant_phone",
  "student_applications.applicant_nationality",
  "student_applications.applicant_notes",
  "student_applications.advisor_note",
  "student_application_status_history.visible_note",
  "student_application_internal_notes",
  "platform_account_consents.withdrawn_at",
]);
const timestamp = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validBigint(value: unknown, allowZero = false): value is string {
  return (
    typeof value === "string" &&
    (allowZero ? /^(?:0|[1-9]\d{0,18})$/ : /^[1-9]\d{0,18}$/).test(value) &&
    BigInt(value) <= 9223372036854775807n
  );
}

function validTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !timestamp.test(value)) return false;
  return Number.isFinite(Date.parse(value));
}

function nullableUuid(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && uuid.test(value));
}

function nullableResolutionCode(
  value: unknown,
): value is PrivacyResolutionCode | null {
  return value === null || resolutionCodes.has(value as PrivacyResolutionCode);
}

function validChangedFields(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= privacyChangedFields.size &&
    value.every(
      (field) => typeof field === "string" && privacyChangedFields.has(field),
    ) &&
    new Set(value).size === value.length
  );
}

function validateSummary(value: unknown): PrivacyRequestSummary {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 11 ||
    !validBigint(value["caseNumber"]) ||
    typeof value["reference"] !== "string" ||
    !/^PR-\d{8,}$/.test(value["reference"]) ||
    !requestTypes.has(value["requestType"] as PrivacyRequestType) ||
    !statuses.has(value["status"] as PrivacyRequestStatus) ||
    !validTimestamp(value["receivedAt"]) ||
    !nullableUuid(value["assignedAdminId"]) ||
    !nullableResolutionCode(value["resolutionCode"]) ||
    typeof value["identityVerified"] !== "boolean" ||
    (value["verifiedSubjectType"] !== null &&
      value["verifiedSubjectType"] !== "participant" &&
      value["verifiedSubjectType"] !== "referral") ||
    !nullableUuid(value["verifiedSubjectId"]) ||
    (value["verifiedSubjectType"] === null) !==
      (value["verifiedSubjectId"] === null) ||
    (!value["identityVerified"] && value["verifiedSubjectId"] !== null) ||
    (value["identityVerified"] &&
      value["status"] !== "archived" &&
      value["verifiedSubjectId"] === null) ||
    (value["status"] === "archived" && value["verifiedSubjectId"] !== null) ||
    !validBigint(value["revision"], true)
  )
    throw new Error("Invalid privacy request.");
  return {
    caseNumber: value["caseNumber"] as string,
    reference: value["reference"],
    requestType: value["requestType"] as PrivacyRequestType,
    status: value["status"] as PrivacyRequestStatus,
    receivedAt: value["receivedAt"],
    assignedAdminId: value["assignedAdminId"],
    resolutionCode: value["resolutionCode"] as PrivacyResolutionCode | null,
    identityVerified: value["identityVerified"],
    verifiedSubjectType: value[
      "verifiedSubjectType"
    ] as PrivacySubjectType | null,
    verifiedSubjectId: value["verifiedSubjectId"],
    revision: value["revision"],
  };
}

export function parsePrivacyRequestListQuery(value: unknown): {
  before: string | null;
  limit: number;
} | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  if (keys.some((key) => key !== "before" && key !== "limit")) return null;
  const before = value["before"] ?? null;
  const rawLimit = value["limit"] ?? "25";
  const limit =
    typeof rawLimit === "string" && /^(?:[1-9]\d?)$/.test(rawLimit)
      ? Number(rawLimit)
      : typeof rawLimit === "number" && Number.isInteger(rawLimit)
        ? rawLimit
        : NaN;
  if (
    (before !== null && !validBigint(before)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    return null;
  return { before, limit };
}

export function validatePrivacyRequestPage(
  value: unknown,
  limit: number,
): PrivacyRequestPage {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 1 ||
    !Array.isArray(value["items"]) ||
    value["items"].length > limit + 1
  )
    throw new Error("Invalid privacy request page.");
  const items = value["items"].map(validateSummary);
  if (
    items.some(
      (item, index) =>
        index > 0 &&
        BigInt(items[index - 1]!.caseNumber) <= BigInt(item.caseNumber),
    ) ||
    new Set(items.map((item) => item.caseNumber)).size !== items.length
  )
    throw new Error("Invalid privacy request order.");
  const hasMore = items.length > limit;
  const shown = items.slice(0, limit);
  return {
    items: shown,
    nextBefore:
      hasMore && shown.length > 0 ? shown[shown.length - 1]!.caseNumber : null,
  };
}

export function parsePrivacyRequestCreate(
  value: unknown,
): PrivacyRequestType | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 1 ||
    !requestTypes.has(value["requestType"] as PrivacyRequestType)
  )
    return null;
  return value["requestType"] as PrivacyRequestType;
}

export function parsePrivacyRequestUpdate(
  value: unknown,
): PrivacyRequestUpdate | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 4 ||
    !validBigint(value["expectedRevision"], true) ||
    !statuses.has(value["nextStatus"] as PrivacyRequestStatus) ||
    !nullableUuid(value["assignedAdminId"]) ||
    !nullableResolutionCode(value["resolutionCode"])
  )
    return null;
  return {
    expectedRevision: value["expectedRevision"],
    nextStatus: value["nextStatus"] as PrivacyRequestStatus,
    assignedAdminId: value["assignedAdminId"],
    resolutionCode: value["resolutionCode"] as PrivacyResolutionCode | null,
  };
}

export function parsePrivacyErasure(value: unknown): true | null {
  if (!isRecord(value) || Object.keys(value).length !== 0) return null;
  return true;
}

export function parsePrivacyIdentityVerification(value: unknown): {
  subjectType: PrivacySubjectType;
  subjectId: string;
} | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    (value["subjectType"] !== "participant" &&
      value["subjectType"] !== "referral") ||
    typeof value["subjectId"] !== "string" ||
    !uuid.test(value["subjectId"])
  )
    return null;
  return {
    subjectType: value["subjectType"],
    subjectId: value["subjectId"],
  };
}

export function validatePrivacyRequestCreateResult(value: unknown): {
  caseNumber: string;
  reference: string;
  status: "received";
  revision: "0";
} {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 4 ||
    !validBigint(value["caseNumber"]) ||
    typeof value["reference"] !== "string" ||
    !/^PR-\d{8,}$/.test(value["reference"]) ||
    value["status"] !== "received" ||
    value["revision"] !== "0"
  )
    throw new Error("Invalid privacy request creation result.");
  return {
    caseNumber: value["caseNumber"],
    reference: value["reference"],
    status: "received",
    revision: "0",
  };
}

export function validatePrivacyDataActionResult(value: unknown): {
  actionId: string;
  subjectType: PrivacySubjectType;
  changedFields: string[];
  occurredAt: string;
} {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 4 ||
    !validBigint(value["actionId"]) ||
    (value["subjectType"] !== "participant" &&
      value["subjectType"] !== "referral") ||
    !validChangedFields(value["changedFields"]) ||
    !validTimestamp(value["occurredAt"])
  )
    throw new Error("Invalid privacy data action.");
  return {
    actionId: value["actionId"] as string,
    subjectType: value["subjectType"] as PrivacySubjectType,
    changedFields: value["changedFields"] as string[],
    occurredAt: value["occurredAt"],
  };
}

export function validatePrivacyRequestHistory(value: unknown): {
  request: PrivacyRequestSummary;
  items: {
    id: string;
    eventType:
      | "created"
      | "identity_verified"
      | "updated"
      | "archived"
      | "personal_data_erased";
    previousStatus: PrivacyRequestStatus | null;
    status: PrivacyRequestStatus;
    previousAssignedAdminId: string | null;
    assignedAdminId: string | null;
    resolutionCode: PrivacyResolutionCode | null;
    actorId: string;
    occurredAt: string;
  }[];
  dataActions: {
    id: string;
    subjectType: PrivacySubjectType;
    actionType: "personal_data_anonymized";
    changedFields: string[];
    actorId: string;
    occurredAt: string;
  }[];
} {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 3 ||
    !Array.isArray(value["items"]) ||
    !Array.isArray(value["dataActions"])
  )
    throw new Error("Invalid privacy request history.");
  const request = validateSummary(value["request"]);
  const items = value["items"].map((item: unknown) => {
    if (
      !isRecord(item) ||
      Object.keys(item).length !== 9 ||
      !validBigint(item["id"]) ||
      ![
        "created",
        "identity_verified",
        "updated",
        "archived",
        "personal_data_erased",
      ].includes(item["eventType"] as string) ||
      (item["previousStatus"] !== null &&
        !statuses.has(item["previousStatus"] as PrivacyRequestStatus)) ||
      !statuses.has(item["status"] as PrivacyRequestStatus) ||
      !nullableUuid(item["previousAssignedAdminId"]) ||
      !nullableUuid(item["assignedAdminId"]) ||
      !nullableResolutionCode(item["resolutionCode"]) ||
      typeof item["actorId"] !== "string" ||
      !uuid.test(item["actorId"]) ||
      !validTimestamp(item["occurredAt"])
    )
      throw new Error("Invalid privacy request history event.");
    return {
      id: item["id"] as string,
      eventType: item["eventType"] as
        | "created"
        | "identity_verified"
        | "updated"
        | "archived"
        | "personal_data_erased",
      previousStatus: item["previousStatus"] as PrivacyRequestStatus | null,
      status: item["status"] as PrivacyRequestStatus,
      previousAssignedAdminId: item["previousAssignedAdminId"] as string | null,
      assignedAdminId: item["assignedAdminId"] as string | null,
      resolutionCode: item["resolutionCode"] as PrivacyResolutionCode | null,
      actorId: item["actorId"] as string,
      occurredAt: item["occurredAt"] as string,
    };
  });
  const dataActions = value["dataActions"].map((item: unknown) => {
    if (
      !isRecord(item) ||
      Object.keys(item).length !== 6 ||
      !validBigint(item["id"]) ||
      (item["subjectType"] !== "participant" &&
        item["subjectType"] !== "referral") ||
      item["actionType"] !== "personal_data_anonymized" ||
      !validChangedFields(item["changedFields"]) ||
      typeof item["actorId"] !== "string" ||
      !uuid.test(item["actorId"]) ||
      !validTimestamp(item["occurredAt"])
    )
      throw new Error("Invalid privacy request data action.");
    return {
      id: item["id"] as string,
      subjectType: item["subjectType"] as PrivacySubjectType,
      actionType: "personal_data_anonymized" as const,
      changedFields: item["changedFields"] as string[],
      actorId: item["actorId"] as string,
      occurredAt: item["occurredAt"] as string,
    };
  });
  if (
    items.some(
      (item, index) =>
        index > 0 && BigInt(items[index - 1]!.id) >= BigInt(item.id),
    ) ||
    dataActions.some(
      (item, index) =>
        index > 0 && BigInt(dataActions[index - 1]!.id) >= BigInt(item.id),
    ) ||
    (request.requestType !== "erasure" && dataActions.length !== 0) ||
    (request.status === "archived" && items.at(-1)?.eventType !== "archived")
  )
    throw new Error("Inconsistent privacy request history.");
  return { request, items, dataActions };
}
