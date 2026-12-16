import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NewProjectView } from "@/components/projects/NewProjectView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "New project · Feasibility.Earth" };

/**
 * GET /projects/new: a new project on a page of its own (it replaces the backend's modal for clients). Without a
 * session the visitor signs in and comes back here; a customer goes to their own home, as on the other client pages.
 */
export default async function NewProject() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect("/login?next=%2Fprojects%2Fnew");
  if (session.role === "admin") redirect(STAFF_PAGE);
  if (session.role === "customer") redirect(session.home);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <NewProjectView support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
