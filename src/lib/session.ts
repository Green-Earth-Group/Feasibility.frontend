import { safeRedirectPath } from "@/lib/safeRedirect";

/**
 * Is the visitor signed in? Asked by the sign-in pages' server components, which send a signed-in visitor on
 * rather than showing them a form, as the backend's own pages do (feasibility-earth-app/src/api/pages.py).
 *
 * The backend decides (GET /api/auth/session: its httpOnly cookie, the account read from the database); this app
 * never reads the token itself. Only the visitor's own Cookie header is forwarded. Without an access_token cookie
 * nothing is asked. Any failure (backend down, slow, odd answer) counts as signed out: the form then shows, and
 * the backend still refuses whatever a stale cookie tries.
 */
export const SESSION_COOKIE = "access_token";
const TIMEOUT_MS = 2000;

export function backendUrl(): string {
  return (process.env.BACKEND_URL || "http://localhost:8000").replace(/\/+$/, "");
}

export type Role = "admin" | "client" | "customer";
const ROLES: readonly string[] = ["admin", "client", "customer"];

/** A signed-in visitor as the backend sees them: their role and their own home page (a path on this site). */
export interface SessionState {
  role: Role;
  home: string;
}

/** The visitor's session, or null when signed out (or when the backend cannot say: see above). */
export async function sessionState(cookieHeader: string | null, fetcher: typeof fetch = fetch): Promise<SessionState | null> {
  if (!cookieHeader || !hasCookie(cookieHeader, SESSION_COOKIE)) return null;
  try {
    const response = await fetcher(`${backendUrl()}/api/auth/session`, {
      headers: { Accept: "application/json", Cookie: cookieHeader },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    if (!body || typeof body !== "object" || (body as { signed_in?: unknown }).signed_in !== true) return null;
    const { role, home } = body as { role?: unknown; home?: unknown };
    // An unknown role is a customer, as the backend's own access control reads it (src/utils/roles.py).
    const known = typeof role === "string" && ROLES.includes(role) ? (role as Role) : "customer";
    return { role: known, home: safeRedirectPath(home) };
  } catch {
    return null;
  }
}

/** Where a staff session goes in this app (it serves clients and customers; staff use the admin app). */
export const STAFF_PAGE = "/staff";

/** The signed-in visitor's own page in this app (a path on this site), or null: a staff session's is STAFF_PAGE. */
export async function signedInHome(cookieHeader: string | null, fetcher: typeof fetch = fetch): Promise<string | null> {
  const session = await sessionState(cookieHeader, fetcher);
  if (!session) return null;
  return session.role === "admin" ? STAFF_PAGE : session.home;
}

function hasCookie(header: string, name: string): boolean {
  return header.split(";").some((part) => {
    const [key, ...value] = part.trim().split("=");
    return key === name && value.join("=").length > 0;
  });
}
