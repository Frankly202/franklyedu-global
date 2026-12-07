import { createFileRoute, redirect } from "@tanstack/react-router";

type Search = { university?: string | undefined; course?: string | undefined };

export const Route = createFileRoute("/portal/applications_/new")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    university: typeof s["university"] === "string" ? s["university"] : undefined,
    course: typeof s["course"] === "string" ? s["course"] : undefined,
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/application",
      search: {
        university: search.university,
        course: search.course,
      },
      statusCode: 307,
    });
  },
});
