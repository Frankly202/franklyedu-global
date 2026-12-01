import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createRootRoute,
  createRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from "@tanstack/react-router";
import { createApiApp } from "../../../api/src/app";
import {
  studentRewardPolicy,
  partnerCommissionPolicy,
  referralRead,
} from "../../../api/src/admin-read";
import { AdminWorkspace } from "../components/admin/AdminWorkspace";
import { AdminOverview } from "../components/admin/AdminOverview";
import { AdminSettings } from "../components/admin/AdminSettings";
import {
  adminAreas,
  canManageProgramme,
  parseAdminReadSearch,
  type AdminArea,
} from "./admin-reads";
import {
  loadAdminDashboard,
  loadAdminSettings,
  loadAdminRead,
  type AdminReadTransport,
} from "./admin-read-client.server";
import {
  createSyntheticAdminTransport,
  syntheticAdminCapabilities,
  syntheticAdminCredential,
  syntheticAdminServices,
  syntheticAdminCursors,
} from "./admin-synthetic.server";

const areas = Object.keys(adminAreas) as AdminArea[];
const search = (view: AdminArea = "referrals") => ({
  view,
  filter: "",
  cursor: "",
  limit: 5,
  invalid: false,
});

test("enrolled and approved referral states are not registration verification evidence", () => {
  const row = {
    id: "22222222-2222-4222-8222-000000000012",
    createdAt: "2026-11-13T12:00:00.000001Z",
    reference: "FE-00000000000000000000000C",
    status: "enrolled",
    reviewStatus: "approved",
    reviewRevision: "2",
  };
  assert.equal(referralRead.isRow(row), true);
  assert.equal(referralRead.isRow({ ...row, admissionVerified: true }), false);
  assert.equal(referralRead.isRow({ ...row, registrationVerified: true }), false);
});

test("dashboard uses exact recorded payments and leaves undefined metrics unavailable", async () => {
  const dashboard = await loadAdminDashboard(
    async () => Response.json({ paidTotals: [{ currency: "EUR", amount: "9007199254740993.00" }] }),
    "proof",
    ["dashboard.overview.read"],
  );
  assert.equal(dashboard.denied, false);
  const html = renderToStaticMarkup(
    createElement(AdminOverview, {
      data: {
        search: search(),
        capabilities: [],
        result: { status: "unavailable" },
        overview: dashboard.overview,
      },
    }),
  );
  assert.ok(html.includes("€9,007,199,254,740,993.00"));
  assert.equal((html.match(/Not yet available/g) ?? []).length, 5);
  assert.ok(html.includes("Unique student identity cannot yet be verified."));
  assert.ok(html.includes("Counting rules for confirmed registrations need approval."));
  const loadingHtml = renderToStaticMarkup(
    createElement(AdminOverview, {
      data: {
        search: search(),
        capabilities: [],
        result: { status: "unavailable" },
        overview: dashboard.overview,
      },
      loading: true,
    }),
  );
  assert.ok(!loadingHtml.includes("9,007,199,254,740,993"));
  const revoked = await loadAdminDashboard(
    async () => new Response(null, { status: 403 }),
    "proof",
    ["dashboard.overview.read"],
  );
  assert.equal(revoked.denied, true);
  const malformed = await loadAdminDashboard(
    async () => Response.json({ paidTotals: [{ currency: "EUR", amount: 170 }] }),
    "proof",
    ["dashboard.overview.read"],
  );
  assert.equal(malformed.overview.status, "unavailable");
});

test("dashboard displays all core statistics when available from persisted records", async () => {
  const dashboard = await loadAdminDashboard(
    async () =>
      Response.json({
        participantAccounts: 12,
        submittedReferrals: 45,
        referralsAwaitingReview: 7,
        confirmedRegistrations: 9,
        approvedUnpaidRewards: 3,
        paidTotals: [{ currency: "EUR", amount: "510.00" }],
      }),
    "proof",
    ["dashboard.overview.read"],
  );
  assert.equal(dashboard.denied, false);
  const html = renderToStaticMarkup(
    createElement(AdminOverview, {
      data: {
        search: search(),
        capabilities: [],
        result: { status: "unavailable" },
        overview: dashboard.overview,
      },
    }),
  );
  assert.ok(html.includes("12"));
  assert.ok(html.includes("45"));
  assert.ok(html.includes("7"));
  assert.ok(html.includes("9"));
  assert.ok(html.includes("3"));
  assert.ok(html.includes("€510.00"));
  assert.equal((html.match(/Not yet available/g) ?? []).length, 0);
  assert.ok(html.includes("Registered participant accounts, excluding administrators."));
  assert.ok(html.includes("Total submitted referral records."));
  assert.ok(html.includes("Submitted referrals awaiting review."));
  assert.ok(html.includes("Manually confirmed registrations directly with universities."));
  assert.ok(html.includes("Approved rewards awaiting offline payment recording."));
});

test("local workspace messaging reflects each authorized decision capability", () => {
  const operations = [
    "settings.student_reward.manage",
    "settings.partner_commission.manage",
    "duplicates.review.record",
    "referrals.review.record",
    "admissions.verification.record",
    "rewards.qualification.decide",
  ] as const;
  assert.equal(canManageProgramme(["rewards.qualification.read"]), false);
  for (const capability of operations) {
    assert.equal(canManageProgramme([capability]), true);
    const html = renderToStaticMarkup(
      createElement(AdminOverview, {
        data: {
          search: search(),
          capabilities: [capability],
          result: { status: "unavailable" },
          source: "local-database",
        },
      }),
    );
    assert.match(html, /Authorized local decisions are enabled/);
    assert.doesNotMatch(html, /Read-only local workspace/);
  }
});

test("settings references stay separate, permission-scoped and read-only", async () => {
  const paths: string[] = [];
  const synthetic = createSyntheticAdminTransport();
  const transport: AdminReadTransport = async (path, init) => {
    paths.push(path);
    assert.equal(init.method, "GET");
    assert.equal(init.cache, "no-store");
    return synthetic(path, init);
  };
  const result = await loadAdminSettings(transport, syntheticAdminCredential, [
    "settings.student_reward.read",
  ]);
  assert.deepEqual(paths, ["/admin/v1/settings/student-reward"]);
  assert.equal(result.denied, false);
  assert.equal(result.settings.studentReward?.status, "ready");
  assert.equal(result.settings.partnerCommission, undefined);
  const settingsOnlyTransport = createSyntheticAdminTransport(["settings.student_reward.read"]);
  const settingsOnlyWorkspace = await loadAdminRead(
    search(),
    settingsOnlyTransport,
    syntheticAdminCredential,
  );
  assert.equal(settingsOnlyWorkspace.result.status, "forbidden");
  assert.deepEqual(settingsOnlyWorkspace.capabilities, ["settings.student_reward.read"]);
  assert.equal(
    (
      await loadAdminSettings(
        settingsOnlyTransport,
        syntheticAdminCredential,
        settingsOnlyWorkspace.capabilities,
      )
    ).settings.studentReward?.status,
    "ready",
  );
  const render = (
    settings: typeof result.settings,
    capabilities: typeof syntheticAdminCapabilities,
  ) =>
    renderToStaticMarkup(
      createElement(AdminSettings, {
        data: {
          search: search(),
          capabilities,
          result: { status: "ready", rows: [], nextCursor: null },
          settings,
        },
        loading: false,
      }),
    );
  const studentOnly = render(result.settings, ["settings.student_reward.read"]);
  assert.ok(studentOnly.includes("€170.00 EUR"));
  assert.ok(!studentOnly.includes("Partner / agent commission"));
  const both = await loadAdminSettings(synthetic, syntheticAdminCredential, [
    "settings.student_reward.read",
    "settings.partner_commission.read",
  ]);
  const html = render(both.settings, [
    "settings.student_reward.read",
    "settings.partner_commission.read",
  ]);
  assert.ok(html.includes("Partner / agent commission"));
  assert.ok(html.includes("Configuration pending"));
  assert.ok(html.includes("guidance, not a default or entitlement"));
  assert.ok(!html.includes("<input"));
  assert.ok(!html.includes("<button"));
  const denied = await loadAdminSettings(async () => new Response(null, { status: 403 }), "proof", [
    "settings.partner_commission.read",
  ]);
  assert.equal(denied.denied, true);
  const invalid = await loadAdminSettings(
    async () =>
      Response.json({
        kind: "partner_commission",
        status: "configuration_unavailable",
        amount: "300.00",
      }),
    "proof",
    ["settings.partner_commission.read"],
  );
  assert.deepEqual(invalid.settings.partnerCommission, { status: "unavailable" });
});

test("reward queue presents the recorded qualification amount separately from payment", async () => {
  const data = await loadAdminRead(
    search("rewards"),
    createSyntheticAdminTransport(),
    syntheticAdminCredential,
  );
  assert.equal(data.result.status, "ready");
  if (data.result.status !== "ready") throw new Error("Missing reward rows.");
  assert.deepEqual(data.result.rows[0]?.details.slice(1), [
    { label: "Recorded qualification amount", value: "170.00 EUR" },
    {
      label: "Eligibility",
      value: data.result.rows[0]?.status === "Eligible" ? "Qualified" : "Pending",
    },
    { label: "Approval", value: "Unavailable" },
    { label: "Payment", value: "Unavailable" },
  ]);
});

test("reward queue distinguishes persisted eligibility, approval, payment and unknown legacy approval", async () => {
  const cases = [
    {
      decision: "pending",
      approvalStatus: "pending",
      paid: false,
      expected: "Pending eligibility",
    },
    { decision: "ineligible", approvalStatus: "pending", paid: false, expected: "Ineligible" },
    { decision: "qualified", approvalStatus: "pending", paid: false, expected: "Eligible" },
    { decision: "qualified", approvalStatus: "approved", paid: false, expected: "Approved" },
    { decision: "qualified", approvalStatus: "rejected", paid: false, expected: "Rejected" },
    { decision: "qualified", approvalStatus: "approved", paid: true, expected: "Paid" },
    {
      decision: "qualified",
      approvalStatus: "legacy_unknown",
      paid: false,
      expected: "Eligible · Historical approval unknown",
    },
  ];
  for (const { expected, ...state } of cases) {
    const transport = createSyntheticAdminTransport();
    const data = await loadAdminRead(
      search("rewards"),
      async (path, init) => {
        const response = await transport(path, init);
        if (!path.startsWith("/admin/v1/rewards")) return response;
        const body = await response.json();
        body.items = body.items.map((row: object) => ({ ...row, ...state }));
        return Response.json(body);
      },
      syntheticAdminCredential,
    );
    assert.equal(data.result.status, "ready");
    if (data.result.status !== "ready") throw new Error("Missing reward rows.");
    assert.equal(data.result.rows[0]?.status, expected);
  }
});

test("the typed client reads all four real versioned handlers using only mocked identity/services", async () => {
  const server = createServer(
    createApiApp({
      allowedOrigins: new Set(),
      checkDatabase: async () => assert.fail("No database access is allowed."),
      resolveAdminSession: async (token) =>
        token === syntheticAdminCredential
          ? {
              actorId: "11111111-1111-4111-8111-111111111111",
              userAccessToken: "synthetic-preview-verified-user",
              capabilities: syntheticAdminCapabilities,
            }
          : null,
      verifyAccessToken: async (token) =>
        token === "synthetic-preview-verified-user" ? "11111111-1111-4111-8111-111111111111" : null,
      adminReadServices: {
        ...syntheticAdminServices,
        studentRewardPolicy: async () => studentRewardPolicy,
        partnerCommissionPolicy: async () => partnerCommissionPolicy,
      },
      adminReadCursors: syntheticAdminCursors,
      authSessionRateLimit: { limit: 1000, windowMs: 60_000 },
    }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const transport: AdminReadTransport = (path, init) =>
    fetch(`http://127.0.0.1:${address.port}${path}`, init);
  try {
    const settings = await loadAdminSettings(
      transport,
      syntheticAdminCredential,
      syntheticAdminCapabilities,
    );
    assert.equal(settings.settings.studentReward?.status, "ready");
    assert.equal(settings.settings.partnerCommission?.status, "ready");
    assert.equal(settings.denied, false);
    for (const view of areas) {
      const first = await loadAdminRead(search(view), transport, syntheticAdminCredential);
      assert.equal(first.result.status, "ready", view);
      if (first.result.status !== "ready") assert.fail("Expected a verified page.");
      assert.equal(first.result.rows.length, 5);
      const firstRows = first.result.rows;
      assert.ok(first.result.nextCursor);
      const second = await loadAdminRead(
        { ...search(view), cursor: first.result.nextCursor },
        transport,
        syntheticAdminCredential,
      );
      assert.equal(second.result.status, "ready");
      if (second.result.status !== "ready") assert.fail("Expected a second page.");
      assert.ok(
        second.result.rows.every((row) => !firstRows.some((previous) => previous.id === row.id)),
      );
      const filtered = await loadAdminRead(
        {
          ...search(view),
          filter:
            view === "audit"
              ? "participant"
              : view === "referrals"
                ? "enrolled"
                : view === "duplicates"
                  ? "not_duplicate"
                  : "qualified",
        },
        transport,
        syntheticAdminCredential,
      );
      assert.equal(filtered.result.status, "ready");
      if (filtered.result.status !== "ready") assert.fail("Expected filtered records.");
      assert.equal(filtered.result.rows.length, view === "audit" ? 0 : 4);
    }
    const participant = await loadAdminRead(search(), transport, "synthetic-participant-token");
    assert.deepEqual(participant.capabilities, []);
    assert.deepEqual(participant.result, { status: "forbidden" });
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("duplicate review pages preserve bigint IDs and microsecond timestamps through cursors", async () => {
  const ids = [
    "9223372036854775807",
    "9007199254740993",
    "9007199254740992",
    "100",
    "10",
    "9",
    "1",
  ] as const;
  const timestamps = [
    "2026-11-15T12:00:00.123999Z",
    "2026-11-15T12:00:00.123456Z",
    "2026-11-15T12:00:00.123456+00:00",
    "2026-11-15T12:00:00.123001+00",
    "2026-11-15T12:00:00.123000Z",
    "2026-11-15T12:00:00.123Z",
    "2026-11-15 12:00:00.122999+00",
  ] as const;
  const rows = ids.map((id, index) => ({
    id,
    createdAt: timestamps[index],
    referralReference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
    matchedReferralReference: "FE-BBBBBBBBBBBBBBBBBBBBBBBB",
    earlierSubmissionReference: "FE-BBBBBBBBBBBBBBBBBBBBBBBB",
    earlierSubmissionAt: timestamps[index],
    status: "pending",
  }));
  const startedAt = Math.floor(Date.now() / 1000);
  const query = { limit: 5, filter: null, after: null, startedAt, sort: "newest" } as const;
  const cursor = (id: string) => {
    const row = rows.find((item) => item.id === id);
    if (!row || !row.createdAt) throw new Error("Missing fixture row.");
    return syntheticAdminCursors.issue(
      "duplicates",
      query,
      { timestamp: row.createdAt, id },
      "11111111-1111-4111-8111-111111111111",
    );
  };
  const transport: AdminReadTransport = async (path) => {
    if (path === "/admin/session")
      return Response.json({ status: "authorized", capabilities: ["duplicates.queue.read"] });
    const position = new URL(path, "https://fixture.invalid").searchParams.get("cursor");
    if (position === null)
      return Response.json({ items: rows.slice(0, 5), nextCursor: cursor(ids[4]) });
    if (position === cursor(ids[4]))
      return Response.json({ items: rows.slice(5), nextCursor: null });
    if (position === cursor(ids[6])) return Response.json({ items: [], nextCursor: null });
    return Response.json({ error: "Unexpected cursor" }, { status: 400 });
  };
  const first = await loadAdminRead(search("duplicates"), transport, "fixture");
  assert.equal(first.result.status, "ready");
  if (first.result.status !== "ready") assert.fail("Expected duplicate records.");
  assert.deepEqual(
    first.result.rows.map((row) => row.id),
    ids.slice(0, 5),
  );
  assert.deepEqual(first.result.rows[1]?.details[0], { label: "Review ID", value: ids[1] });
  assert.deepEqual(first.result.rows[1]?.details[2], {
    label: "Earlier submission (pair only)",
    value: `FE-BBBBBBBBBBBBBBBBBBBBBBBB · ${timestamps[1]}`,
  });
  assert.deepEqual(
    first.result.rows.map((row) => row.timestamp),
    timestamps.slice(0, 5),
  );
  assert.equal(first.result.nextCursor, cursor(ids[4]));
  assert.ok(first.result.nextCursor);
  const second = await loadAdminRead(
    { ...search("duplicates"), cursor: first.result.nextCursor },
    transport,
    "fixture",
  );
  assert.equal(second.result.status, "ready");
  if (second.result.status !== "ready") assert.fail("Expected a second duplicate page.");
  assert.deepEqual(
    second.result.rows.map((row) => row.id),
    ids.slice(5),
  );
  assert.deepEqual(
    second.result.rows.map((row) => row.timestamp),
    timestamps.slice(5),
  );
  assert.equal(second.result.nextCursor, null);
  const empty = await loadAdminRead(
    { ...search("duplicates"), cursor: cursor(ids[6]) },
    transport,
    "fixture",
  );
  assert.deepEqual(empty.result, { status: "ready", rows: [], nextCursor: null });
  const rounded = await loadAdminRead(
    search("duplicates"),
    async (path, init) => {
      if (path === "/admin/session") return transport(path, init);
      const nextCursor = syntheticAdminCursors.issue(
        "duplicates",
        query,
        { timestamp: "2026-11-15T12:00:00.123Z", id: ids[4] },
        "11111111-1111-4111-8111-111111111111",
      );
      return Response.json({ items: rows.slice(0, 5), nextCursor });
    },
    "fixture",
  );
  assert.deepEqual(rounded.result, { status: "error" });
});

test("capability checks avoid forbidden reads and do not infer grants from the selected view", async () => {
  for (const view of areas) {
    const calls: string[] = [];
    const mock = createSyntheticAdminTransport([adminAreas[view].definition.capability]);
    const transport: AdminReadTransport = async (path, init) => {
      calls.push(path);
      return mock(path, init);
    };
    for (const selected of areas) {
      calls.length = 0;
      const data = await loadAdminRead(search(selected), transport, syntheticAdminCredential);
      assert.equal(data.result.status, selected === view ? "ready" : "forbidden");
      assert.equal(calls.length, selected === view ? 2 : 1);
      assert.deepEqual(data.capabilities, [adminAreas[view].definition.capability]);
    }
  }
});

test("expired, revoked, unavailable, throttled and failed reads clear records and stale assignments", async () => {
  for (const failingPath of ["/admin/session", "/admin/v1/"]) {
    for (const [status, expected] of [
      [400, "invalid"],
      [401, "expired"],
      [403, "forbidden"],
      [429, "unavailable"],
      [503, "unavailable"],
      [500, "error"],
    ] as const) {
      const mock = createSyntheticAdminTransport();
      const data = await loadAdminRead(
        search(),
        async (path, init) =>
          path.startsWith(failingPath)
            ? Response.json({ error: "synthetic-private-error" }, { status })
            : mock(path, init),
        syntheticAdminCredential,
      );
      assert.deepEqual(data.result, { status: expected });
      assert.deepEqual(data.capabilities, []);
      assert.ok(!JSON.stringify(data).includes("synthetic-private-error"));
    }
  }
});

test("invalid search, malformed response/cursor, PII and transport failures fail safely", async () => {
  for (const input of [
    { ...search(), limit: 101 },
    { ...search(), cursor: "!" },
    { ...search(), filter: "unsupported" },
    { ...search(), view: "payments" },
    { ...search(), actor: "admin" },
    { ...search(), limit: [5, 10] },
  ]) {
    assert.equal(parseAdminReadSearch(input).invalid, true);
    const data = await loadAdminRead(
      input,
      async () => assert.fail("Invalid search must not request data."),
      syntheticAdminCredential,
    );
    assert.equal(data.result.status, "invalid");
  }
  const mock = createSyntheticAdminTransport();
  for (const corrupt of [
    (body: Record<string, unknown>) => ({ ...body, studentEmail: "synthetic@example.invalid" }),
    (body: Record<string, unknown>) => ({ ...body, nextCursor: "invalid" }),
    () => ({ items: [], nextCursor: "invalid" }),
    (body: Record<string, unknown>) => ({
      ...body,
      items: [{ studentEmail: "synthetic@example.invalid" }],
    }),
  ]) {
    const data = await loadAdminRead(
      search(),
      async (path, init) => {
        const response = await mock(path, init);
        return path.startsWith("/admin/v1/")
          ? Response.json(corrupt(await response.json()))
          : response;
      },
      syntheticAdminCredential,
    );
    assert.deepEqual(data.result, { status: "error" });
    assert.deepEqual(data.capabilities, []);
  }
  const failed = await loadAdminRead(
    search(),
    async () => {
      throw new Error("synthetic-private-error");
    },
    syntheticAdminCredential,
  );
  assert.deepEqual(failed.result, { status: "error" });
});

test("requests are GET-only, no-store, bounded, and do not forward participant cookies", async () => {
  const mock = createSyntheticAdminTransport();
  const paths: string[] = [];
  const data = await loadAdminRead(
    search("audit"),
    async (path, init) => {
      paths.push(path);
      assert.equal(init.method, "GET");
      assert.equal(init.cache, "no-store");
      assert.equal(init.credentials, "omit");
      assert.equal(init.redirect, "error");
      const headers = new Headers(init.headers);
      assert.equal(headers.get("cookie"), null);
      assert.equal(headers.get("authorization"), `Bearer ${syntheticAdminCredential}`);
      return mock(path, init);
    },
    syntheticAdminCredential,
  );
  assert.equal(data.result.status, "ready");
  assert.deepEqual(paths, ["/admin/session", "/admin/v1/audit?limit=5&sort=newest"]);
  assert.ok(!JSON.stringify(data).includes(syntheticAdminCredential));
  assert.ok(!JSON.stringify(data).includes("synthetic-preview-verified-user"));
});

test("bootstrap audit summaries identify the database approver and operator", async () => {
  const base = {
    occurredAt: "2026-11-21T12:00:00.000Z",
    entityId: "22222222-2222-4222-8222-222222222222",
    actorId: null,
  };
  const rows = [
    {
      ...base,
      id: "3",
      eventType: "administrator.first_bootstrap_authorized",
      entityType: "participant",
      attribution: {
        databaseApprover: "bootstrap_approver",
        databaseOperator: "bootstrap_operator",
        approvalReference: "CHANGE-123",
      },
    },
    {
      ...base,
      id: "2",
      eventType: "administrator.first_bootstrapped",
      entityType: "participant",
      attribution: {
        databaseOperator: "bootstrap_operator",
        approvalReference: "CHANGE-123",
      },
    },
    {
      ...base,
      id: "1",
      eventType: "duplicate.flagged_automatically",
      entityType: "duplicate_review",
      entityId: "9007199254740993",
    },
  ];
  const data = await loadAdminRead(
    search("audit"),
    async (path) =>
      path === "/admin/session"
        ? Response.json({ status: "authorized", capabilities: ["audit.history.read"] })
        : Response.json({ items: rows, nextCursor: null }),
    syntheticAdminCredential,
  );
  assert.equal(data.result.status, "ready");
  if (data.result.status !== "ready") assert.fail("Expected bootstrap audit records.");
  assert.deepEqual(data.result.rows[0]?.details.slice(2), [
    { label: "Database approver", value: "bootstrap_approver" },
    { label: "Database operator", value: "bootstrap_operator" },
    { label: "Approval reference", value: "CHANGE-123" },
  ]);
  assert.deepEqual(data.result.rows[1]?.details.slice(2), [
    { label: "Database operator", value: "bootstrap_operator" },
    { label: "Approval reference", value: "CHANGE-123" },
  ]);
  assert.deepEqual(data.result.rows[2]?.details.slice(2), [
    { label: "Actor", value: "Automated system" },
  ]);
  assert.deepEqual(data.result.rows[2]?.details[1], {
    label: "Entity ID",
    value: "9007199254740993",
  });
});

test("malformed session assignments cannot expose navigation or trigger a read", async () => {
  for (const body of [
    { status: "authorized", capabilities: ["referrals.list.read", "unapproved.capability"] },
    { status: "authorized", capabilities: ["referrals.list.read", "referrals.list.read"] },
    { status: "authorized", capabilities: [] },
    {
      status: "authorized",
      capabilities: ["referrals.list.read"],
      userAccessToken: "synthetic-private",
    },
  ]) {
    let calls = 0;
    const data = await loadAdminRead(
      search(),
      async (path) => {
        calls++;
        assert.equal(path, "/admin/session");
        return Response.json(body);
      },
      syntheticAdminCredential,
    );
    assert.equal(calls, 1);
    assert.deepEqual(data.capabilities, []);
    assert.deepEqual(data.result, { status: "error" });
    assert.ok(!JSON.stringify(data).includes("synthetic-private"));
  }
});

test("the rendered workspace hides unauthorized navigation and clears queues after expiry", async () => {
  const denied = await loadAdminRead(
    search("audit"),
    createSyntheticAdminTransport(["referrals.list.read"]),
    syntheticAdminCredential,
  );
  const expired = await loadAdminRead(
    search(),
    async () => Response.json({}, { status: 401 }),
    syntheticAdminCredential,
  );
  for (const [data, title] of [
    [denied, "Access not permitted"],
    [expired, "Admin session expired"],
  ] as const) {
    const root = createRootRoute();
    const admin = createRoute({
      getParentRoute: () => root,
      path: "/admin",
      component: () =>
        createElement(AdminWorkspace, { mode: "synthetic-preview", data, loading: false }),
    });

    const router = createRouter({
      routeTree: root.addChildren([admin]),
      history: createMemoryHistory({ initialEntries: ["/admin"] }),
    });
    await router.load();
    const html = renderToStaticMarkup(createElement(RouterProvider, { router }));
    assert.ok(html.includes(title), title);
    assert.ok(!html.includes('aria-label="Audit history queue"'));
    assert.ok(!html.includes("data-admin-record"));
    const navigation = html.match(/<nav aria-label="Admin workspace"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(navigation);
    assert.ok(!navigation.includes("view=audit"));
    assert.ok(!html.includes("View read summary"));
    assert.ok(!html.includes(syntheticAdminCredential));
  }
});

test("local database records are not labelled as synthetic", async () => {
  const data = await loadAdminRead(
    search(),
    createSyntheticAdminTransport(),
    syntheticAdminCredential,
  );
  const root = createRootRoute();
  const admin = createRoute({
    getParentRoute: () => root,
    path: "/admin",
    component: () =>
      createElement(AdminWorkspace, {
        mode: "synthetic-preview",
        data: { ...data, source: "local-database" },
        loading: false,
      }),
  });
  const router = createRouter({
    routeTree: root.addChildren([admin]),
    history: createMemoryHistory({ initialEntries: ["/admin"] }),
  });
  await router.load();
  const html = renderToStaticMarkup(createElement(RouterProvider, { router }));
  assert.ok(html.includes("Local database reads"));
  assert.ok(!html.includes("Synthetic only"));
  assert.ok(!html.includes("synthetic records on this page"));
});

test("workspace boundary reflects local decision capabilities without implying production access", async () => {
  for (const capabilities of [
    ["referrals.list.read"],
    ["settings.student_reward.manage"],
    ["referrals.review.record"],
  ] as const) {
    const root = createRootRoute();
    const admin = createRoute({
      getParentRoute: () => root,
      path: "/admin",
      component: () =>
        createElement(AdminWorkspace, {
          mode: "synthetic-preview",
          data: {
            search: search(),
            capabilities: [...capabilities],
            result: { status: "unavailable" },
            source: "local-database",
          },
          loading: false,
        }),
    });
    const router = createRouter({
      routeTree: root.addChildren([admin]),
      history: createMemoryHistory({ initialEntries: ["/admin"] }),
    });
    await router.load();
    const html = renderToStaticMarkup(createElement(RouterProvider, { router }));
    if (canManageProgramme(capabilities)) {
      assert.match(html, /Authorized local actions depend on your permissions/);
      assert.doesNotMatch(html, /all write operations remain disabled/);
    } else {
      assert.match(html, /all write operations remain disabled/);
    }
    assert.match(html, /No production operations/);
  }
});

test("production workspace source renders live workspace copy and hides staging/local disclaimers", async () => {
  const root = createRootRoute();
  const admin = createRoute({
    getParentRoute: () => root,
    path: "/admin",
    component: () =>
      createElement(AdminWorkspace, {
        mode: "production",
        data: {
          search: search(),
          capabilities: ["referrals.list.read", "referrals.review.record"],
          result: { status: "unavailable" },
          source: "production-database",
        },
        loading: false,
      }),
  });
  const router = createRouter({
    routeTree: root.addChildren([admin]),
    history: createMemoryHistory({ initialEntries: ["/admin"] }),
  });
  await router.load();
  const html = renderToStaticMarkup(createElement(RouterProvider, { router }));
  assert.ok(html.includes("Live workspace"));
  assert.ok(html.includes("Administrator workspace is active."));
  assert.ok(html.includes("Authorized administrator decisions are enabled"));
  assert.doesNotMatch(html, /Local database/);
  assert.doesNotMatch(html, /Staging preview/);
  assert.doesNotMatch(html, /No production operations/);
});
