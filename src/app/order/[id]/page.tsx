import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readChoose, readNotice } from "@/components/order/orderPages";
import { OrderChoosePage } from "@/components/pages/OrderChoosePage";
import { OrderNoticePage } from "@/components/pages/OrderNoticePage";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * /order/{id}: step 2 of an order. The backend decides (the draft cookie or the signed-in owner, orders open, the
 * order still open; a paid order's owner goes to its page) and renders it; this app reads it back. Its notices
 * (closed, not found, already paid) are rendered here too.
 */
export default async function Order({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const cancelled = (await searchParams).checkout === "cancelled" ? "?checkout=cancelled" : "";
  const page = await fetchBackendPage(`/order/${id}${cancelled}`, (await cookies()).toString() || null, fetch, [200, 404]);
  if (page.location) redirect(page.location);
  if (page.status === 200) {
    const choose = readChoose(page.root);
    if (choose) return <OrderChoosePage view={choose} />;
  }
  const notice = page.status === 200 || page.status === 404 ? readNotice(page.root) : null;
  if (!notice) notFound();
  return <OrderNoticePage view={notice} />;
}
