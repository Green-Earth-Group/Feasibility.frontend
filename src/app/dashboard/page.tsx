import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardView } from "@/components/dashboard/DashboardView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Overview · Feasibility.Earth" };

/**
 * GET /dashboard: a client's overview (the backend's dashboard page stays for staff, on the admin app). Without a
 * session the visitor signs in and comes back here. A customer has no project workspace: they go to their own home
 * (their orders), as the backend's page sends them. The figures themselves load in the browser from the API, which
 * checks the session again on every call.
 */
export default async function Dashboard() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect("/login?next=%2Fdashboard");
  if (session.role === "admin") redirect(STAFF_PAGE);
  if (session.role === "customer") redirect(session.home);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <DashboardView support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
