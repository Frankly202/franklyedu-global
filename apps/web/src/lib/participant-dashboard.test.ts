import assert from "node:assert/strict";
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
import { ParticipantDashboardView } from "../routes/participant";
import { getParticipantActivity } from "./participant-activity";
import type { ParticipantDashboard } from "./referral-auth.server";

async function renderDashboard(state: ParticipantDashboard | "unavailable") {
  const root = createRootRoute();
  const participant = createRoute({
    getParentRoute: () => root,
    path: "/participant",
    component: () => createElement(ParticipantDashboardView, { state }),
  });
  const router = createRouter({
    routeTree: root.addChildren([participant]),
    history: createMemoryHistory({ initialEntries: ["/participant"] }),
  });
  await router.load();
  return renderToStaticMarkup(createElement(RouterProvider, { router }));
}

const emptyDashboard: ParticipantDashboard = {
  accountStatus: "verified",
  totalReferrals: 0,
  enrolledReferrals: 0,
  referralCode: "A".repeat(32),
  referrals: [],
  rewards: [],
};

test("the dashboard distinguishes genuine zeroes from unsupported metrics and verification", async () => {
  const html = await renderDashboard(emptyDashboard);
  assert.match(html, /Member verification status unavailable/);
  assert.doesNotMatch(html, /Verified Member|Account access: Verified/);
  assert.match(html, /Referrals recorded<\/h3><p[^>]*>0<\/p>/);
  assert.match(html, /Enrolled<\/h3><p[^>]*>0<\/p>/);
  assert.equal((html.match(/>Unavailable<\/p>/g) ?? []).length, 4);
  assert.match(html, /The complete activity history is not available yet/);
  assert.doesNotMatch(html, /<table/);
  assert.match(html, /There are no referrals recorded for your account/);
  assert.match(html, /There are no reward qualification records for your account/);
  assert.match(html, /\/participant\/refer/);
  assert.match(html, /\/referrals\?ref=/);
  assert.doesNotMatch(html, /€300|€400|1,250|3,870/);
});

test("the dashboard displays persisted referral and reward data without inventing aggregates", async () => {
  const html = await renderDashboard({
    ...emptyDashboard,
    totalReferrals: 5,
    enrolledReferrals: 2,
    referrals: [
      {
        reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
        status: "enrolled",
        admissionConfirmationStatus: "confirmed",
        registrationConfirmationStatus: "unconfirmed",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    rewards: [
      {
        reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
        decision: "qualified",
        amount: 170,
        currency: "EUR",
        createdAt: "2026-01-02T00:00:00.000Z",
        reviewedAt: "2026-01-03T00:00:00.000Z",
        payment: { amount: 170, currency: "EUR", paidAt: "2026-01-04T00:00:00.000Z" },
      },
    ],
  });
  assert.match(html, /Referrals recorded<\/h3><p[^>]*>5<\/p>/);
  assert.match(html, /Enrolled<\/h3><p[^>]*>2<\/p>/);
  assert.match(html, /FE-AAAAAAAAAAAAAAAAAAAAAAAA/);
  assert.match(html, /Referral recorded/);
  assert.match(html, /Reward record created/);
  assert.match(html, /Reward decision reviewed/);
  assert.match(html, /Reward payment/);
  assert.match(html, /Current status/);
  assert.match(html, /University admission confirmation/);
  assert.match(html, /Successful registration confirmation/);
  assert.match(html, /Confirmed/);
  assert.match(html, /Not confirmed/);
  assert.match(html, /€170\.00/);
  assert.match(html, /2026-01-04T00:00:00.000Z/);
  assert.equal((html.match(/>Unavailable<\/p>/g) ?? []).length, 4);
});

test("reward approval and payment remain distinct, including legacy unknown approval", async () => {
  const base = {
    reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
    decision: "qualified" as const,
    amount: 170,
    currency: "EUR",
    createdAt: "2026-01-02T00:00:00.000Z",
    reviewedAt: "2026-01-03T00:00:00.000Z",
    payment: null,
  };
  for (const [approvalStatus, expected] of [
    ["pending", "Awaiting approval"],
    ["approved", "Approved"],
    ["rejected", "Rejected"],
    ["legacy_unknown", "Historical approval unknown"],
  ] as const) {
    const html = await renderDashboard({
      ...emptyDashboard,
      totalReferrals: 1,
      rewards: [{ ...base, approvalStatus }],
    });
    assert.match(html, new RegExp(expected));
    assert.match(html, /No payment record exists/);
    assert.match(html, /€170\.00/);
  }
  const legacy = await renderDashboard({ ...emptyDashboard, totalReferrals: 1, rewards: [base] });
  assert.match(legacy, /Approval status unavailable/);
});

test("activity uses only available persisted timestamps, newest first and bounded", () => {
  const dashboard: ParticipantDashboard = {
    ...emptyDashboard,
    referrals: [
      {
        reference: "A",
        status: "enrolled",
        admissionConfirmationStatus: "confirmed",
        registrationConfirmationStatus: "confirmed",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        reference: "B",
        status: "submitted",
        admissionConfirmationStatus: "unconfirmed",
        registrationConfirmationStatus: "unconfirmed",
        createdAt: "2026-01-07T00:00:00.000Z",
      },
    ],
    rewards: [
      {
        reference: "A",
        decision: "qualified",
        amount: 170,
        currency: "EUR",
        createdAt: "2026-01-02T00:00:00.000Z",
        reviewedAt: "2026-01-03T00:00:00.000Z",
        payment: { amount: 170, currency: "EUR", paidAt: "2026-01-04T00:00:00.000Z" },
      },
      {
        reference: "B",
        decision: "pending",
        amount: 170,
        currency: "EUR",
        createdAt: "2026-01-06T00:00:00.000Z",
        reviewedAt: null,
        payment: null,
      },
    ],
  };
  assert.deepEqual(
    getParticipantActivity(dashboard).map(({ kind, date, reference }) => ({
      kind,
      date,
      reference,
    })),
    [
      { kind: "referral", date: "2026-01-07T00:00:00.000Z", reference: "B" },
      { kind: "reward-created", date: "2026-01-06T00:00:00.000Z", reference: "B" },
      { kind: "reward-paid", date: "2026-01-04T00:00:00.000Z", reference: "A" },
      { kind: "reward-reviewed", date: "2026-01-03T00:00:00.000Z", reference: "A" },
      { kind: "reward-created", date: "2026-01-02T00:00:00.000Z", reference: "A" },
    ],
  );
  assert.deepEqual(getParticipantActivity(emptyDashboard), []);
});

test("an unavailable account does not display metrics or fabricated empty states", async () => {
  const html = await renderDashboard("unavailable");
  assert.match(html, /The participant account is temporarily unavailable/);
  assert.doesNotMatch(html, /data-participant-metrics|No referrals are recorded/);
});

test("an empty reward response does not imply a complete reward history", async () => {
  const html = await renderDashboard({ ...emptyDashboard, totalReferrals: 1 });
  assert.match(html, /No reward records were returned/);
  assert.doesNotMatch(html, /There are no reward qualification records for your account/);
  assert.match(html, /No referral records were returned/);
  assert.doesNotMatch(html, /There are no referrals recorded for your account/);
});

test("inconsistent snapshots do not present contradictory counts or empty states", async () => {
  const html = await renderDashboard({
    ...emptyDashboard,
    referrals: [
      {
        reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
        status: "submitted",
        admissionConfirmationStatus: "unconfirmed",
        registrationConfirmationStatus: "unconfirmed",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
  });
  assert.equal((html.match(/>Unavailable<\/p>/g) ?? []).length, 6);
  assert.doesNotMatch(html, /No referrals are recorded for this account yet/);
  assert.match(html, /No reward records were returned/);
});

test("a reward in an inconsistent empty referral snapshot does not claim no referrals exist", async () => {
  const html = await renderDashboard({
    ...emptyDashboard,
    rewards: [
      {
        reference: "FE-AAAAAAAAAAAAAAAAAAAAAAAA",
        decision: "pending",
        amount: 170,
        currency: "EUR",
        createdAt: "2026-01-02T00:00:00.000Z",
        reviewedAt: null,
        payment: null,
      },
    ],
  });
  assert.equal((html.match(/>Unavailable<\/p>/g) ?? []).length, 6);
  assert.match(html, /No referral records were returned\. The referral list may be incomplete/);
  assert.doesNotMatch(html, /There are no referrals recorded for your account/);
  assert.doesNotMatch(html, /No referrals are recorded for this account yet/);
});
