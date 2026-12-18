import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { OrdersView } from "@/components/account/OrdersView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Your orders · Feasibility.Earth" };

/**
 * GET /account/orders: the signed-in account's orders, for clients and customers alike. Without a session the visitor signs
 * in and comes back here. Staff work in the admin app: they go to their own home. The orders load in the
 * browser from the API, which checks the session and scopes every read to the account again.
 */
export default async function AccountPage() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent("/account/orders")}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <OrdersView role={session.role} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
