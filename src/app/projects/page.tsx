import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ProjectsPage } from "@/components/pages/ProjectsPage";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata = { title: "Projects Inventory · Feasibility.Earth" };
export const dynamic = "force-dynamic";

/** The backend's /projects decides who sees it; the list loads in the browser. */
export default async function Projects() {
  const page = await fetchBackendPage("/projects", (await cookies()).toString());
  if (page.location) redirect(page.location);
  if (page.status !== 200) notFound();
  return <ProjectsPage />;
}
