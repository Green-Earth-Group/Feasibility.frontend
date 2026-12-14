import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ReportsPage } from "@/components/pages/ReportsPage";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata = { title: "Reports · Feasibility.Earth" };
export const dynamic = "force-dynamic";

/** The backend's /reports decides who may see it; the list comes from /api/report/list in the browser. */
export default async function Reports() {
  const page = await fetchBackendPage("/reports", (await cookies()).toString());
  if (page.location) redirect(page.location);
  if (page.status !== 200 || !page.root) notFound();
  return <ReportsPage identity={readIdentity(page.root)} />;
}
