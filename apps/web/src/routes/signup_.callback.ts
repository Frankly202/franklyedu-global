import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/signup_/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { receiveSignupConfirmationCallback } = await import("@/lib/referral-auth.server");
        return receiveSignupConfirmationCallback(request);
      },
    },
  },
});
