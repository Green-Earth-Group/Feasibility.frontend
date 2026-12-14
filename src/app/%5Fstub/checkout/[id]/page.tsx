import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readStub } from "@/components/order/orderPages";
import { StripeStubPage } from "@/components/pages/StripeStubPage";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

/**
 * /_stub/checkout/{session}: staging only. The backend mounts its Stripe stub only with ORDERS_STRIPE_STUB (never
 * live); anywhere else, and for a session it does not know, it answers 404 and so does this page. (The folder is
 * %5Fstub: a folder starting with "_" is private in the App Router.)
 */
export default async function StubCheckout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,300}$/.test(id)) notFound();
  const page = await fetchBackendPage(`/_stub/checkout/${id}`, (await cookies()).toString() || null);
  if (page.location) redirect(page.location);
  const stub = page.status === 200 ? readStub(page.root) : null;
  if (!stub) notFound();
  return <StripeStubPage view={stub} />;
}
