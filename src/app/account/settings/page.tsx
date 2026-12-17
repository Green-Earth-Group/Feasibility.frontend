import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountSettingsView } from "@/components/account/AccountSettingsView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { STAFF_PAGE, sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Your account · Feasibility.Earth" };

/**
 * GET /account/settings: the signed-in holder's name and password, for clients and customers alike. Without a session the
 * visitor signs in and comes back here. Staff work in the admin app: they go to their own home. The account loads
 * in the browser from the API, which checks the session again on every read and change.
 */
export default async function AccountSettingsPage() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect(`/login?next=${encodeURIComponent("/account/settings")}`);
  if (session.role === "admin") redirect(STAFF_PAGE);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <AccountSettingsView role={session.role} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
