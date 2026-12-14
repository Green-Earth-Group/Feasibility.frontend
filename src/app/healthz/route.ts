import { checkBackend } from "@/lib/health";

export const dynamic = "force-dynamic";

/**
 * GET /healthz: this app is up, and the backend it proxies to answers as a healthy one does (src/lib/health.ts).
 * 200 when every check passes, 503 otherwise. Public, never cached; it says nothing about any account.
 */
export async function GET() {
  const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8000";
  const report = await checkBackend(backendUrl);
  return Response.json(
    { app: "ok", backend: report },
    { status: report.ok ? 200 : 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );
}
