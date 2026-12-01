import assert from "node:assert/strict";
import test from "node:test";
import {
  isPositiveBigint,
  parseDuplicateDecision,
  parseDuplicateHistoryResponse,
  validateDuplicateHistory,
} from "../dist/src/admin-duplicates.js";
import { isBigintId } from "../dist/src/admin-read.js";

test("duplicate review validates lossless IDs and rejects unexpected decision fields", () => {
  assert.equal(isPositiveBigint("9007199254740993"), true);
  assert.equal(isBigintId("-9223372036854775808"), true);
  assert.equal(isBigintId("0"), true);
  assert.equal(isBigintId("-9223372036854775809"), false);
  for (const id of ["0", "01", "-1", "9223372036854775808", 1]) {
    assert.equal(isPositiveBigint(id), false);
  }
  const input = {
    outcome: "pending",
    rationale: "Further evidence is needed",
    reference: null,
    revision: null,
    reviewedEvidence: false,
  };
  assert.deepEqual(parseDuplicateDecision(input), input);
  for (const invalid of [
    { ...input, rationale: " " },
    { ...input, reference: "includes spaces" },
    { ...input, revision: "01" },
    { ...input, actorId: "forged" },
    { ...input, outcome: "approved" },
  ])
    assert.equal(parseDuplicateDecision(invalid), null);
});

test("duplicate history preserves legacy gaps and never forwards unrelated audit data", () => {
  const raw = {
    status: "confirmed_duplicate",
    revision: "9007199254740993",
    items: [
      {
        id: "9007199254740993",
        actorId: "00000000-0000-4000-8000-000000000903",
        occurredAt: "2026-01-01T00:00:00.123456Z",
        eventType: "duplicate.reviewed",
        changes: {
          previous_status: "pending",
          new_status: "confirmed_duplicate",
          unrelated: "private",
        },
      },
    ],
  };
  const history = validateDuplicateHistory(raw);
  assert.equal(history.items[0].rationale, null);
  assert.equal(JSON.stringify(history).includes("private"), false);
  assert.deepEqual(parseDuplicateHistoryResponse(history), history);
  assert.throws(() =>
    parseDuplicateHistoryResponse({ ...history, nextBefore: "1" }),
  );
  const missingReference = { ...history.items[0] };
  delete missingReference.reference;
  assert.throws(() =>
    parseDuplicateHistoryResponse({
      ...history,
      items: [{ ...missingReference, unrelated: "unexpected" }],
    }),
  );
  assert.throws(() =>
    validateDuplicateHistory({
      ...raw,
      items: [{ ...raw.items[0], eventType: "duplicate.review_corrected" }],
    }),
  );
  assert.throws(() =>
    validateDuplicateHistory({ ...raw, items: [raw.items[0], raw.items[0]] }),
  );
});
