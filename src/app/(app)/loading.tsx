import { PageLoading } from "@/components/dashboard/DashboardShell";

/** While the next signed-in page loads, the frame stays and its page area shows a placeholder (FET-88). */
export default function Loading() {
  return <PageLoading />;
}
