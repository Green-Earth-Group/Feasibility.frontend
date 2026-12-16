import type { Metadata } from "next";
import { headers } from "next/headers";
import { OrderCompleteView } from "@/components/orders/OrderCompleteView";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { SITE } from "@/lib/config";
import { sessionIdOf } from "@/lib/orderComplete";
import { sessionState } from "@/lib/session";
import { DASHBOARD_SHEETS } from "@/lib/stylesheets";

export const metadata: Metadata = { title: "Order received · Feasibility.Earth" };

/**
 * /order/{id}/complete?session_id=…: where Stripe sends the buyer back (the backend's ORDERS_PUBLIC_URL). The backend
 * decides what this browser may see (GET /api/order/{id}/complete); a staff session is not sent away here, since the
 * page shows only what the server allows for that order.
 */
export default async function OrderComplete({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, query, cookie] = await Promise.all([params, searchParams, headers().then((h) => h.get("cookie"))]);
  const session = await sessionState(cookie);
  return (
    <>
      <Stylesheets sheets={DASHBOARD_SHEETS} />
      <OrderCompleteView
        publicId={id}
        sessionId={sessionIdOf(query.session_id)}
        signedIn={!!session && session.role !== "admin"}
        menu={session?.role === "customer" ? "customer" : "client"}
        support={SITE.support}
        privacyUrl={SITE.privacyUrl}
      />
    </>
  );
}
