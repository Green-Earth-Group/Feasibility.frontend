import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { ReportsView } from "@/components/reports/ReportsView";
import { SITE } from "@/lib/config";
import { readReportQuery, reportQueryString } from "@/lib/reports";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Reports · Feasibility.Earth" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * GET /reports: the feasibility report of each of a client's projects. Without a session the visitor signs in and
 * comes back here, filters included. A customer has no project workspace (their released reports are in their
 * orders): they go to their own home. The rows load in the browser from the API, which checks the session again.
 */
export default async function Reports({ searchParams }: { searchParams: SearchParams }) {
  const query = readReportQuery(toParams(await searchParams));
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent(`/reports${reportQueryString(query)}`)}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  if (session.role === "customer") redirect(session.home);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <ReportsView support={SITE.support} privacyUrl={SITE.privacyUrl} initialQuery={query} />
    </>
  );
}

function toParams(given: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(given)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string") params.set(key, first);
  }
  return params;
}
