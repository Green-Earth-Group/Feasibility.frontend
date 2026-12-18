import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountOrderView } from "@/components/account/AccountOrderView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Your order · Feasibility.Earth" };

/**
 * GET /account/orders/{id}: one order of the signed-in account. Without a session the visitor signs in and comes back
 * here; staff work in the admin app. The order loads in the browser from the API, which checks the session and
 * scopes the read to the account again.
 */
export default async function AccountOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, cookie] = await Promise.all([params, headers().then((h) => h.get("cookie"))]);
  const session = await sessionState(cookie);
  if (!session) redirect(`/login?next=${encodeURIComponent(`/account/orders/${encodeURIComponent(id)}`)}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <AccountOrderView publicId={id} role={session.role} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
