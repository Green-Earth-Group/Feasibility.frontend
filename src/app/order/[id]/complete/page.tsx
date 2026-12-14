import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readOrderComplete } from "@/components/order/complete";
import { OrderCompletePage } from "@/components/pages/OrderCompletePage";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata: Metadata = { title: "Order received · Feasibility.Earth" };
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * /order/{id}/complete?session_id=: back from Stripe. The backend retrieves the session and applies it (as its
 * webhook would) when its page is asked, as this visitor; this app renders what it answered.
 */
export default async function OrderComplete({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  const session = (await searchParams).session_id;
  const query = typeof session === "string" && session ? `?session_id=${encodeURIComponent(session)}` : "";
  const page = await fetchBackendPage(`/order/${encodeURIComponent(id)}/complete${query}`, (await cookies()).toString() || null);
  if (page.location) redirect(page.location);
  if (page.status !== 200) notFound();
  return <OrderCompletePage view={readOrderComplete(page.root)} />;
}
