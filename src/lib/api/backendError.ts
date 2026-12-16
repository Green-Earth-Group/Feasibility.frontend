import { cookies, headers } from "next/headers";
import { backendUrl } from "./startContext";

/**
 * The backend answers a page it will not render (an unknown project, order, lead or review) with its JSON error
 * and a 404, which the browser shows as is. This app's not-found view for those pages shows the same: it asks the
 * backend for the same path (src/middleware.ts passes it as x-page-path) and returns its JSON error, if it sent one.
 */
export async function backendErrorBody(fetcher: typeof fetch = fetch): Promise<string> {
  const path = (await headers()).get("x-page-path") ?? "";
  if (!/^\/[A-Za-z0-9_\-/]{1,200}$/.test(path)) return "";
  try {
    const cookie = (await cookies()).toString();
    const res = await fetcher(`${backendUrl()}${path}`, {
      headers: { Accept: "text/html", ...(cookie ? { Cookie: cookie } : {}) },
      cache: "no-store",
      redirect: "manual",
    });
    if (res.status < 400 || !(res.headers.get("content-type") ?? "").includes("application/json")) return "";
    return await res.text();
  } catch {
    return "";
  }
}
