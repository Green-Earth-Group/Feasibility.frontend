import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { StaffPage } from "@/components/pages/StaffPage";
import { SITE } from "@/lib/config";
import { sessionState } from "@/lib/session";

export const metadata: Metadata = { title: "Staff account · Feasibility.Earth" };

/** GET /staff: only for a staff session (anyone else goes to sign-in, or their own page). */
export default async function Staff() {
  const session = await sessionState((await headers()).get("cookie"));
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect(session.home);
  return <StaffPage support={SITE.support} privacyUrl={SITE.privacyUrl} />;
}
