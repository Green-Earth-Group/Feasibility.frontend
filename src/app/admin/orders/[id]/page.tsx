import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readAdminOrderHead } from "@/components/admin/read";
import { AdminOrderPage } from "@/components/pages/AdminOrderPage";
import { readOrderAdmin } from "@/components/project/panels/read";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

/** The backend's /admin/orders/{id} decides who sees it and renders the "Customer order" panel; this app reads it back. */
export default async function AdminOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const page = await fetchBackendPage(`/admin/orders/${id}`, (await cookies()).toString());
  if (page.location) redirect(page.location);
  const panel = page.status === 200 ? readOrderAdmin(page.root) : null;
  if (!panel) notFound();
  return <AdminOrderPage identity={readIdentity(page.root)} head={readAdminOrderHead(page.root)} panel={panel} />;
}
