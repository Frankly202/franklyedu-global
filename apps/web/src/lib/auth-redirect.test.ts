import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { courses } from "@/data/content";
import { buildApplicationRedirectPath, sanitizeAuthRedirectPath } from "./auth-redirect";

describe("auth redirect sanitization (open-redirect prevention)", () => {
  it("preserves validated /application university and course query parameters", () => {
    const sampleCourse = courses[0]!;
    const path = buildApplicationRedirectPath(sampleCourse.universitySlug, sampleCourse.slug);
    assert.equal(
      path,
      `/application?university=${sampleCourse.universitySlug}&course=${sampleCourse.slug}`,
    );
    assert.equal(sanitizeAuthRedirectPath(path), path);
  });

  it("drops invalid or unknown university/course slugs from /application redirects", () => {
    assert.equal(
      sanitizeAuthRedirectPath("/application?university=evil-uni&course=bad&extra=1"),
      "/application",
    );
    assert.equal(
      sanitizeAuthRedirectPath(
        "/application?university=final-international-university&extra=injected",
      ),
      "/application?university=final-international-university",
    );
  });

  it("allows /portal and /participant paths", () => {
    assert.equal(sanitizeAuthRedirectPath("/portal"), "/portal");
    assert.equal(sanitizeAuthRedirectPath("/portal/applications/new"), "/portal/applications/new");
    assert.equal(sanitizeAuthRedirectPath("/participant"), "/participant");
    assert.equal(sanitizeAuthRedirectPath("/participant/refer"), "/participant/refer");
  });

  it("rejects external URLs, protocol-relative URLs, javascript URIs, backslashes, and non-allowlisted routes", () => {
    for (const unsafe of [
      "https://evil.example/phish",
      "http://evil.example",
      "//evil.example/application",
      "/\\evil.example",
      "javascript:alert(1)",
      "/application\r\nSet-Cookie: evil=1",
      "/admin",
      "/admin/users",
      "/login",
      "",
      null,
      undefined,
    ]) {
      assert.equal(sanitizeAuthRedirectPath(unsafe), undefined);
    }
  });
});
