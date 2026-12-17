import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ActivityView } from "@/components/account/ActivityView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Activity · Feasibility.Earth" };

/**
 * GET /account/activity (FET-86): the signed-in account's own activity, for clients and customers alike. Without a
 * session the visitor signs in and comes back here. Staff see everyone's activity in the admin app: they go to their
 * own home. The lines load in the browser from the API, which checks the session and scopes every read again.
 */
export default async function AccountActivityPage() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent("/account/activity")}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <ActivityView role={session.role} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
