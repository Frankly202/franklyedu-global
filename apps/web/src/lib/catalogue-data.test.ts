import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { courses, scholarships, subjects, universities } from "../data/content";

describe("course catalogue", () => {
  it("courses have unique slugs and refer to an existing university and subject", () => {
    assert.equal(new Set(courses.map((course) => course.slug)).size, courses.length);
    for (const course of courses) {
      assert.ok(universities.some((university) => university.slug === course.universitySlug));
      assert.ok(subjects.includes(course.subject));
      assert.equal(new URL(course.officialUrl).protocol, "https:");
    }
  });

  describe("scholarship catalogue", () => {
    it("uses locale-independent date values to determine expired application windows", () => {
      for (const scholarship of scholarships.filter((entry) => entry.deadline)) {
        assert.match(scholarship.deadlineAt ?? "", /^\d{4}-\d{2}-\d{2}$/);
        assert.equal(
          new Date(`${scholarship.deadlineAt}T00:00:00Z`).toISOString().slice(0, 10),
          scholarship.deadlineAt,
        );
      }
    });
  });

  it("new course records carry their source review date", () => {
    const newCourses = courses.filter((course) => course.sourceReviewedAt);
    assert.ok(newCourses.length > 0);
    for (const course of newCourses) {
      assert.match(course.sourceReviewedAt!, /^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("includes the sourced programme additions for the remaining priority universities", () => {
    const expectedSlugs = [
      "neu-computer-engineering-bachelors",
      "neu-artificial-intelligence-engineering-bachelors",
      "neu-civil-engineering-bachelors",
      "neu-computer-engineering-masters",
      "neu-business-administration-mba",
      "university-of-kyrenia-computer-engineering",
      "university-of-kyrenia-software-engineering",
      "university-of-kyrenia-civil-engineering",
      "university-of-kyrenia-business-administration-masters",
      "university-of-kyrenia-big-data-analytics-masters",
      "oth-bachelor-computer-science",
      "oth-bachelor-business-information-technology",
      "oth-international-computer-science",
      "pace-computer-science-ms",
      "pace-nursing-bs",
    ];
    const listedSlugs = new Set(courses.map((course) => course.slug));
    for (const slug of expectedSlugs) assert.ok(listedSlugs.has(slug), slug);
  });
});
