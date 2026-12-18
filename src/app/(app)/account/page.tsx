import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountHomeView } from "@/components/account/AccountHomeView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Overview · Feasibility.Earth" };

/**
 * GET /account: the signed-in account's overview of its orders, where a customer lands after signing in (the backend's
 * home for a customer, src/utils/roles.py CUSTOMER_HOME). Without a session the visitor signs in and comes back here.
 * Staff work in the admin app: they go to their own home. The orders load in the browser from the API, which checks
 * the session and scopes every read to the account again. The name and password are at /account/settings.
 */
export default async function AccountHomePage() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent("/account")}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <AccountHomeView role={session.role} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
