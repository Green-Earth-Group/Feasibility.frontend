import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readAdminReviews } from "@/components/admin/read";
import { AdminReviewsPage } from "@/components/pages/AdminReviewsPage";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

/** The backend's /admin/reviews decides who sees it and renders both lists; this app reads them back. */
export default async function AdminReviews() {
  const page = await fetchBackendPage("/admin/reviews", (await cookies()).toString());
  if (page.location) redirect(page.location);
  if (page.status !== 200 || !page.root.querySelector("#aoRfpTitle")) notFound();
  return <AdminReviewsPage identity={readIdentity(page.root)} data={readAdminReviews(page.root)} />;
}
