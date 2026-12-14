import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readAdminLead } from "@/components/admin/read";
import { AdminLeadPage } from "@/components/pages/AdminLeadPage";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

/** The backend's /admin/leads/{id} decides who sees it and renders the kept lead; this app reads it back. */
export default async function AdminLead({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const page = await fetchBackendPage(`/admin/leads/${id}`, (await cookies()).toString());
  if (page.location) redirect(page.location);
  const lead = page.status === 200 ? readAdminLead(page.root) : null;
  if (!lead) notFound();
  return <AdminLeadPage identity={readIdentity(page.root)} lead={lead} />;
}
