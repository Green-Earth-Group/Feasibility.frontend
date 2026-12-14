import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readCustomerOrder, readNotice } from "@/components/order/orderPages";
import { CustomerOrderPage } from "@/components/pages/CustomerOrderPage";
import { OrderNoticePage } from "@/components/pages/OrderNoticePage";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

/**
 * /account/orders/{id}: one order of the signed-in account. The backend decides (sign-in, the account's own order;
 * an admin goes to the project) and renders it; this app reads it back. "We could not find this order." is its
 * notice, rendered here too.
 */
export default async function AccountOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const page = await fetchBackendPage(`/account/orders/${id}`, (await cookies()).toString() || null, fetch, [200, 404]);
  if (page.location) redirect(page.location);
  if (page.status === 200) {
    const order = readCustomerOrder(page.root);
    if (order) return <CustomerOrderPage view={order} />;
  }
  const notice = page.status === 200 || page.status === 404 ? readNotice(page.root) : null;
  if (!notice) notFound();
  return <OrderNoticePage view={notice} />;
}
