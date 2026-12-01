import { ADMIN_CAPABILITIES, type AdminCapability } from "../../../api/src/admin-auth";
import {
  auditRead,
  duplicateRead,
  referralRead,
  rewardRead,
  parseAdminReadQuery,
  validateAdminReadPage,
  validateAdminOverview,
  validateStudentRewardPolicy,
  validatePartnerCommissionPolicy,
  type AdminReadDefinition,
} from "../../../api/src/admin-read";
import {
  adminLabel,
  parseAdminReadSearch,
  type AdminQueueRow,
  type AdminReadFailure,
  type AdminQueueResult,
  type AdminWorkspaceData,
  type AdminPolicyResult,
  type AdminSettings,
} from "./admin-reads";

export type AdminReadTransport = (path: string, init: RequestInit) => Promise<Response>;

export async function loadAdminSettings(
  transport: AdminReadTransport,
  credential: string,
  capabilities: AdminCapability[],
): Promise<{ settings: AdminSettings; denied: boolean }> {
  async function read<T>(
    capability: AdminCapability,
    path: string,
    validate: (value: unknown) => T,
  ): Promise<{ result?: AdminPolicyResult<T>; denied: boolean }> {
    if (!capabilities.includes(capability)) return { denied: false };
    try {
      const response = await transport(path, {
        method: "GET",
        headers: { authorization: `Bearer ${credential}`, accept: "application/json" },
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok)
        return {
          result: { status: "unavailable" },
          denied: response.status === 401 || response.status === 403,
        };
      return { result: { status: "ready", data: validate(await response.json()) }, denied: false };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_settings_read_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return { result: { status: "unavailable" }, denied: false };
    }
  }
  const [student, partner] = await Promise.all([
    read(
      "settings.student_reward.read",
      "/admin/v1/settings/student-reward",
      validateStudentRewardPolicy,
    ),
    read(
      "settings.partner_commission.read",
      "/admin/v1/settings/partner-commission",
      validatePartnerCommissionPolicy,
    ),
  ]);
  return {
    settings: {
      ...(student.result ? { studentReward: student.result } : {}),
      ...(partner.result ? { partnerCommission: partner.result } : {}),
    },
    denied: student.denied || partner.denied,
  };
}

function failure(status: number): AdminReadFailure {
  if (status === 401) return "expired";
  if (status === 403) return "forbidden";
  if (status === 400) return "invalid";
  if (status === 429 || status === 503) return "unavailable";
  return "error";
}

function sessionCapabilities(value: unknown): AdminCapability[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const session = value as Record<string, unknown>;
  if (
    Object.keys(session).length !== 2 ||
    session["status"] !== "authorized" ||
    !Array.isArray(session["capabilities"])
  )
    return null;
  const capabilities: AdminCapability[] = [];
  for (const item of session["capabilities"]) {
    const known = ADMIN_CAPABILITIES.find((capability) => capability === item);
    if (!known || capabilities.includes(known)) return null;
    capabilities.push(known);
  }
  return capabilities.length ? capabilities : null;
}

export async function loadAdminSessionCapabilities(
  transport: AdminReadTransport,
  credential: string,
): Promise<
  { status: "authorized"; capabilities: AdminCapability[] } | { status: AdminReadFailure }
> {
  try {
    const response = await transport("/admin/session", {
      method: "GET",
      headers: { authorization: `Bearer ${credential}`, accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) return { status: failure(response.status) };
    const capabilities = sessionCapabilities(await response.json());
    if (!capabilities) return { status: "error" };
    return { status: "authorized", capabilities };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_session_read_failure",
        errorType: error instanceof Error ? error.name : "UnknownError",
      }),
    );
    return { status: "unavailable" };
  }
}

export async function loadAdminDashboard(
  transport: AdminReadTransport,
  credential: string,
  capabilities: AdminCapability[],
): Promise<{
  overview: NonNullable<AdminWorkspaceData["overview"]>;
  activity: AdminQueueResult;
  denied: boolean;
}> {
  const unavailable = { status: "unavailable" } as const;
  const overviewRequest = async () => {
    if (!capabilities.includes("dashboard.overview.read"))
      return { overview: unavailable, denied: false };
    try {
      const response = await transport("/admin/v1/overview", {
        method: "GET",
        headers: { authorization: `Bearer ${credential}`, accept: "application/json" },
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok)
        return {
          overview: unavailable,
          denied: response.status === 401 || response.status === 403,
        };
      return {
        overview: { status: "ready" as const, data: validateAdminOverview(await response.json()) },
        denied: false,
      };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_overview_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return { overview: unavailable, denied: false };
    }
  };
  const activityRequest = async () => {
    if (!capabilities.includes("audit.history.read")) return unavailable;
    return (
      await loadAdminRead(
        { view: "audit", filter: "", cursor: "", limit: 5 },
        transport,
        credential,
      )
    ).result;
  };
  const [overview, activity] = await Promise.all([overviewRequest(), activityRequest()]);
  return {
    overview: overview.overview,
    activity,
    denied: overview.denied || activity.status === "expired" || activity.status === "forbidden",
  };
}

// Only injected transports are used; there is deliberately no configured production API origin.
export async function loadAdminRead(
  input: unknown,
  transport: AdminReadTransport,
  credential: string,
): Promise<AdminWorkspaceData> {
  const search = parseAdminReadSearch(input);
  const base = { search, capabilities: [] as AdminCapability[] };
  if (search.invalid) return { ...base, result: { status: "invalid" } };
  const request = (path: string) =>
    transport(path, {
      method: "GET",
      headers: { authorization: `Bearer ${credential}`, accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25_000),
    });
  let capabilities: AdminCapability[] = [];
  try {
    const session = await request("/admin/session");
    if (!session.ok) return { ...base, result: { status: failure(session.status) } };
    const parsed = sessionCapabilities(await session.json());
    if (!parsed) throw new Error("Invalid admin session response.");
    capabilities = parsed;
    const definition = {
      referrals: referralRead,
      duplicates: duplicateRead,
      rewards: rewardRead,
      audit: auditRead,
    }[search.view];
    if (!capabilities.includes(definition.capability))
      return { ...base, capabilities, result: { status: "forbidden" } };
    const params = new URLSearchParams({ limit: String(search.limit), sort: "newest" });
    if (search.filter) params.set(definition.filterName, search.filter);
    if (search.cursor) params.set("cursor", search.cursor);
    const response = await request(`/admin/v1/${search.view}?${params}`);
    // Drop previous records and assignments on any denied or unavailable session/read.
    if (!response.ok) return { ...base, result: { status: failure(response.status) } };
    const raw: unknown = await response.json();

    function page<T, F extends string>(
      contract: AdminReadDefinition<T, F>,
      row: (item: T) => AdminQueueRow,
    ): AdminWorkspaceData {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        throw new Error("Invalid admin page.");
      const envelope = raw as Record<string, unknown>;
      if (
        Object.keys(envelope).length !== 2 ||
        !Object.hasOwn(envelope, "items") ||
        !Object.hasOwn(envelope, "nextCursor") ||
        !Array.isArray(envelope["items"]) ||
        envelope["items"].length > search.limit
      )
        throw new Error("Invalid admin page.");
      const query = parseAdminReadQuery(Object.fromEntries(params), contract);
      if (!query) throw new Error("Invalid admin query.");
      const validated = validateAdminReadPage({ items: envelope["items"] }, query, contract);
      const next = envelope["nextCursor"];
      if (next !== null) {
        if (typeof next !== "string" || validated.items.length !== search.limit)
          throw new Error("Invalid next cursor.");
        const nextQuery = parseAdminReadQuery(
          { ...Object.fromEntries(params), cursor: next },
          contract,
        );
        const last = validated.items.at(-1);
        if (!nextQuery?.after || !last) throw new Error("Invalid next cursor.");
        const lastPosition = contract.position(last);
        if (
          nextQuery.after.id !== lastPosition.id ||
          nextQuery.after.timestamp !== lastPosition.timestamp ||
          (query.startedAt !== null && nextQuery.startedAt !== query.startedAt)
        )
          throw new Error("Invalid next cursor boundary.");
      }
      return {
        search,
        capabilities,
        result: { status: "ready", rows: validated.items.map(row), nextCursor: next },
      };
    }

    switch (search.view) {
      case "referrals":
        return page(referralRead, (row) => ({
          id: row.id,
          title: row.reference,
          status: adminLabel(row.status),
          timestamp: row.createdAt,
          details: [
            { label: "Record ID", value: row.id },
            { label: "Admission status", value: adminLabel(row.status) },
            { label: "Referral review status", value: adminLabel(row.reviewStatus) },
          ],
          reviewStatus: row.reviewStatus,
          reviewRevision: row.reviewRevision,
        }));
      case "duplicates":
        return page(duplicateRead, (row) => ({
          id: row.id,
          title: row.referralReference,
          status: adminLabel(row.status),
          timestamp: row.createdAt,
          details: [
            { label: "Review ID", value: row.id },
            { label: "Compared with", value: row.matchedReferralReference },
            {
              label: "Earlier submission (pair only)",
              value: `${row.earlierSubmissionReference} · ${row.earlierSubmissionAt}`,
            },
          ],
        }));
      case "rewards":
        return page(rewardRead, (row) => ({
          id: row.id,
          title: row.referralReference,
          status: row.paid
            ? "Paid"
            : row.approvalStatus === "approved" || row.approvalStatus === "rejected"
              ? adminLabel(row.approvalStatus)
              : row.decision === "qualified" && row.approvalStatus === "legacy_unknown"
                ? "Eligible · Historical approval unknown"
                : row.decision === "qualified"
                  ? "Eligible"
                  : row.decision === "pending"
                    ? "Pending eligibility"
                    : "Ineligible",
          timestamp: row.createdAt,
          details: [
            { label: "Qualification ID", value: row.id },
            {
              label: "Recorded qualification amount",
              value: `${row.amount.toFixed(2)} ${row.currency}`,
            },
            { label: "Eligibility", value: adminLabel(row.decision) },
            {
              label: "Approval",
              value:
                row.approvalStatus === "legacy_unknown"
                  ? "Historical approval unknown"
                  : row.approvalStatus === undefined
                    ? "Unavailable"
                    : row.decision !== "qualified"
                      ? "Not applicable"
                      : adminLabel(row.approvalStatus),
            },
            {
              label: "Payment",
              value:
                row.paid === undefined ? "Unavailable" : row.paid ? "Recorded" : "Not recorded",
            },
          ],
        }));
      case "audit":
        return page(auditRead, (row) => ({
          id: row.id,
          title: `Event #${row.id}`,
          status: adminLabel(row.eventType),
          timestamp: row.occurredAt,
          details: [
            { label: "Entity", value: adminLabel(row.entityType) },
            { label: "Entity ID", value: row.entityId },
            ...(row.eventType === "administrator.first_bootstrap_authorized"
              ? [
                  { label: "Database approver", value: row.attribution.databaseApprover },
                  { label: "Database operator", value: row.attribution.databaseOperator },
                  { label: "Approval reference", value: row.attribution.approvalReference },
                ]
              : row.eventType === "administrator.first_bootstrapped"
                ? [
                    { label: "Database operator", value: row.attribution.databaseOperator },
                    { label: "Approval reference", value: row.attribution.approvalReference },
                  ]
                : [{ label: "Actor", value: row.actorId ?? "Automated system" }]),
          ],
        }));
    }
  } catch {
    console.error(
      JSON.stringify({ event: "admin_read_failure", category: "transport_or_contract" }),
    );
    return { ...base, result: { status: "error" } };
  }
}
