import { NextResponse, type NextRequest } from "next/server";
import { backendUrl, fetchStartContext, servedHere } from "@/lib/api/startContext";
import { NO_STORE_PATHS, PAGE_HEADERS, STATIC_HEADERS, contentSecurityPolicy, makeNonce } from "@/lib/securityHeaders";

/**
 * Security headers on this app's own pages. Next.js reads the nonce from the request's CSP and puts it on its
 * scripts. Pages still served by the backend (fallback rewrite) and the API keep the backend's own headers, so
 * the matcher lists only the pages ported here: add each new page to it.
 */
/**
 * GET /: this app renders only the start page states it has ported (src/lib/api/startContext.ts servedHere). Every
 * other state, and any failure to ask, is the backend's own page, served on this origin as before.
 */
async function startPage(request: NextRequest): Promise<{ elsewhere: NextResponse | null; turnstile: boolean }> {
  if (request.nextUrl.pathname !== "/") return { elsewhere: null, turnstile: false };
  try {
    const start = await fetchStartContext(request.nextUrl.search, request.headers.get("cookie"));
    if (servedHere(start)) return { elsewhere: null, turnstile: !!start.context.turnstile_site_key };
  } catch {
    /* the backend's own page answers */
  }
  return { elsewhere: NextResponse.rewrite(new URL(`${backendUrl()}/${request.nextUrl.search}`)), turnstile: false };
}

/** /project/{id} is served here; PROJECT_PAGE_HERE=0 hands it back to the backend's own page (a switch for go-live). */
export function projectElsewhere(request: NextRequest, here = process.env.PROJECT_PAGE_HERE !== "0"): NextResponse | null {
  if (!request.nextUrl.pathname.startsWith("/project/") || here) return null;
  return NextResponse.rewrite(new URL(`${backendUrl()}${request.nextUrl.pathname}${request.nextUrl.search}`));
}

export async function middleware(request: NextRequest) {
  const project = projectElsewhere(request);
  if (project) return project;
  const { elsewhere, turnstile } = await startPage(request);
  if (elsewhere) return elsewhere;

  const nonce = makeNonce();
  const csp = contentSecurityPolicy(nonce, { dev: process.env.NODE_ENV === "development", turnstile });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  // The page's own path, for a not-found view that shows the backend's error for it (src/lib/api/backendError.ts).
  requestHeaders.set("x-page-path", request.nextUrl.pathname);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  for (const [k, v] of Object.entries(STATIC_HEADERS)) response.headers.set(k, v);
  const path = request.nextUrl.pathname;
  if (NO_STORE_PATHS.includes(path) || path.startsWith("/project/") || path.startsWith("/admin/") || path.startsWith("/order/") || path.startsWith("/account/orders/") || path.startsWith("/_stub/checkout/")) {
    response.headers.set("Cache-Control", "no-store");
  }
  if (path.startsWith("/_stub/checkout/")) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  for (const [k, v] of Object.entries(PAGE_HEADERS[path] ?? {})) response.headers.set(k, v);
  return response;
}

export const config = {
  matcher: ["/", "/login", "/forgot-password", "/reset-password", "/link", "/account", "/methodology", "/reports", "/dashboard", "/projects-list", "/projects", "/project/:id", "/species-catalog", "/admin/orders", "/admin/orders/:id", "/admin/leads/:id", "/admin/reviews", "/order/:id/complete", "/admin/projects/:id/review", "/project/:id/print", "/order/:id", "/account/orders/:id", "/_stub/checkout/:id"],
};
