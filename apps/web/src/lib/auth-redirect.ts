import { courses, universities } from "@/data/content";

const ALLOWED_REDIRECT_PREFIXES = ["/application", "/portal", "/participant"] as const;

const validUniversitySlugs = new Set(universities.map((u) => u.slug));
const validCourseSlugs = new Set(courses.map((c) => c.slug));

function hasControlOrBackslash(value: string): boolean {
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (code === undefined || code <= 0x1f || code === 0x7f || ch === "\\") {
      return true;
    }
  }
  return false;
}

/**
 * Build a validated relative `/application` URL preserving only allowlisted
 * catalog slugs for `university` and `course`.
 */
export function buildApplicationRedirectPath(
  university?: string | undefined,
  course?: string | undefined,
): string {
  const params = new URLSearchParams();
  const safeUniversity =
    typeof university === "string" && validUniversitySlugs.has(university) ? university : undefined;
  const safeCourse =
    typeof course === "string" && validCourseSlugs.has(course) ? course : undefined;

  if (safeUniversity) params.set("university", safeUniversity);
  if (safeCourse) params.set("course", safeCourse);

  const query = params.toString();
  return query ? `/application?${query}` : "/application";
}

/**
 * Validate and normalize an internal post-authentication redirect path.
 * Strictly rejects external URLs, protocol-relative URLs, backslashes,
 * control characters, and non-allowlisted paths to prevent open redirects.
 */
export function sanitizeAuthRedirectPath(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > 512 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    hasControlOrBackslash(trimmed)
  ) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://franklyedu.invalid");
  } catch {
    return undefined;
  }

  if (parsed.origin !== "https://franklyedu.invalid") return undefined;

  const pathname = parsed.pathname;
  const allowed = ALLOWED_REDIRECT_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!allowed) return undefined;

  if (pathname === "/application") {
    return buildApplicationRedirectPath(
      parsed.searchParams.get("university") ?? undefined,
      parsed.searchParams.get("course") ?? undefined,
    );
  }

  return pathname;
}
