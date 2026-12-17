import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

/**
 * The FastAPI backend (feasibility-earth-app). Every API call goes through this app's own origin and is
 * proxied here, so the backend's sign-in cookie and its Origin checks (src/middlewares/origin_check.py) keep
 * working: the browser only ever talks to one origin. Add this app's origin (e.g. http://localhost:3000) to the
 * backend's SECURITY_TRUSTED_ORIGINS.
 */
const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // This folder is the project root (a lockfile further up the disk is not ours).
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  poweredByHeader: false,
  // A self-contained server (.next/standalone/server.js) with only the files it needs: what the Docker image runs.
  // `next dev` and `next start` are unaffected.
  output: "standalone",
  // No dev-tools badge: it styles itself with inline <style> tags, which the pages' CSP (style-src 'self',
  // src/lib/securityHeaders.ts) blocks, so it showed as a bare grey box in the corner. Build errors still show in
  // the terminal. Production never had the badge.
  devIndicators: false,
  async rewrites() {
    return {
      // The backend's project page keeps the views the client app has not ported yet (each analysis's results, the
      // report preview and dialog): /project/{id}?view=… opens one of them there (static/js/project_detail.js).
      beforeFiles: [{ source: "/project/:id", has: [{ type: "query", key: "view" }], destination: `${BACKEND_URL}/project/:id` }],
      afterFiles: [
        { source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` },
        { source: "/version", destination: `${BACKEND_URL}/version` },
      ],
      // Pages not ported yet (the dashboard, projects, orders…) and their scripts are still the backend's: any path
      // this app has no page or file for is served by it, on this origin. Each port takes its path over.
      fallback: [{ source: "/:path*", destination: `${BACKEND_URL}/:path*` }],
    };
  },
};

export default nextConfig;
