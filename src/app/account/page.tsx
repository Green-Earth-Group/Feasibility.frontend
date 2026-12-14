import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readAccount } from "@/components/account/account";
import { AccountPage } from "@/components/pages/AccountPage";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const metadata: Metadata = { title: "Your orders · Feasibility.Earth" };

/** /account: the backend decides (sign-in, an admin goes to /admin/orders) and lists the orders; this app renders it. */
export default async function Account() {
  const page = await fetchBackendPage("/account", (await cookies()).toString() || null);
  if (page.location) redirect(page.location);
  if (page.status !== 200) notFound();
  return <AccountPage view={readAccount(page.root)} />;
}
