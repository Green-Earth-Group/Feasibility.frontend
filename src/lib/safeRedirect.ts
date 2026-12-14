/**
 * Where a visitor may be sent after signing in: a port of feasibility-earth-app/src/utils/safe_redirect.py, rule
 * for rule. A `next` taken as given is an open redirect (a genuine sign-in that then sends the visitor to an
 * attacker's site), so only paths on this site are allowed.
 */
export const DEFAULT_REDIRECT = "/dashboard";
const NO_RETURN = ["/login", "/link", "/api"];
const MAX_NEXT = 500;

/** `target` if it is a path on this site, otherwise the dashboard. */
export function safeRedirectPath(target: unknown): string {
  if (typeof target !== "string" || !target) return DEFAULT_REDIRECT;
  if (!target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) return DEFAULT_REDIRECT;
  if (/[\\\r\n\t]/.test(target) || /[\u0000-\u001f]/.test(target)) return DEFAULT_REDIRECT;
  return target;
}

/** `target` when a sign-in may lead there; null otherwise (not the sign-in pages, not the API, ≤ 500 chars). */
export function signInReturn(target: unknown): string | null {
  if (typeof target !== "string" || !target || target.length > MAX_NEXT) return null;
  if (safeRedirectPath(target) !== target) return null;
  const bare = target.split("?", 1)[0].split("#", 1)[0].replace(/\/+$/, "").toLowerCase();
  if (NO_RETURN.includes(bare) || NO_RETURN.some((p) => bare.startsWith(`${p}/`))) return null;
  return target;
}
