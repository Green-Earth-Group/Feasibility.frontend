import type { Metadata } from "next";
import { cookies } from "next/headers";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { AdminReviewPage } from "@/components/pages/AdminReviewPage";
import { readReview } from "@/components/review/boot";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** One backend request per page view (the title and the page both read it). */
const load = cache(async (id: string) => {
  if (!ID.test(id)) notFound();
  const page = await fetchBackendPage(`/admin/projects/${id}/review`, (await cookies()).toString());
  if (page.location) redirect(page.location);
  const review = page.status === 200 && page.root ? readReview(page.root) : null;
  if (!review) notFound();
  return { page, review };
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { review } = await load((await params).id);
  return { title: `${review.title} · Feasibility.Earth admin` };
}

/** The backend's own /admin/projects/{id}/review decides who sees it (admins) and which project has a review. */
export default async function AdminReview({ params }: { params: Promise<{ id: string }> }) {
  const { page, review } = await load((await params).id);
  return <AdminReviewPage identity={readIdentity(page.root)} data={review} />;
}
