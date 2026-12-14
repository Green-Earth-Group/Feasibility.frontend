/**
 * The workspace's session handling (templates/components/sidebar.html, user_menu.html): what the original's inline
 * scripts did on every workspace page, as functions.
 */
export const IDENTITY_KEYS = ["access_token", "refresh_token", "user_id", "user_role", "user_email", "user_name"];

/** Reaching a workspace page: the sign-in bounce guard is reset and old tokens leave browser storage. */
export function onWorkspacePage() {
  try {
    sessionStorage.removeItem("login_bounce");
    for (const k of ["access_token", "refresh_token"]) {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    }
  } catch {
    /* storage off */
  }
}

/**
 * Any API answer 401 (outside /api/auth/) means the session ended: forget the identity and go to sign in.
 * Returns the function that undoes the patch.
 */
export function watchSession(go: (href: string) => void = (h) => window.location.assign(h)): () => void {
  const w = window as Window & { __authFetchPatched?: boolean };
  if (w.__authFetchPatched) return () => {};
  const orig = window.fetch;
  w.__authFetchPatched = true;
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const res = await orig(...args);
    try {
      const a = args[0];
      const url = typeof a === "string" ? a : a instanceof URL ? a.href : a.url;
      if (res.status === 401 && url.includes("/api/") && !url.includes("/api/auth/")) {
        for (const k of IDENTITY_KEYS) {
          localStorage.removeItem(k);
          sessionStorage.removeItem(k);
        }
        go("/login");
      }
    } catch {
      /* the answer goes on as it is */
    }
    return res;
  };
  return () => {
    window.fetch = orig;
    w.__authFetchPatched = false;
  };
}

/** The sidebar's sign out (handleLogout): everything this browser holds, the server's session, then sign in. */
export async function sidebarSignOut(go: (href: string) => void = (h) => window.location.assign(h)) {
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    /* storage off */
  }
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  go("/login");
}

/** The account menu's sign out (umLogout): the identity and every order answer kept here, then sign in. */
export async function menuSignOut(go: (href: string) => void = (h) => window.location.assign(h)) {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {
    /* signed out or not, the sign-in page shows */
  }
  try {
    for (const k of [...IDENTITY_KEYS, "fe_intake_draft_v1"]) {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    }
    Object.keys(localStorage)
      .filter((k) => k.startsWith("fe_intake_draft_v1:"))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* storage off */
  }
  go("/login");
}

/** The sidebar item a path highlights (by its label's start, as the original). */
export const ROUTE_ITEMS: Array<[prefix: string, label: string]> = [
  ["/dashboard", "Overview"],
  ["/projects-list", "Projects"],
  ["/project/", "Projects"],
  ["/species-catalog", "Species Catalog"],
  ["/reports", "Feasibility Reports"],
  ["/methodology", "VM0047 Methodology"],
  ["/admin/orders", "Orders"],
];

export function activeLabel(path: string): string | null {
  return ROUTE_ITEMS.find(([prefix]) => path.startsWith(prefix))?.[1] ?? null;
}
