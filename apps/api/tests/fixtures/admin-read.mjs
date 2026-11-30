export const actorId = "11111111-1111-4111-8111-111111111111";
export const timestamp = "2026-11-15T12:00:00.000Z";
export const reference = "FE-AAAAAAAAAAAAAAAAAAAAAAAA";
const secondReference = "FE-BBBBBBBBBBBBBBBBBBBBBBBB";
const id = (number) =>
  `22222222-2222-4222-8222-${String(number).padStart(12, "0")}`;

export const fixtures = {
  referrals: [3, 2, 1].map((number) => ({
    id: id(number),
    createdAt: timestamp,
    reference,
    status: number === 1 ? "enrolled" : "submitted",
    reviewStatus: "pending",
    reviewRevision: "0",
  })),
  duplicates: [10, 9, 1].map((number) => ({
    id: String(number),
    createdAt: timestamp,
    referralReference: reference,
    matchedReferralReference: secondReference,
    earlierSubmissionReference: secondReference,
    earlierSubmissionAt: "2026-11-15T11:59:59.999999Z",
    status: number === 1 ? "not_duplicate" : "pending",
  })),
  rewards: [3, 2, 1].map((number) => ({
    id: id(number),
    createdAt: timestamp,
    referralReference: reference,
    decision: number === 1 ? "qualified" : "pending",
    amount: 170,
    currency: "EUR",
  })),
  audit: ["10", "9", "8"].map((number) => ({
    id: number,
    occurredAt: timestamp,
    eventType: "referral.created",
    entityType: "referral",
    entityId: id(1),
    actorId,
  })),
};

export const endpoints = [
  {
    resource: "referrals",
    capability: "referrals.list.read",
    filterName: "status",
    filter: "submitted",
  },
  {
    resource: "duplicates",
    capability: "duplicates.queue.read",
    filterName: "status",
    filter: "pending",
  },
  {
    resource: "rewards",
    capability: "rewards.qualification.read",
    filterName: "decision",
    filter: "pending",
  },
  {
    resource: "audit",
    capability: "audit.history.read",
    filterName: "entityType",
    filter: "referral",
  },
];

export function mockReadService(endpoint, calls) {
  return async (context, query) => {
    calls.push({ resource: endpoint.resource, context, query });
    const timeKey = endpoint.resource === "audit" ? "occurredAt" : "createdAt";
    const rows = fixtures[endpoint.resource].filter(
      (row) =>
        (query.filter === null || row[endpoint.filterName] === query.filter) &&
        (!query.after ||
          row[timeKey] < query.after.timestamp ||
          (row[timeKey] === query.after.timestamp &&
            (endpoint.resource === "audit" || endpoint.resource === "duplicates"
              ? BigInt(row.id) < BigInt(query.after.id)
              : row.id < query.after.id))),
    );
    return { items: rows.slice(0, query.limit + 1) };
  };
}
