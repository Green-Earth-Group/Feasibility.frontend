import { parse, type HTMLElement } from "node-html-parser";
import { backendUrl } from "./startContext";

/**
 * A backend page, asked server-side as this visitor (their cookies), for the pages this app renders from the
 * backend's own HTML: the backend keeps every decision (who may see the page, what it shows), this app reads the
 * values back and renders the same page. No backend change. Redirects are not followed: the page passes them on.
 */
export interface BackendPage {
  status: number;
  /** Where a redirect goes, this site's path only ("" otherwise). */
  location: string;
  root: HTMLElement;
}

/** A redirect target kept to this site: a path, never another host. */
export function sitePath(location: string | null): string {
  if (!location) return "";
  try {
    const url = new URL(location, "http://backend.invalid");
    if (url.host !== "backend.invalid" && url.origin !== new URL(backendUrl()).origin) return "";
    return url.pathname + url.search + url.hash;
  } catch {
    return "";
  }
}

/** ``bodyOn``: the statuses whose page is read (default 200 only; the order pages' notices also come with a 404). */
export async function fetchBackendPage(path: string, cookie: string | null, fetcher: typeof fetch = fetch, bodyOn: readonly number[] = [200]): Promise<BackendPage> {
  const res = await fetcher(`${backendUrl()}${path}`, {
    headers: { Accept: "text/html", ...(cookie ? { Cookie: cookie } : {}) },
    cache: "no-store",
    redirect: "manual",
  });
  const location = res.status >= 300 && res.status < 400 ? sitePath(res.headers.get("location")) : "";
  const html = bodyOn.includes(res.status) ? await res.text() : "";
  return { status: res.status, location, root: parse(html) };
}

export const text = (el: HTMLElement | null | undefined) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
export const attr = (el: HTMLElement | null | undefined, name: string) => el?.getAttribute(name) ?? "";

/** The page's header link (.fe-header-cta): where it goes, its long text, its label, and whether it is solid. */
export function headerCta(root: HTMLElement) {
  const cta = root.querySelector(".fe-header-cta");
  const a = cta?.querySelector("a");
  return {
    href: attr(a, "href") || "/login",
    text: text(cta?.querySelector(".fe-long")) || undefined,
    label: text(a) || "Sign in",
    primary: a?.classList.contains("is-primary") ?? false,
  };
}

/** The footer's support address, or the help line's. */
export function supportAddress(root: HTMLElement): string {
  const a = root.querySelector('.order-help a[href^="mailto:"]') ?? root.querySelector('a[href^="mailto:"]');
  return attr(a, "href").replace(/^mailto:/, "");
}
