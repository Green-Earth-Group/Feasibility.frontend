import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ReportsView } from "@/components/account/ReportsView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Reports · Feasibility.Earth" };

/**
 * GET /account/reports: a customer's released reports, in one place. Without a session the visitor signs in and comes
 * back here. A client's reports are their workspace's (/reports) and staff work in the admin app: each goes to their
 * own page. The reports load in the browser from GET /api/account/orders, which checks the session and reads only
 * this account's orders.
 */
export default async function AccountReportsPage() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent("/account/reports")}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  if (session.role === "client") redirect("/reports");
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <ReportsView support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
