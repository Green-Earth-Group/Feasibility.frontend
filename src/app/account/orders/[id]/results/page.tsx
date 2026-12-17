import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountResultsView } from "@/components/account/AccountResultsView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { PROJECT_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Your results · Feasibility.Earth" };

/**
 * GET /account/orders/{id}/results (FET-83): the released study of one order of the signed-in account. Without a
 * session the visitor signs in and comes back here; staff work in the admin app. The results load in the browser from
 * the API, which checks the session, the order's owner and the release again.
 */
export default async function AccountResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, cookie] = await Promise.all([params, headers().then((h) => h.get("cookie"))]);
  const session = await sessionState(cookie);
  if (!session) redirect(`/login?next=${encodeURIComponent(`/account/orders/${encodeURIComponent(id)}/results`)}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  return (
    <>
      <Stylesheets sheets={PROJECT_SHEETS} />
      <AccountResultsView publicId={id} role={session.role} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
