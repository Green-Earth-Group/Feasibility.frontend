import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ProjectsView } from "@/components/projects/ProjectsView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { readQuery, queryString } from "@/lib/projects";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Projects · Feasibility.Earth" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * GET /projects-list: a client's projects (the backend's list page stays for staff, on the admin app). Without a
 * session the visitor signs in and comes back here, filters included. A customer has no project workspace: they go
 * to their own home. The rows load in the browser from the API, which checks the session again on every call.
 */
export default async function ProjectsList({ searchParams }: { searchParams: SearchParams }) {
  const query = readQuery(toParams(await searchParams));
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent(`/projects-list${queryString(query)}`)}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  if (session.role === "customer") redirect(session.home);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <ProjectsView support={SITE.support} privacyUrl={SITE.privacyUrl} initialQuery={query} />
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
