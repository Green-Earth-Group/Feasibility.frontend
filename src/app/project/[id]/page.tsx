import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ProjectView } from "@/components/projects/ProjectView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { isProjectId } from "@/lib/project";
import { sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Project · Feasibility.Earth" };

/**
 * GET /project/{id}: one project for a client (the backend's page still serves /project/{id}?view=… for the views not
 * ported yet, next.config.ts). Without a session the visitor signs in and comes back here; a customer goes to their
 * own home. The project loads in the browser from the API, which checks the session and the ownership again.
 */
export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent(isProjectId(id) ? `/project/${id}` : "/projects-list")}`);
  if (session.role === "customer") redirect(session.home);
  if (!isProjectId(id)) redirect("/projects-list");
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <ProjectView id={id} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
