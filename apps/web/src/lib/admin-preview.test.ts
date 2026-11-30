import assert from "node:assert/strict";
import { test } from "node:test";
import { getAdminWorkspaceMode } from "./admin-preview";

test("the admin workspace is disabled outside development", () => {
  assert.equal(getAdminWorkspaceMode(false), "disabled");
});

test("development exposes only the synthetic preview mode", () => {
  assert.equal(getAdminWorkspaceMode(true), "synthetic-preview");
});
