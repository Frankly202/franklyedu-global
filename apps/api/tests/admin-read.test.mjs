import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createApiApp } from "../dist/src/app.js";
import { createAdminReadCursorService } from "../dist/src/admin-read-cursor.js";
import {
  compareAdminReadPositions,
  rewardRead,
} from "../dist/src/admin-read.js";
import { SettingsConflict } from "../dist/src/admin-settings.js";
import {
  actorId,
  endpoints,
  fixtures,
  mockReadService,
  timestamp,
} from "./fixtures/admin-read.mjs";

const origin = "https://approved.example.invalid";
const headers = { authorization: "Bearer synthetic-admin-session" };
const allCapabilities = endpoints.map((endpoint) => endpoint.capability);
const makeContext = (capabilities = allCapabilities) => ({
  actorId,
  userAccessToken: "synthetic-verified-user-jwt",
  capabilities,
});

test("reward reads reject inconsistent approval or payment states without inferring legacy approval", () => {
  const row = fixtures.rewards[0];
  assert.equal(
    rewardRead.isRow({ ...row, approvalStatus: "legacy_unknown", paid: false }),
    true,
  );
  assert.equal(
    rewardRead.isRow({
      ...row,
      decision: "qualified",
      approvalStatus: "legacy_unknown",
      paid: true,
    }),
    true,
  );
  assert.equal(
    rewardRead.isRow({
      ...row,
      decision: "qualified",
      approvalStatus: "approved",
      paid: true,
    }),
    true,
  );
  assert.equal(
    rewardRead.isRow({
      ...row,
      decision: "pending",
      approvalStatus: "approved",
      paid: false,
    }),
    false,
  );
  assert.equal(
    rewardRead.isRow({
      ...row,
      decision: "qualified",
      approvalStatus: "rejected",
      paid: true,
    }),
    false,
  );
  assert.equal(rewardRead.isRow({ ...row, approvalStatus: "approved" }), false);
});

const cursors = createAdminReadCursorService({
  ADMIN_SESSION_PROOF_SECRET: "ab".repeat(32),
});
const encodeCursor = (resource, filter, row, limit = 25) =>
  cursors.issue(
    resource,
    { limit, filter, after: null, startedAt: null, sort: "newest" },
    { timestamp: row.createdAt ?? row.occurredAt, id: row.id },
    actorId,
  );

async function withServer(overrides, run) {
  const calls = [];
  const server = createServer(
    createApiApp({
      allowedOrigins: new Set([origin]),
      checkDatabase: async () =>
        assert.fail("Read tests must not access a database."),
      verifyAccessToken: async (token) =>
        token === "synthetic-verified-user-jwt" ? actorId : null,
      resolveAdminSession: async (token) =>
        token === "synthetic-admin-session" ? makeContext() : null,
      adminReadServices: Object.fromEntries(
        endpoints.map((endpoint) => [
          endpoint.resource,
          mockReadService(endpoint, calls),
        ]),
      ),
      adminReadCursors: cursors,
      authSessionRateLimit: { limit: 1000, windowMs: 60_000 },
      ...overrides,
    }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    await run(`http://127.0.0.1:${address.port}/admin/v1`, calls);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("overview requires its capability and validates minimized exact payment totals", async () => {
  let capabilities = ["dashboard.overview.read"];
  let value = {
    paidTotals: [{ currency: "EUR", amount: "9007199254740993.00" }],
  };
  await withServer(
    {
      resolveAdminSession: async () => makeContext(capabilities),
      adminReadServices: { overview: async () => value },
    },
    async (base) => {
      assert.equal((await fetch(`${base}/overview`)).status, 401);
      const response = await fetch(`${base}/overview`, { headers });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(await response.json(), value);
      assert.equal(
        (await fetch(`${base}/overview?x=1`, { headers })).status,
        400,
      );
      capabilities = ["referrals.list.read"];
      assert.equal((await fetch(`${base}/overview`, { headers })).status, 403);
      capabilities = ["dashboard.overview.read"];
      value = {
        paidTotals: [
          { currency: "EUR", amount: "170.00", internalReference: "hidden" },
        ],
      };
      assert.equal((await fetch(`${base}/overview`, { headers })).status, 503);
      value = {
        paidTotals: [
          { currency: "EUR", amount: "170.00" },
          { currency: "EUR", amount: "1.00" },
        ],
      };
      assert.equal((await fetch(`${base}/overview`, { headers })).status, 503);
    },
  );
});

test("overview accepts full core dashboard statistics and rejects invalid counts", async () => {
  const capabilities = ["dashboard.overview.read"];
  const fullOverview = {
    participantAccounts: 15,
    submittedReferrals: 120,
    referralsAwaitingReview: 8,
    confirmedRegistrations: 10,
    approvedUnpaidRewards: 2,
    paidTotals: [{ currency: "EUR", amount: "340.00" }],
  };
  let value = fullOverview;
  await withServer(
    {
      resolveAdminSession: async () => makeContext(capabilities),
      adminReadServices: { overview: async () => value },
    },
    async (base) => {
      const response = await fetch(`${base}/overview`, { headers });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), fullOverview);

      // Negative count fails
      value = { ...fullOverview, participantAccounts: -1 };
      assert.equal((await fetch(`${base}/overview`, { headers })).status, 503);

      // Float count fails
      value = { ...fullOverview, submittedReferrals: 3.14 };
      assert.equal((await fetch(`${base}/overview`, { headers })).status, 503);

      // Non-number count fails
      value = { ...fullOverview, referralsAwaitingReview: "8" };
      assert.equal((await fetch(`${base}/overview`, { headers })).status, 503);

      // Unexpected key fails
      value = { ...fullOverview, extraneous: 123 };
      assert.equal((await fetch(`${base}/overview`, { headers })).status, 503);
    },
  );
});

test("settings reads require separate capabilities and reject malformed data", async () => {
  let capabilities = ["settings.student_reward.read"];
  let student = {
    kind: "student_reward",
    amount: "170.00",
    currency: "EUR",
    revision: "1",
  };
  let partner = {
    kind: "partner_commission",
    amount: null,
    currency: null,
    revision: "1",
  };
  await withServer(
    {
      resolveAdminSession: async (token) =>
        token === "synthetic-admin-session" ? makeContext(capabilities) : null,
      adminReadServices: {
        studentRewardPolicy: async () => student,
        partnerCommissionPolicy: async () => partner,
      },
    },
    async (base) => {
      const studentUrl = `${base}/settings/student-reward`;
      const partnerUrl = `${base}/settings/partner-commission`;
      assert.equal((await fetch(studentUrl)).status, 401);
      assert.equal(
        (
          await fetch(studentUrl, {
            headers: { authorization: "Bearer participant" },
          })
        ).status,
        403,
      );
      const response = await fetch(studentUrl, { headers });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(await response.json(), student);
      assert.equal((await fetch(partnerUrl, { headers })).status, 403);
      assert.equal(
        (await fetch(`${studentUrl}?amount=999`, { headers })).status,
        400,
      );
      for (const url of [studentUrl, partnerUrl])
        for (const method of ["POST", "PATCH", "DELETE"])
          assert.equal((await fetch(url, { method, headers })).status, 404);
      assert.equal(
        (await fetch(studentUrl, { method: "PUT", headers })).status,
        403,
      );
      capabilities = ["settings.partner_commission.read"];
      assert.equal((await fetch(studentUrl, { headers })).status, 403);
      assert.deepEqual(await (await fetch(partnerUrl, { headers })).json(), {
        kind: "partner_commission",
        amount: null,
        currency: null,
        revision: "1",
      });
      partner = { ...partner, amount: "300.00" };
      assert.equal((await fetch(partnerUrl, { headers })).status, 503);
      capabilities = ["settings.student_reward.read"];
      student = { ...student, amount: "999.999" };
      assert.equal((await fetch(studentUrl, { headers })).status, 503);
      capabilities = ["referrals.list.read"];
      assert.equal((await fetch(studentUrl, { headers })).status, 403);
    },
  );
});

test("settings writes require their own capability, valid approval and concurrency revision", async () => {
  let capabilities = ["settings.student_reward.manage"];
  let conflict = false;
  const calls = [];
  const input = {
    amount: "200.00",
    currency: "EUR",
    revision: "1",
    approvalReference: "approval-1",
  };
  await withServer(
    {
      resolveAdminSession: async (token) =>
        token === "synthetic-admin-session" ? makeContext(capabilities) : null,
      adminSettingsUpdate: async (context, kind, value) => {
        calls.push({ context, kind, value });
        if (conflict) throw new SettingsConflict("conflict");
        return {
          kind,
          amount: value.amount,
          currency: value.currency,
          revision: "2",
        };
      },
    },
    async (base) => {
      const url = `${base}/settings/student-reward`;
      const put = (body, extra = headers) =>
        fetch(url, {
          method: "PUT",
          headers: { ...extra, "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      assert.equal((await put(input, {})).status, 401);
      assert.equal(
        (await put(input, { authorization: "Bearer participant" })).status,
        403,
      );
      for (const invalid of [
        { ...input, amount: "0.00" },
        { ...input, amount: "1.001" },
        { ...input, amount: "10000.00" },
        { ...input, currency: "GBP" },
        { ...input, revision: "0" },
        { ...input, revision: "9223372036854775808" },
        { ...input, approvalReference: "" },
        { ...input, approvalReference: "private details" },
        { ...input, actorId },
      ])
        assert.equal((await put(invalid)).status, 400);
      assert.equal(calls.length, 0);
      const response = await put(input);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        kind: "student_reward",
        amount: "200.00",
        currency: "EUR",
        revision: "2",
      });
      assert.deepEqual(calls[0], {
        context: makeContext(capabilities),
        kind: "student_reward",
        value: input,
      });
      conflict = true;
      assert.equal((await put(input)).status, 409);
      capabilities = ["settings.student_reward.read"];
      assert.equal((await put(input)).status, 403);
      capabilities = ["settings.partner_commission.manage"];
      assert.equal((await put(input)).status, 403);
    },
  );
  await withServer(
    {
      resolveAdminSession: async () =>
        makeContext(["settings.student_reward.manage"]),
    },
    async (base) => {
      const response = await fetch(`${base}/settings/student-reward`, {
        method: "PUT",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      assert.equal(response.status, 503);
    },
  );
});

for (const endpoint of endpoints) {
  const { resource, capability, filterName, filter } = endpoint;

  test(`${resource}: positive read preserves verified actor and exact minimized response`, async () => {
    await withServer({}, async (base, calls) => {
      const response = await fetch(`${base}/${resource}`, {
        headers: {
          ...headers,
          "x-user-id": "attacker",
          "x-admin-capabilities": "administrators.access.manage",
        },
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.ok(response.headers.get("x-request-id"));
      assert.deepEqual(await response.json(), {
        items: fixtures[resource],
        nextCursor: null,
      });
      assert.deepEqual(calls, [
        {
          resource,
          context: makeContext(),
          query: {
            limit: 25,
            after: null,
            startedAt: null,
            filter: null,
            sort: "newest",
          },
        },
      ]);
    });
  });

  test(`${resource}: anonymous, participant, dual-role participant, expired and revoked sessions fail closed`, async () => {
    await withServer({}, async (base, calls) => {
      for (const token of [
        null,
        "participant-session",
        "dual-participant-session",
        "expired-admin",
        "revoked-admin",
      ]) {
        const response = await fetch(`${base}/${resource}`, {
          headers: token
            ? {
                authorization: `Bearer ${token}`,
                "x-admin-capabilities": capability,
              }
            : { cookie: "franklyedu-admin-auth=forged" },
        });
        assert.equal(response.status, token ? 403 : 401);
        assert.equal(response.headers.get("cache-control"), "no-store");
      }
      assert.deepEqual(calls, []);
    });
    await withServer(
      { resolveAdminSession: undefined },
      async (base, calls) => {
        const response = await fetch(`${base}/${resource}`, { headers });
        assert.equal(response.status, 503);
        assert.deepEqual(calls, []);
      },
    );
  });

  test(`${resource}: capability matrix denies all other read permissions and rechecks revocation`, async () => {
    let capabilities = [capability];
    await withServer(
      { resolveAdminSession: async () => makeContext(capabilities) },
      async (base, calls) => {
        assert.equal(
          (await fetch(`${base}/${resource}`, { headers })).status,
          200,
        );
        for (const other of allCapabilities.filter(
          (entry) => entry !== capability,
        )) {
          capabilities = [other];
          assert.equal(
            (await fetch(`${base}/${resource}`, { headers })).status,
            403,
          );
        }
        capabilities = [];
        assert.equal(
          (await fetch(`${base}/${resource}`, { headers })).status,
          403,
        );
        assert.equal(calls.length, 1);
      },
    );
  });

  test(`${resource}: bounded keyset pagination has stable tie sorting and no duplicates`, async () => {
    await withServer({}, async (base, calls) => {
      let cursor = null;
      const received = [];
      for (let page = 0; page < 3; page++) {
        const response = await fetch(
          `${base}/${resource}?limit=1${cursor ? `&cursor=${cursor}` : ""}`,
          { headers },
        );
        assert.equal(response.status, 200);
        const body = await response.json();
        assert.equal(body.items.length, 1);
        received.push(body.items[0].id);
        cursor = body.nextCursor;
        assert.equal(typeof cursor, page < 2 ? "string" : "object");
      }
      assert.equal(cursor, null);
      assert.deepEqual(
        received,
        fixtures[resource].map((row) => row.id),
      );
      assert.ok(calls.every((call) => call.query.limit === 1));
      assert.deepEqual(calls[1].query.after, {
        timestamp,
        id: fixtures[resource][0].id,
      });
      const maximum = await fetch(`${base}/${resource}?limit=100`, { headers });
      assert.equal(maximum.status, 200);
      assert.equal(calls.at(-1).query.limit, 100);
    });
  });

  test(`${resource}: filters are explicit, applied before pagination, and bound to cursors`, async () => {
    await withServer({}, async (base, calls) => {
      const response = await fetch(
        `${base}/${resource}?${filterName}=${filter}&limit=1&sort=newest`,
        { headers },
      );
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.ok(body.items.every((row) => row[filterName] === filter));
      assert.equal(calls[0].query.filter, filter);
      assert.ok(body.nextCursor);
      const mismatched = await fetch(
        `${base}/${resource}?cursor=${body.nextCursor}`,
        { headers },
      );
      assert.equal(mismatched.status, 400);
      const next = await fetch(
        `${base}/${resource}?${filterName}=${filter}&limit=1&cursor=${body.nextCursor}`,
        { headers },
      );
      assert.equal(next.status, 200);
      const other = endpoints.find((entry) => entry.resource !== resource);
      assert.equal(
        (
          await fetch(`${base}/${other.resource}?cursor=${body.nextCursor}`, {
            headers,
          })
        ).status,
        400,
      );
    });
  });

  test(`${resource}: malformed, duplicate, unbounded and unknown query fields are rejected`, async () => {
    await withServer({}, async (base, calls) => {
      for (const query of [
        "limit=0",
        "limit=-1",
        "limit=101",
        "limit=1.5",
        "limit=01",
        "limit=1e2",
        "limit=1&limit=2",
        "limit[]=1",
        "limit=",
        "sort=oldest",
        "cursor=bad",
        `cursor=${"x".repeat(513)}`,
        `${filterName}=unsupported`,
        `${filterName}=${filter}&${filterName}=${filter}`,
        "actorId=attacker",
        "role=admin",
        "offset=100",
        "email=synthetic%40example.invalid",
      ]) {
        const response = await fetch(`${base}/${resource}?${query}`, {
          headers,
        });

        assert.equal(response.status, 400, query);
        assert.equal(response.headers.get("cache-control"), "no-store");
      }
      assert.deepEqual(calls, []);
    });
  });

  test(`${resource}: services cannot ignore the cursor boundary or filter`, async () => {
    const row = fixtures[resource][0];
    await withServer(
      { adminReadServices: { [resource]: async () => ({ items: [row] }) } },
      async (base) => {
        const cursor = encodeCursor(resource, null, row);
        const replayed = await fetch(`${base}/${resource}?cursor=${cursor}`, {
          headers,
        });
        assert.equal(replayed.status, 503);
        const alternative = {
          referrals: "enrolled",
          duplicates: "not_duplicate",
          rewards: "qualified",
          audit: "participant",
        }[resource];
        const wrongFilter = await fetch(
          `${base}/${resource}?${filterName}=${alternative}`,
          { headers },
        );
        assert.equal(wrongFilter.status, 503);
      },
    );
  });

  test(`${resource}: invalid service data cannot leak PII, tokens or arbitrary fields`, async () => {
    let result;
    await withServer(
      { adminReadServices: { [resource]: async () => result } },
      async (base) => {
        const row = fixtures[resource][0];
        for (const invalid of [
          null,
          { items: [], token: "synthetic-private" },
          {
            items: [
              { ...row, studentEmail: "synthetic-private@example.invalid" },
            ],
          },
          { items: [{ ...row, id: "invalid" }] },
          { items: [row, row] },
          { items: [fixtures[resource][1], row] },
          { items: [row, fixtures[resource][1], fixtures[resource][2]] },
        ]) {
          result = invalid;
          const response = await fetch(`${base}/${resource}?limit=1`, {
            headers,
          });
          assert.equal(response.status, 503);
          assert.deepEqual(await response.json(), {
            error: "Administrator read service is unavailable.",
          });
        }
        result = { items: [] };
        assert.deepEqual(
          await (await fetch(`${base}/${resource}`, { headers })).json(),
          {
            items: [],
            nextCursor: null,
          },
        );
      },
    );
  });
}

test("descending timestamps take precedence over ID tie breakers", async () => {
  const rows = [
    { ...fixtures.referrals[2], createdAt: "2026-11-15T12:00:01.000Z" },
    fixtures.referrals[0],
  ];
  await withServer(
    { adminReadServices: { referrals: async () => ({ items: rows }) } },
    async (base) => {
      const response = await fetch(`${base}/referrals`, { headers });
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).items, rows);
    },
  );
});

for (const { resource } of endpoints) {
  test(`${resource}: microsecond cursors preserve exact timestamps and stable tie ordering`, async () => {
    const timeKey = resource === "audit" ? "occurredAt" : "createdAt";
    const times = [
      "2026-11-15T12:00:00.123457Z",
      "2026-11-15T12:00:00.123456+00:00",
      "2026-11-15 12:00:00.123456+00",
      "2026-11-15T12:00:00.123Z",
      "2026-11-15T12:00:00.123000Z",
      "2026-11-15T12:00:00.122999Z",
    ];
    const numericIds = [
      "1",
      "9007199254740993",
      "9007199254740992",
      "10",
      "9",
      "2",
    ];
    const uuidIds = [1, 6, 5, 4, 3, 2].map(
      (id) => `22222222-2222-4222-8222-${String(id).padStart(12, "0")}`,
    );
    const rows = times.map((value, index) => ({
      ...fixtures[resource][0],
      id:
        resource === "duplicates" || resource === "audit"
          ? numericIds[index]
          : uuidIds[index],
      [timeKey]: value,
    }));
    await withServer(
      {
        adminReadServices: {
          [resource]: async (_context, query) => {
            const index = query.after
              ? rows.findIndex(
                  (row) =>
                    row.id === query.after.id &&
                    row[timeKey] === query.after.timestamp,
                )
              : -1;
            if (query.after && index < 0)
              throw new Error("Unexpected cursor boundary");
            return {
              items: rows.slice(index + 1, index + 1 + query.limit + 1),
            };
          },
        },
      },
      async (base) => {
        let cursor = null;
        const received = [];
        do {
          const response = await fetch(
            `${base}/${resource}?limit=2${cursor ? `&cursor=${cursor}` : ""}`,
            { headers },
          );
          assert.equal(response.status, 200);
          const page = await response.json();
          received.push(...page.items);
          if (page.nextCursor) {
            const boundary = JSON.parse(
              Buffer.from(page.nextCursor, "base64url").toString("utf8"),
            );
            assert.equal(boundary.timestamp, page.items.at(-1)[timeKey]);
            assert.equal(boundary.id, page.items.at(-1).id);
          }
          cursor = page.nextCursor;
        } while (cursor);
        assert.deepEqual(received, rows);
        const emptyCursor = encodeCursor(resource, null, rows.at(-1));
        const empty = await fetch(`${base}/${resource}?cursor=${emptyCursor}`, {
          headers,
        });
        assert.deepEqual(await empty.json(), { items: [], nextCursor: null });
      },
    );
  });
}

test("timestamp rows and cursors reject malformed or lossy values", async () => {
  let row = fixtures.duplicates[0];
  await withServer(
    { adminReadServices: { duplicates: async () => ({ items: [row] }) } },
    async (base) => {
      for (const createdAt of [
        "2026-11-15T12:00:00.1234567Z",
        "2026-11-15T12:00:00.123456+01:00",
        "2026-11-15T12:00:00.123456",
        "2026-02-29T12:00:00Z",
        "1900-02-29T12:00:00Z",
        "2026-04-31T12:00:00Z",
        "0000-01-01T00:00:00Z",
        "2026-13-01T00:00:00Z",
        "2026-01-01T24:00:00Z",
        "2026-01-01T23:60:00Z",
        "2026-01-01T23:59:60Z",
        123,
      ]) {
        row = { ...fixtures.duplicates[0], createdAt };
        assert.equal(
          (await fetch(`${base}/duplicates`, { headers })).status,
          503,
        );
        const cursor = encodeCursor("duplicates", null, row);
        assert.equal(
          (await fetch(`${base}/duplicates?cursor=${cursor}`, { headers }))
            .status,
          400,
        );
      }
      for (const createdAt of [
        "2000-02-29T23:59:59.999999Z",
        "0001-01-01T00:00:00Z",
        "9999-12-31 23:59:59.1+00",
      ]) {
        row = { ...fixtures.duplicates[0], createdAt };
        const response = await fetch(`${base}/duplicates`, { headers });
        assert.equal(response.status, 200);
        assert.equal((await response.json()).items[0].createdAt, createdAt);
      }
      for (const invalid of [
        { earlierSubmissionReference: "FE-CCCCCCCCCCCCCCCCCCCCCCCC" },
        { earlierSubmissionAt: "2026-01-01T00:00:00.123456+01:00" },
      ]) {
        row = { ...fixtures.duplicates[0], ...invalid };
        assert.equal(
          (await fetch(`${base}/duplicates`, { headers })).status,
          503,
        );
      }
    },
  );
});

test("equivalent UTC spellings share one tie boundary", async () => {
  let row = {
    ...fixtures.duplicates[0],
    id: "10",
    createdAt: "2026-11-15T12:00:00.123Z",
  };
  await withServer(
    { adminReadServices: { duplicates: async () => ({ items: [row] }) } },
    async (base) => {
      for (const [id, status] of [
        ["10", 503],
        ["9", 503],
        ["11", 200],
      ]) {
        const cursor = encodeCursor("duplicates", null, {
          ...row,
          id,
          createdAt: "2026-11-15 12:00:00.123000+00",
        });
        assert.equal(
          (await fetch(`${base}/duplicates?cursor=${cursor}`, { headers }))
            .status,
          status,
        );
      }
      row = { ...row, createdAt: "2026-11-15T12:00:00Z" };
      const cursor = encodeCursor("duplicates", null, {
        ...row,
        createdAt: "2026-11-15T12:00:00.000000+00:00",
      });
      assert.equal(
        (await fetch(`${base}/duplicates?cursor=${cursor}`, { headers }))
          .status,
        503,
      );
    },
  );
});

test("duplicate review bigint IDs retain exact numeric order and cursor boundaries", async () => {
  const ids = [
    "9223372036854775807",
    "9007199254740993",
    "9007199254740992",
    "10",
    "9",
    "1",
    "0",
    "-1",
    "-9223372036854775808",
  ];
  const rows = ids.map((id) => ({ ...fixtures.duplicates[0], id }));
  await withServer(
    {
      adminReadServices: {
        duplicates: async (_context, query) => ({
          items: rows
            .filter(
              (row) =>
                !query.after ||
                row.createdAt < query.after.timestamp ||
                (row.createdAt === query.after.timestamp &&
                  BigInt(row.id) < BigInt(query.after.id)),
            )
            .slice(0, query.limit + 1),
        }),
      },
    },
    async (base) => {
      let cursor = null;
      const received = [];
      do {
        const response = await fetch(
          `${base}/duplicates?limit=2${cursor ? `&cursor=${cursor}` : ""}`,
          { headers },
        );
        assert.equal(response.status, 200);
        const page = await response.json();
        received.push(...page.items.map((row) => row.id));
        if (page.nextCursor) {
          const boundary = JSON.parse(
            Buffer.from(page.nextCursor, "base64url").toString("utf8"),
          );
          assert.equal(boundary.id, page.items.at(-1).id);
        }
        cursor = page.nextCursor;
      } while (cursor);
      assert.deepEqual(received, ids);
      const afterLast = encodeCursor("duplicates", null, rows.at(-1), 2);
      const empty = await fetch(
        `${base}/duplicates?limit=2&cursor=${afterLast}`,
        { headers },
      );
      assert.deepEqual(await empty.json(), { items: [], nextCursor: null });
    },
  );
});

test("duplicate review rejects imprecise, noncanonical, out-of-range and repeated IDs", async () => {
  const row = fixtures.duplicates[0];
  let items = [row];
  await withServer(
    { adminReadServices: { duplicates: async () => ({ items }) } },
    async (base) => {
      for (const id of [
        9007199254740992,
        "01",
        "-0",
        "+1",
        "1.0",
        "9223372036854775808",
        "-9223372036854775809",
        "22222222-2222-4222-8222-222222222222",
      ]) {
        items = [{ ...row, id }];
        assert.equal(
          (await fetch(`${base}/duplicates`, { headers })).status,
          503,
          String(id),
        );
        const cursor = encodeCursor("duplicates", null, { ...row, id });
        assert.equal(
          (await fetch(`${base}/duplicates?cursor=${cursor}`, { headers }))
            .status,
          400,
          String(id),
        );
      }
      for (const invalid of [
        [row, row],
        [row, { ...row, createdAt: "2026-11-15T11:59:59.000Z" }],
        [{ ...row, id: "9" }, row],
      ]) {
        items = invalid;
        assert.equal(
          (await fetch(`${base}/duplicates`, { headers })).status,
          503,
        );
      }
      items = [
        { ...row, id: "1", createdAt: "2026-11-15T12:00:01.000Z" },
        { ...row, id: "9223372036854775807" },
      ];
      const result = await fetch(`${base}/duplicates`, { headers });
      assert.equal(result.status, 200);
      assert.deepEqual((await result.json()).items, items);
    },
  );
});

test("live cursors bind actor and query, expire without renewal, and recheck authorization", async () => {
  let now = 1_800_000_000_000;
  const timedCursors = createAdminReadCursorService(
    { ADMIN_SESSION_PROOF_SECRET: "ab".repeat(32) },
    () => now,
  );
  const otherActor = "33333333-3333-4333-8333-333333333333";
  let currentActor = actorId;
  let allowed = true;
  let serviceCalls = 0;
  let expireDuringRead = false;
  const rows = fixtures.duplicates.map((row) => ({
    ...row,
    status: "pending",
  }));
  await withServer(
    {
      adminReadCursors: timedCursors,
      resolveAdminSession: async () =>
        allowed ? { ...makeContext(), actorId: currentActor } : null,
      verifyAccessToken: async () => currentActor,
      adminReadServices: {
        duplicates: async (_context, query) => {
          serviceCalls++;
          if (expireDuringRead) now += 1_000;
          return {
            items: rows
              .filter(
                (row) =>
                  !query.after || BigInt(row.id) < BigInt(query.after.id),
              )
              .slice(0, query.limit + 1),
          };
        },
      },
    },
    async (base) => {
      const request = (query) =>
        fetch(`${base}/duplicates?${query}`, { headers });
      const first = await (await request("limit=1&status=pending")).json();
      assert.ok(first.nextCursor);
      const initial = JSON.parse(
        Buffer.from(first.nextCursor, "base64url").toString("utf8"),
      );
      assert.equal(initial.startedAt, Math.floor(now / 1000));
      const count = serviceCalls;
      assert.equal(
        (await request(`limit=2&status=pending&cursor=${first.nextCursor}`))
          .status,
        400,
      );
      assert.equal(
        (
          await request(
            `limit=1&status=not_duplicate&cursor=${first.nextCursor}`,
          )
        ).status,
        400,
      );
      currentActor = otherActor;
      assert.equal(
        (await request(`limit=1&status=pending&cursor=${first.nextCursor}`))
          .status,
        400,
      );
      currentActor = actorId;
      const altered = Buffer.from(
        JSON.stringify({ ...initial, id: "1" }),
      ).toString("base64url");
      assert.equal(
        (await request(`limit=1&status=pending&cursor=${altered}`)).status,
        400,
      );
      assert.equal(serviceCalls, count);
      allowed = false;
      assert.equal(
        (await request(`limit=1&status=pending&cursor=${first.nextCursor}`))
          .status,
        403,
      );
      assert.equal(serviceCalls, count);
      allowed = true;
      now += 14 * 60_000;
      const secondResponse = await request(
        `limit=1&cursor=${encodeURIComponent(first.nextCursor)}&status=pending`,
      );
      assert.equal(secondResponse.status, 200);
      const second = await secondResponse.json();
      assert.ok(second.nextCursor);
      assert.equal(
        JSON.parse(Buffer.from(second.nextCursor, "base64url").toString("utf8"))
          .startedAt,
        initial.startedAt,
      );
      now += 60_000;
      assert.equal(
        (await request(`limit=1&status=pending&cursor=${first.nextCursor}`))
          .status,
        400,
      );
      assert.equal(
        (await request(`limit=1&status=pending&cursor=${second.nextCursor}`))
          .status,
        400,
      );
      assert.equal(serviceCalls, count + 1);
      now = 1_800_000_000_000;
      const restarted = await (await request("limit=1&status=pending")).json();
      now += 899_000;
      expireDuringRead = true;
      assert.equal(
        (await request(`limit=1&status=pending&cursor=${restarted.nextCursor}`))
          .status,
        400,
      );
    },
  );
});

test("live keyset pages expose concurrent changes without claiming a snapshot", async () => {
  const makeRow = (id, status = "pending", createdAt = timestamp) => ({
    ...fixtures.duplicates[0],
    id,
    status,
    createdAt,
  });
  let records = [makeRow("90"), makeRow("80"), makeRow("70"), makeRow("60")];
  const service = async (_context, query) => ({
    items: records
      .filter(
        (row) =>
          (!query.filter || row.status === query.filter) &&
          (!query.after ||
            compareAdminReadPositions(
              { timestamp: row.createdAt, id: row.id },
              query.after,
              "duplicates",
            ) < 0),
      )
      .sort(
        (a, b) =>
          -compareAdminReadPositions(
            { timestamp: a.createdAt, id: a.id },
            { timestamp: b.createdAt, id: b.id },
            "duplicates",
          ),
      )
      .slice(0, query.limit + 1),
  });
  await withServer(
    { adminReadServices: { duplicates: service } },
    async (base) => {
      const request = (cursor = "") =>
        fetch(
          `${base}/duplicates?limit=2&status=pending${cursor ? `&cursor=${cursor}` : ""}`,
          {
            headers,
          },
        );
      const first = await (await request()).json();
      assert.deepEqual(
        first.items.map((row) => row.id),
        ["90", "80"],
      );
      records = [
        makeRow("95"),
        makeRow("85"),
        makeRow("75"),
        makeRow("90"),
        makeRow("80"),
        makeRow("70", "not_duplicate"),
        makeRow("50"),
      ];
      const second = await (await request(first.nextCursor)).json();
      assert.deepEqual(
        second.items.map((row) => row.id),
        ["75", "50"],
      );
      assert.equal(second.nextCursor, null);
      records = [
        makeRow("90", "pending", "2026-11-15T11:59:59.999999Z"),
        makeRow("80"),
        makeRow("70"),
      ];
      const moved = await (await request(first.nextCursor)).json();
      assert.deepEqual(
        moved.items.map((row) => row.id),
        ["70", "90"],
      );
    },
  );
});

test("injected programme-wide fixture reads do not inherit participant ownership scope", async () => {
  const owners = [
    { owner: "participant-a", row: fixtures.duplicates[0] },
    { owner: "participant-b", row: fixtures.duplicates[1] },
  ];
  let calls = 0;
  await withServer(
    {
      adminReadServices: {
        duplicates: async (context) => {
          calls++;
          assert.equal(context.actorId, actorId);
          return { items: owners.map(({ row }) => row) };
        },
      },
    },
    async (base) => {
      const participant = await fetch(`${base}/duplicates`, {
        headers: { authorization: "Bearer participant-session" },
      });
      assert.equal(participant.status, 403);
      assert.equal(calls, 0);
      const admin = await fetch(`${base}/duplicates`, { headers });
      assert.equal(admin.status, 200);
      assert.deepEqual(
        (await admin.json()).items,
        owners.map(({ row }) => row),
      );
      assert.equal(calls, 1);
    },
  );
  await withServer({ adminReadCursors: undefined }, async (base, calls) => {
    assert.equal((await fetch(`${base}/duplicates`, { headers })).status, 503);
    assert.equal(calls.length, 0);
  });
});

test("resolver and JWT verification outages cannot invoke read services", async () => {
  for (const overrides of [
    {
      resolveAdminSession: async () => {
        throw new Error("synthetic-resolver-failure");
      },
    },
    {
      verifyAccessToken: async () => {
        throw new Error("synthetic-verifier-failure");
      },
    },
  ]) {
    await withServer(overrides, async (base, calls) => {
      for (const { resource } of endpoints) {
        const response = await fetch(`${base}/${resource}`, { headers });
        assert.equal(response.status, 503);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.deepEqual(await response.json(), {
          error: "Administrator read service is unavailable.",
        });
      }
      assert.deepEqual(calls, []);
    });
  }
});

test("service failures and JWT/actor mismatches fail closed without leaking request data", async () => {
  const logs = [];
  await withServer(
    {
      log: (entry) => logs.push(entry),
      adminReadServices: {
        referrals: async () => {
          throw new Error("synthetic-private-detail");
        },
      },
    },
    async (base) => {
      const response = await fetch(`${base}/referrals`, { headers });
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), {
        error: "Administrator read service is unavailable.",
      });
      assert.ok(logs.some((entry) => entry.event === "admin_read_error"));
      assert.doesNotMatch(
        JSON.stringify(logs),
        /synthetic-private-detail|synthetic-admin-session|synthetic-verified-user-jwt/,
      );
    },
  );
  for (const verified of [null, "33333333-3333-4333-8333-333333333333"]) {
    await withServer(
      { verifyAccessToken: async () => verified },
      async (base, calls) => {
        for (const { resource } of endpoints)
          assert.equal(
            (await fetch(`${base}/${resource}`, { headers })).status,
            403,
          );
        assert.deepEqual(calls, []);
      },
    );
  }
  await withServer({ adminReadServices: undefined }, async (base) => {
    for (const { resource } of endpoints)
      assert.equal(
        (await fetch(`${base}/${resource}`, { headers })).status,
        503,
      );
  });
});

test("audit contract preserves attributed events but excludes arbitrary change JSON", async () => {
  let row = fixtures.audit[0];
  await withServer(
    { adminReadServices: { audit: async () => ({ items: [row] }) } },
    async (base) => {
      const request = () => fetch(`${base}/audit`, { headers });
      for (const invalid of [
        { ...fixtures.audit[0], changes: { private: "synthetic" } },
        { ...fixtures.audit[0], actorId: null },
        { ...fixtures.audit[0], eventType: "unapproved.event" },
        { ...fixtures.audit[0], entityType: "participant" },
        { ...fixtures.audit[0], id: "9223372036854775808" },
        {
          ...fixtures.audit[0],
          eventType: "duplicate.flagged_automatically",
          entityType: "duplicate_review",
          entityId: fixtures.audit[0].entityId,
          actorId: null,
        },
        { ...fixtures.audit[0], entityId: "123" },
      ]) {
        row = invalid;
        assert.equal((await request()).status, 503);
      }
      row = {
        ...fixtures.audit[0],
        actorId: null,
        eventType: "duplicate.flagged_automatically",
        entityType: "duplicate_review",
        entityId: "9223372036854775807",
      };
      const response = await request();
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).items, [row]);
    },
  );
});

test("duplicate audit entity IDs use exact bigint strings without changing UUID entities", async () => {
  let row = fixtures.audit[0];
  await withServer(
    { adminReadServices: { audit: async () => ({ items: [row] }) } },
    async (base) => {
      for (const eventType of [
        "duplicate.flagged_automatically",
        "duplicate.flagged_by_admin",
        "duplicate.reviewed",
      ]) {
        for (const entityId of [
          "9007199254740993",
          "0",
          "-9223372036854775808",
        ]) {
          row = {
            ...fixtures.audit[0],
            eventType,
            entityType: "duplicate_review",
            entityId,
            actorId:
              eventType === "duplicate.flagged_automatically" ? null : actorId,
          };
          const response = await fetch(`${base}/audit`, { headers });
          assert.equal(response.status, 200);
          assert.deepEqual((await response.json()).items, [row]);
        }
      }
      for (const entityId of [
        "01",
        "9223372036854775808",
        "-9223372036854775809",
        123,
        fixtures.audit[0].entityId,
      ]) {
        row = {
          ...fixtures.audit[0],
          eventType: "duplicate.flagged_automatically",
          entityType: "duplicate_review",
          entityId,
          actorId: null,
        };
        assert.equal((await fetch(`${base}/audit`, { headers })).status, 503);
      }
      row = fixtures.audit[0];
      assert.equal((await fetch(`${base}/audit`, { headers })).status, 200);
    },
  );
});

test("bootstrap audit records require exact event-specific database attribution", async () => {
  const authorized = {
    ...fixtures.audit[0],
    eventType: "administrator.first_bootstrap_authorized",
    entityType: "participant",
    actorId: null,
    attribution: {
      databaseApprover: "bootstrap_approver",
      databaseOperator: "bootstrap_operator",
      approvalReference: "CHANGE-123",
    },
  };
  const completed = {
    ...authorized,
    eventType: "administrator.first_bootstrapped",
    attribution: {
      databaseOperator: "bootstrap_operator",
      approvalReference: "CHANGE-123",
    },
  };
  let row = authorized;
  await withServer(
    { adminReadServices: { audit: async () => ({ items: [row] }) } },
    async (base) => {
      const request = () => fetch(`${base}/audit`, { headers });
      for (const valid of [authorized, completed]) {
        row = valid;
        const response = await request();
        assert.equal(response.status, 200);
        assert.deepEqual((await response.json()).items, [valid]);
      }
      for (const invalid of [
        { ...authorized, actorId },
        { ...authorized, entityType: "referral" },
        { ...authorized, attribution: undefined },
        { ...authorized, attribution: completed.attribution },
        { ...completed, attribution: authorized.attribution },
        {
          ...completed,
          attribution: { ...completed.attribution, operatorOid: "12345" },
        },
        {
          ...completed,
          attribution: { ...completed.attribution, databaseOperator: "" },
        },
        {
          ...completed,
          attribution: {
            ...completed.attribution,
            databaseOperator: "operator\nspoofed",
          },
        },
        {
          ...authorized,
          attribution: {
            ...authorized.attribution,
            databaseApprover: "é".repeat(32),
          },
        },
        {
          ...completed,
          attribution: {
            ...completed.attribution,
            approvalReference: "unsafe reference",
          },
        },
        { ...fixtures.audit[0], attribution: completed.attribution },
      ]) {
        row = invalid;
        assert.equal((await request()).status, 503);
      }
    },
  );
});

test("versioned reads reject disallowed origins and writes; throttling is separate from participant checks", async () => {
  await withServer(
    { authSessionRateLimit: { limit: 1, windowMs: 60_000 } },
    async (base, calls) => {
      const deniedOrigin = await fetch(`${base}/referrals`, {
        headers: { ...headers, origin: "https://denied.example.invalid" },
      });
      assert.equal(deniedOrigin.status, 403);
      assert.equal(deniedOrigin.headers.get("cache-control"), "no-store");
      const first = await fetch(`${base}/referrals`, { headers });
      assert.equal(first.status, 200);
      const limited = await fetch(`${base}/audit`, { headers });
      assert.equal(limited.status, 429);
      assert.equal(limited.headers.get("cache-control"), "no-store");
      assert.equal(calls.length, 1);
      const participantSession = await fetch(
        `${base.replace("/admin/v1", "")}/auth/session`,
        {
          headers: { authorization: "Bearer synthetic-verified-user-jwt" },
        },
      );
      assert.equal(participantSession.status, 200);
    },
  );
  await withServer({}, async (base, calls) => {
    for (const { resource } of endpoints) {
      const response = await fetch(`${base}/${resource}`, {
        method: "POST",
        headers,
      });
      assert.equal(response.status, 404);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
    assert.deepEqual(calls, []);
  });
});
