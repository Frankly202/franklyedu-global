import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { validateReferralLoginCredentials } from "./referral-auth-validation";

export const getAdminSession = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const { adminSession } = await import("./admin-login.server");
  return adminSession();
});

export const logInAdmin = createServerFn({ method: "POST" })
  .validator(validateReferralLoginCredentials)
  .handler(async ({ data }) => {
    const { adminLogin } = await import("./admin-login.server");
    return adminLogin(data);
  });

export const logOutAdmin = createServerFn({ method: "POST" }).handler(async () => {
  const { adminLogout } = await import("./admin-login.server");
  return adminLogout();
});
