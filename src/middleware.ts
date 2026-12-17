import { NextResponse, type NextRequest } from "next/server";
import { NO_REFERRER_PATHS, NO_STORE_PATHS, STATIC_HEADERS, contentSecurityPolicy, makeNonce } from "@/lib/securityHeaders";

/**
 * Security headers on this app's own pages. Next.js reads the nonce from the request's CSP and puts it on its
 * scripts. Pages still served by the backend (fallback rewrite) and the API keep the backend's own headers, so
 * the matcher lists only the pages ported here: add each new page to it.
 */
export function middleware(request: NextRequest) {
  // This app serves clients and customers; Green Earth staff use the admin app, which reaches the backend directly.
  // The staff pages and APIs are not passed on from here (the backend still checks every request itself).
  if (isStaffOnly(request.nextUrl.pathname)) return new NextResponse("Not Found", { status: 404, headers: STATIC_HEADERS });

  // "/" is this app's front door: sign-in (which sends a signed-in visitor on to their own page). A link that opens
  // the order form (an invitation's ?code=, a study's ?study=) shows this app's order page at the same address;
  // "Edit details" (?edit=) still reaches the backend's order form, untouched, with its own headers.
  const orderPage = request.nextUrl.pathname === ORDER_PAGE;
  if (request.nextUrl.pathname === "/") {
    const params = request.nextUrl.searchParams;
    if (params.has("edit")) return NextResponse.next();
    if (!opensOrderForm(params)) return NextResponse.redirect(new URL("/login", request.url), 302);
  }
  const startsOrder = orderPage || request.nextUrl.pathname === "/" || ORDER_DETAILS.test(request.nextUrl.pathname);

  // /project/{id}?view=… is the backend's project page (next.config.ts beforeFiles), with the backend's own headers.
  if (isClassicProjectView(request.nextUrl.pathname, request.nextUrl.searchParams)) return NextResponse.next();

  const nonce = makeNonce();
  // The order form's pages alone (step 1 and "Your details") may run the spam check (Cloudflare Turnstile), as the
  // backend's order form did.
  const csp = contentSecurityPolicy(nonce, { dev: process.env.NODE_ENV === "development", turnstile: startsOrder });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response =
    request.nextUrl.pathname === "/"
      ? NextResponse.rewrite(new URL(`${ORDER_PAGE}${request.nextUrl.search}`, request.url), { request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  for (const [k, v] of Object.entries(STATIC_HEADERS)) response.headers.set(k, v);
  const path = request.nextUrl.pathname;
  if (NO_STORE_PATHS.includes(path) || PROJECT_PAGE.test(path) || ORDER_STEP.test(path) || ORDER_COMPLETE.test(path) || ACCOUNT_ORDER.test(path) || startsOrder) response.headers.set("Cache-Control", "no-store");
  if (NO_REFERRER_PATHS.includes(path) || ORDER_COMPLETE.test(path)) response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

/** The backend's staff-only pages and APIs (feasibility-earth-app: src/api/order_pages.py /admin/*, the /api/admin
 * routers, the admin-only API reference and the internal metrics). */
export const STAFF_ONLY_PREFIXES = ["/admin", "/api/admin", "/api/docs", "/api/internal"];

export function isStaffOnly(pathname: string): boolean {
  const path = pathname.replace(/\/{2,}/g, "/").toLowerCase();
  return STAFF_ONLY_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

/** This app's project page, /project/{id} (one segment; /project/{id}/print stays the backend's). */
export const PROJECT_PAGE = /^\/project\/[^/]+$/;

export function isClassicProjectView(pathname: string, params: URLSearchParams): boolean {
  return PROJECT_PAGE.test(pathname) && params.has("view");
}

/** Step 2 of an order, /order/{id} (one segment). */
export const ORDER_STEP = /^\/order\/[^/]+$/;

/** "Your details", step 3 of a split order: the order form again, never cached, with the spam check. */
export const ORDER_DETAILS = /^\/order\/[^/]+\/details$/;

/** One order of the signed-in account, /account/orders/{id}, and its released results (/results): never cached. */
export const ACCOUNT_ORDER = /^\/account\/orders\/[^/]+(\/results)?$/;

/** The return from Stripe, /order/{id}/complete?session_id=…: never cached, and the session id never sent on in a
 * Referer. */
export const ORDER_COMPLETE = /^\/order\/[^/]+\/complete$/;

/** This app's order page: "/" with ?study= or ?code= is rewritten to it (the address stays "/?study=…"). */
export const ORDER_PAGE = "/new-study";

/** The query parameters of links already sent that open the order form at "/" (feasibility-earth-app START_PARAMS). */
export const ORDER_FORM_PARAMS = ["code", "study", "edit"];

export function opensOrderForm(params: URLSearchParams): boolean {
  return ORDER_FORM_PARAMS.some((key) => params.has(key));
}

export const config = {
  matcher: ["/", "/new-study", "/order/:id", "/order/:id/details", "/order/:id/complete", "/login", "/forgot-password", "/reset-password", "/link", "/dashboard", "/projects-list", "/projects/new", "/project/:id", "/reports", "/methodology", "/staff", "/account", "/account/orders", "/account/orders/:id", "/account/orders/:id/results", "/account/settings", "/account/activity", "/account/reports", "/admin/:path*", "/api/admin/:path*", "/api/docs/:path*", "/api/internal/:path*", "/admin", "/api/admin", "/api/docs", "/api/internal"],
};
