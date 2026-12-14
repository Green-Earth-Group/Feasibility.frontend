import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readAdminOrders } from "@/components/admin/read";
import { AdminOrdersPage } from "@/components/pages/AdminOrdersPage";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

/** The backend's /admin/orders decides who sees it (admins; others are redirected) and renders the tab's rows. */
export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  const key = typeof tab === "string" ? tab : "";
  const path = key ? `/admin/orders?tab=${encodeURIComponent(key)}` : "/admin/orders";
  const page = await fetchBackendPage(path, (await cookies()).toString());
  if (page.location) redirect(page.location);
  if (page.status !== 200 || !page.root.querySelector(".ao-tabs")) notFound();
  return <AdminOrdersPage identity={readIdentity(page.root)} data={readAdminOrders(page.root)} />;
}
