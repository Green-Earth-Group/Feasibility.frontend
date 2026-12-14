import type { Metadata } from "next";
import { cookies } from "next/headers";
import { StartClosedPage } from "@/components/pages/StartClosedPage";
import { fetchStartContext, servedHere } from "@/lib/api/startContext";

export const metadata: Metadata = { title: "Start your feasibility study · Feasibility.Earth" };

type Search = Promise<Record<string, string | string[] | undefined>>;

function queryString(q: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) params.append(k, one);
  const s = params.toString();
  return s ? `?${s}` : "";
}

/**
 * GET /: the start page. The middleware has already sent every state this app does not render yet to the
 * backend, so here the backend's context says orders are closed.
 */
export default async function Start({ searchParams }: { searchParams: Search }) {
  const cookie = (await cookies()).toString();
  const start = await fetchStartContext(queryString(await searchParams), cookie || null);
  if (!servedHere(start)) throw new Error("start page state not served here; the middleware should have rewritten it");
  return <StartClosedPage context={start.context} />;
}
