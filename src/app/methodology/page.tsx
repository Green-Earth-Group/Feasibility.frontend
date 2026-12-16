import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { MethodologyPage } from "@/components/pages/MethodologyPage";
import { readIdentity } from "@/components/workspace/identity";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata = { title: "VM0047 Methodology · Feasibility.Earth" };
export const dynamic = "force-dynamic";

export default async function Methodology() {
  const page = await fetchBackendPage("/methodology", (await cookies()).toString());
  if (page.location) redirect(page.location);
  if (page.status !== 200 || !page.root) notFound();
  const content = page.root.querySelector(".mth-content");
  if (!content) notFound();
  // Script-free by construction: the template has none here; drop any anyway.
  content.querySelectorAll("script").forEach((s) => s.remove());
  return <MethodologyPage identity={readIdentity(page.root)} content={content.innerHTML} />;
}
