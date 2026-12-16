import type { Metadata } from "next";
import { headers } from "next/headers";
import { OrderStepView } from "@/components/orders/OrderStepView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Method and study · Feasibility.Earth" };

/**
 * /order/{id}: step 2 of an order (the method check, the study, on to Stripe) in the console's design. The backend
 * decides who may see the order (its draft cookie, or its signed-in owner); /order/{id}/details and /complete are
 * still the backend's pages.
 */
export default async function OrderStep({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, query, cookie] = await Promise.all([params, searchParams, headers().then((h) => h.get("cookie"))]);
  const session = await sessionState(cookie);
  const search = query.checkout === "cancelled" ? "?checkout=cancelled" : "";
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <OrderStepView publicId={id} search={search} signedIn={!!session} menu={session?.role === "customer" ? "customer" : "client"} support={SITE.support} privacyUrl={SITE.privacyUrl} />
    </>
  );
}
