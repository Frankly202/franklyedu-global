import type { AdminAuthorizationContext } from "./admin-auth.js";

export const manualVerificationTypes = [
  "admission",
  "successful_registration",
] as const;
export type ManualVerificationType = (typeof manualVerificationTypes)[number];
export type ManualVerificationStatus = "unconfirmed" | "confirmed";

export interface ManualVerificationState {
  status: ManualVerificationStatus;
  confirmedBy: string | null;
  confirmedAt: string | null;
}

export interface ManualVerificationHistoryItem {
  id: string;
  type: ManualVerificationType;
  actorId: string;
  confirmedAt: string;
}

export interface ManualVerificationHistory {
  admission: ManualVerificationState;
  successfulRegistration: ManualVerificationState;
  items: ManualVerificationHistoryItem[];
}

export interface AdminAdmissionVerificationOperations {
  history(
    context: AdminAuthorizationContext,
    referralId: string,
  ): Promise<unknown>;
  confirm(
    context: AdminAuthorizationContext,
    referralId: string,
    type: ManualVerificationType,
  ): Promise<void>;
}

export class AdmissionVerificationDenied extends Error {}
export class AdmissionVerificationConflict extends Error {}
export class AdmissionVerificationInvalid extends Error {}

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timestamp = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/;

function isVerificationType(value: unknown): value is ManualVerificationType {
  return (
    typeof value === "string" &&
    manualVerificationTypes.some((type) => type === value)
  );
}

function parseState(value: unknown): ManualVerificationState {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid manual verification state.");
  const state = value as Record<string, unknown>;
  if (
    Object.keys(state).length !== 3 ||
    !Object.hasOwn(state, "status") ||
    !Object.hasOwn(state, "confirmedBy") ||
    !Object.hasOwn(state, "confirmedAt") ||
    (state["status"] !== "unconfirmed" && state["status"] !== "confirmed")
  )
    throw new Error("Invalid manual verification state.");
  const isConfirmed = state["status"] === "confirmed";
  if (isConfirmed) {
    if (
      typeof state["confirmedBy"] !== "string" ||
      !uuid.test(state["confirmedBy"]) ||
      typeof state["confirmedAt"] !== "string" ||
      !timestamp.test(state["confirmedAt"])
    )
      throw new Error("Invalid manual verification state.");
    return {
      status: "confirmed",
      confirmedBy: state["confirmedBy"],
      confirmedAt: state["confirmedAt"],
    };
  }
  if (state["confirmedBy"] !== null || state["confirmedAt"] !== null)
    throw new Error("Invalid manual verification state.");
  return { status: "unconfirmed", confirmedBy: null, confirmedAt: null };
}

export function parseManualVerificationConfirmation(
  value: unknown,
): ManualVerificationType | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1
  )
    return null;
  const type = (value as Record<string, unknown>)["type"];
  return isVerificationType(type) ? type : null;
}

export function validateManualVerificationHistory(
  value: unknown,
): ManualVerificationHistory {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid manual verification history.");
  const history = value as Record<string, unknown>;
  if (
    Object.keys(history).length !== 3 ||
    !Object.hasOwn(history, "admission") ||
    !Object.hasOwn(history, "successfulRegistration") ||
    !Object.hasOwn(history, "items") ||
    !Array.isArray(history["items"]) ||
    history["items"].length > 2
  )
    throw new Error("Invalid manual verification history.");
  const admission = parseState(history["admission"]);
  const successfulRegistration = parseState(history["successfulRegistration"]);
  const items = history["items"].map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("Invalid manual verification event.");
    const row = item as Record<string, unknown>;
    if (
      Object.keys(row).length !== 4 ||
      !["id", "type", "actorId", "confirmedAt"].every((key) =>
        Object.hasOwn(row, key),
      ) ||
      typeof row["id"] !== "string" ||
      !/^[1-9]\d{0,18}$/.test(row["id"]) ||
      BigInt(row["id"]) > 9223372036854775807n ||
      !isVerificationType(row["type"]) ||
      typeof row["actorId"] !== "string" ||
      !uuid.test(row["actorId"]) ||
      typeof row["confirmedAt"] !== "string" ||
      !timestamp.test(row["confirmedAt"])
    )
      throw new Error("Invalid manual verification event.");
    return {
      id: row["id"],
      type: row["type"],
      actorId: row["actorId"],
      confirmedAt: row["confirmedAt"],
    };
  });
  if (
    items.some(
      (item, index) =>
        index > 0 && BigInt(items[index - 1]!.id) >= BigInt(item.id),
    )
  )
    throw new Error("Inconsistent manual verification history.");

  const stateByType: Record<ManualVerificationType, ManualVerificationState> = {
    admission,
    successful_registration: successfulRegistration,
  };
  if (
    items.length !==
      Number(admission.status === "confirmed") +
        Number(successfulRegistration.status === "confirmed") ||
    manualVerificationTypes.some((type) => {
      const state = stateByType[type];
      const events = items.filter((item) => item.type === type);
      return (
        events.length !== Number(state.status === "confirmed") ||
        (state.status === "confirmed" &&
          (events[0]!.actorId !== state.confirmedBy ||
            events[0]!.confirmedAt !== state.confirmedAt))
      );
    })
  )
    throw new Error("Inconsistent manual verification history.");
  return { admission, successfulRegistration, items };
}
