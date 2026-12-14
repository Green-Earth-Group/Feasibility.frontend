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
async function startPageElsewhere(request: NextRequest): Promise<NextResponse | null> {
  if (request.nextUrl.pathname !== "/") return null;
  try {
    const start = await fetchStartContext(request.nextUrl.search, request.headers.get("cookie"));
    if (servedHere(start)) return null;
  } catch {
    /* the backend's own page answers */
  }
  return NextResponse.rewrite(new URL(`${backendUrl()}/${request.nextUrl.search}`));
}

export async function middleware(request: NextRequest) {
  const elsewhere = await startPageElsewhere(request);
  if (elsewhere) return elsewhere;

  const nonce = makeNonce();
  const csp = contentSecurityPolicy(nonce, { dev: process.env.NODE_ENV === "development" });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  for (const [k, v] of Object.entries(STATIC_HEADERS)) response.headers.set(k, v);
  const path = request.nextUrl.pathname;
  if (NO_STORE_PATHS.includes(path)) response.headers.set("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(PAGE_HEADERS[path] ?? {})) response.headers.set(k, v);
  return response;
}

export const config = {
  matcher: ["/", "/login", "/forgot-password", "/reset-password", "/link"],
};
