import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readMethodOverride } from "@/components/projects/methodOverride";
import { ProjectListPage } from "@/components/pages/ProjectListPage";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata = { title: "Projects · Feasibility.Earth" };
export const dynamic = "force-dynamic";

/** The backend's /projects-list decides who sees it and what the account may do; the list loads in the browser. */
export default async function ProjectsList() {
  const page = await fetchBackendPage("/projects-list", (await cookies()).toString());
  if (page.location) redirect(page.location);
  if (page.status !== 200 || !page.root) notFound();
  return <ProjectListPage identity={readIdentity(page.root)} override={readMethodOverride(page.root)} />;
}
