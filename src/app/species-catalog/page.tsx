import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { SpeciesCatalogPage } from "@/components/pages/SpeciesCatalogPage";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata = { title: "Species Catalog · Feasibility.Earth" };
export const dynamic = "force-dynamic";

/** The backend's /species-catalog decides who may see it (admins only, FET-75); the list comes from /api/species-catalog. */
export default async function SpeciesCatalog() {
  const page = await fetchBackendPage("/species-catalog", (await cookies()).toString());
  if (page.location) redirect(page.location);
  if (page.status !== 200 || !page.root) notFound();
  return <SpeciesCatalogPage identity={readIdentity(page.root)} />;
}
