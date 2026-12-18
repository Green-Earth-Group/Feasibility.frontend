import { headers } from "next/headers";
import type { ReactNode } from "react";
import { DashboardFrame } from "@/components/dashboard/DashboardShell";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

/**
 * The signed-in pages (FET-88): the dashboard, projects, reports, methodology and the account pages share one frame,
 * so the sidebar stays on screen while the visitor moves between them and only the page changes. The group's
 * parentheses keep it out of the addresses. Each page still checks the session and sends a visitor who may not be
 * there elsewhere; this only picks whose menu to draw first (a customer's, or a client's).
 */
export default async function SignedInLayout({ children }: { children: ReactNode }) {
  const session = await sessionState((await headers()).get("cookie"));
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <DashboardFrame menu={session?.role === "customer" ? "customer" : "client"} support={SITE.support} privacyUrl={SITE.privacyUrl}>
        {children}
      </DashboardFrame>
    </>
  );
}
