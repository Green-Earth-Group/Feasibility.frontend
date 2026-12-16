import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ProjectPage } from "@/components/pages/ProjectPage";
import { readExtras, readProjectData } from "@/components/project/data";
import { readNetScreen, readOrderAdmin, readZones } from "@/components/project/panels/read";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata = { title: "Project Detail · Feasibility.Earth" };
export const dynamic = "force-dynamic";

/** The backend's own /project/{id} decides who sees it and renders the project; this app reads it back. */
export default async function Project({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const page = await fetchBackendPage(`/project/${id}`, (await cookies()).toString());
  if (page.location) redirect(page.location);
  const project = page.status === 200 && page.root ? readProjectData(page.root) : null;
  if (!project) notFound();
  return <ProjectPage identity={readIdentity(page.root)} initial={project} extras={readExtras(page.root)} panels={{ orderAdmin: readOrderAdmin(page.root), zones: readZones(page.root), netScreen: readNetScreen(page.root) }} />;
}
