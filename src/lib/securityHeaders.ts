/**
 * The security headers of this app's own pages. The policy is the backend's sign-in pages' CSP
 * (feasibility-earth-app/src/api/pages.py, _sign_in_page_headers), with one change Next.js needs: its scripts
 * carry a per-request nonce ('strict-dynamic' lets them load the chunks they import). No inline style is allowed,
 * as before: stylesheets are files.
 */
export function contentSecurityPolicy(nonce: string, { dev = false, turnstile = false }: { dev?: boolean; turnstile?: boolean } = {}): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${turnstile ? ` ${TURNSTILE}` : ""}${dev ? " 'unsafe-eval'" : ""}`,
    `frame-src ${turnstile ? TURNSTILE : "'none'"}`,
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Cloudflare Turnstile, the spam check of the order page only (the backend's _TURNSTILE). Under 'strict-dynamic' its
 * script is loaded by the page's own nonced script; the host is listed for browsers without 'strict-dynamic'. */
export const TURNSTILE = "https://challenges.cloudflare.com";

/** Pages whose answer depends on who asks, or that take credentials: never stored by a cache. */
export const NO_STORE_PATHS = ["/login", "/forgot-password", "/reset-password", "/link", "/dashboard", "/projects-list", "/projects/new", "/reports", "/methodology", "/staff", "/account", "/account/orders", "/account/settings", "/account/activity", "/account/reports"];

/** Pages whose address may carry a secret (the reset token): the address is never sent on as a Referer. */
export const NO_REFERRER_PATHS = ["/reset-password", "/link"];

export const STATIC_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
};

export function makeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
