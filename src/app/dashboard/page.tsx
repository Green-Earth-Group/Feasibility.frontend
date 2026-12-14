import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readMethodOverride } from "@/components/projects/methodOverride";
import { DashboardPage } from "@/components/pages/DashboardPage";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata = { title: "Overview · Feasibility.Earth" };
export const dynamic = "force-dynamic";

/** The backend's /dashboard decides who sees it and what the account may do; the figures load in the browser. */
export default async function Dashboard() {
  const page = await fetchBackendPage("/dashboard", (await cookies()).toString());
  if (page.location) redirect(page.location);
  if (page.status !== 200 || !page.root) notFound();
  return <DashboardPage identity={readIdentity(page.root)} override={readMethodOverride(page.root)} />;
}
