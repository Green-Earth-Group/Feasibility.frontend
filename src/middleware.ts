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

  // "/" is this app's front door: sign-in (which sends a signed-in visitor on to their own page). A link already sent
  // that opens the order form (an invitation's ?code=, a study's ?study=, "Edit details" ?edit=) still reaches the
  // backend's order form, untouched, with its own headers.
  if (request.nextUrl.pathname === "/") {
    if (opensOrderForm(request.nextUrl.searchParams)) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url), 302);
  }

  // /project/{id}?view=… is the backend's project page (next.config.ts beforeFiles), with the backend's own headers.
  if (isClassicProjectView(request.nextUrl.pathname, request.nextUrl.searchParams)) return NextResponse.next();

  const nonce = makeNonce();
  const csp = contentSecurityPolicy(nonce, { dev: process.env.NODE_ENV === "development" });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  for (const [k, v] of Object.entries(STATIC_HEADERS)) response.headers.set(k, v);
  const path = request.nextUrl.pathname;
  if (NO_STORE_PATHS.includes(path) || PROJECT_PAGE.test(path)) response.headers.set("Cache-Control", "no-store");
  if (NO_REFERRER_PATHS.includes(path)) response.headers.set("Referrer-Policy", "no-referrer");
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

/** The query parameters of links already sent that open the order form at "/" (feasibility-earth-app START_PARAMS). */
export const ORDER_FORM_PARAMS = ["code", "study", "edit"];

export function opensOrderForm(params: URLSearchParams): boolean {
  return ORDER_FORM_PARAMS.some((key) => params.has(key));
}

export const config = {
  matcher: ["/", "/login", "/forgot-password", "/reset-password", "/dashboard", "/projects-list", "/projects/new", "/project/:id", "/account", "/account/orders", "/admin/:path*", "/api/admin/:path*", "/api/docs/:path*", "/api/internal/:path*", "/admin", "/api/admin", "/api/docs", "/api/internal"],
};
