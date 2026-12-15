import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { StartClosedPage } from "@/components/pages/StartClosedPage";
import { StartProjectPage } from "@/components/pages/StartProjectPage";
import { SUBMIT_DESCRIPTION, SUBMIT_TITLE, SubmitProjectPage } from "@/components/pages/SubmitProjectPage";
import { fetchStartContext, servedHere } from "@/lib/api/startContext";
import { fetchSubmitContext } from "@/lib/api/submitContext";

type Search = Promise<Record<string, string | string[] | undefined>>;

function queryString(q: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) params.append(k, one);
  const s = params.toString();
  return s ? `?${s}` : "";
}

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  try {
    const start = await fetchStartContext(queryString(await searchParams), (await cookies()).toString() || null);
    if (start.page === "submit_project") return { title: SUBMIT_TITLE, description: SUBMIT_DESCRIPTION, other: { "theme-color": "#E04020" } };
  } catch {
    /* the page itself reports the failure */
  }
  return { title: "Start your feasibility study · Feasibility.Earth" };
}

/**
 * GET /: the start page. The middleware has already sent every state this app does not render yet to the
 * backend, so here it is orders closed, the short step 1 of a new order, or the free submission page.
 */
export default async function Start({ searchParams }: { searchParams: Search }) {
  const cookie = (await cookies()).toString();
  const start = await fetchStartContext(queryString(await searchParams), cookie || null);
  if (start.page === "submit_project") {
    const submit = await fetchSubmitContext(queryString(await searchParams), cookie || null);
    if (submit) return <SubmitProjectPage context={submit} />;
  }
  if (!servedHere(start)) throw new Error("start page state not served here; the middleware should have rewritten it");
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return start.context.orders_open ? <StartProjectPage context={start.context} nonce={nonce} /> : <StartClosedPage context={start.context} />;
}
