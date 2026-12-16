import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { MethodologyView } from "@/components/methodology/MethodologyView";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "VM0047 methodology · Feasibility.Earth" };

/**
 * GET /methodology: the screening criteria and how each analysis relates to VM0047, for clients (and staff), as the
 * backend's page was. Without a session the visitor signs in and comes back here; a customer goes to their own home.
 */
export default async function Methodology() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent("/methodology")}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  if (session.role === "customer") redirect(session.home);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <MethodologyView support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
