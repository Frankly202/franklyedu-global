import { parseCookieHeader, type CookieOptions } from "@supabase/ssr";

export function getAdminCookieOptions(isProduction: boolean): CookieOptions & { name: string } {
  return {
    name: isProduction ? "__Host-franklyedu-admin-auth" : "franklyedu-admin-auth",
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  };
}

export function getAdminProviderCookieOptions(
  isProduction: boolean,
): CookieOptions & { name: string } {
  return {
    ...getAdminCookieOptions(isProduction),
    name: isProduction ? "__Host-franklyedu-admin-provider-auth" : "franklyedu-admin-provider-auth",
  };
}

function containsAsciiControl(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (codePoint !== undefined && (codePoint <= 0x20 || codePoint === 0x7f)) {
      return true;
    }
  }
  return false;
}

export function readAdminSessionCredential(
  cookieHeader: string,
  isProduction: boolean,
): string | null {
  const cookieName = getAdminCookieOptions(isProduction).name;
  const rawMatches = cookieHeader.split(";").filter((part) => {
    const separator = part.indexOf("=");
    return separator > 0 && part.slice(0, separator).trim() === cookieName;
  });
  if (rawMatches.length !== 1) return null;

  const matchingCookies = parseCookieHeader(cookieHeader).filter(({ name }) => name === cookieName);
  if (matchingCookies.length !== 1) return null;

  const credential = matchingCookies[0]?.value;
  if (!credential || credential.length > 8192 || containsAsciiControl(credential)) {
    return null;
  }
  return credential;
}
