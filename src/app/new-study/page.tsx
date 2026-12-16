import type { Metadata } from "next";
import { headers } from "next/headers";
import { OrderStartView } from "@/components/orders/OrderStartView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Start a new study · Feasibility.Earth" };

/**
 * "/" with ?study= or ?code= (src/middleware.ts rewrites it here, keeping the address): the order form's first step in
 * the console's design. Anyone may order, signed in or not; a signed-in visitor sees their own menu. "?edit=" (change an
 * order's details) is still the backend's form.
 */
export default async function NewStudy({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await sessionState((await headers()).get("cookie"));
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
  }
  const search = query.toString() ? `?${query.toString()}` : "";
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <OrderStartView search={search} signedIn={!!session} menu={session?.role === "customer" ? "customer" : "client"} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
