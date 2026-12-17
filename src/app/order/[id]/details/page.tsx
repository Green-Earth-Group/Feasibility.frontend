import type { Metadata } from "next";
import { headers } from "next/headers";
import { OrderDetailsView } from "@/components/orders/OrderDetailsView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Your details · Feasibility.Earth" };

/**
 * /order/{id}/details: "Your details", step 3 of an order started on the short step 1, in the console's design. The
 * backend decides who may see and save it (the order's draft cookie, and for an account's order that account).
 */
export default async function OrderDetails({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, cookie] = await Promise.all([params, headers().then((h) => h.get("cookie"))]);
  const session = await sessionState(cookie);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <OrderDetailsView publicId={id} signedIn={!!session} menu={session?.role === "customer" ? "customer" : "client"} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
