import { PageLoading } from "@/components/dashboard/DashboardShell";

/** While the next account page loads (one /account page to another), the frame stays and its page area shows a placeholder (FET-88). */
export default function Loading() {
  return <PageLoading />;
}
