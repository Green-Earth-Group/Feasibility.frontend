/**
 * The security headers of this app's own pages. The policy is the backend's sign-in pages' CSP
 * (feasibility-earth-app/src/api/pages.py, _sign_in_page_headers), with one change Next.js needs: its scripts
 * carry a per-request nonce ('strict-dynamic' lets them load the chunks they import). No inline style is allowed,
 * as before: stylesheets are files.
 */
/** Cloudflare Turnstile's frame, allowed only on a page that shows the widget (the backend's _TURNSTILE). Its
 * script needs no host here: it is loaded by this app's nonced script ('strict-dynamic'). */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

export function contentSecurityPolicy(nonce: string, { dev = false, turnstile = false }: { dev?: boolean; turnstile?: boolean } = {}): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `frame-src ${turnstile ? TURNSTILE_ORIGIN : "'none'"}`,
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

/** Pages whose answer depends on who asks, or that take credentials: never stored by a cache. */
export const NO_STORE_PATHS = ["/", "/login", "/forgot-password", "/reset-password", "/link", "/account", "/methodology", "/reports", "/dashboard", "/projects-list", "/projects", "/species-catalog", "/admin/orders", "/admin/reviews"];

/** Extra headers per page, as the backend sends them (src/api/pages.py). */
export const PAGE_HEADERS: Record<string, Record<string, string>> = {
  "/forgot-password": { "X-Robots-Tag": "noindex, nofollow" },
  // The reset token is in the address: it must never leave in a Referer.
  "/reset-password": { "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" },
  // The link's token is in the address too.
  "/link": { "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" },
};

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
