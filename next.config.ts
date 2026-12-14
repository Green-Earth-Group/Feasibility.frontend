import type { NextConfig } from "next";

/**
 * The FastAPI backend (feasibility-earth-app). Every API call goes through this app's own origin and is
 * proxied here, so the backend's sign-in cookie and its Origin checks (src/middlewares/origin_check.py) keep
 * working: the browser only ever talks to one origin. Add this app's origin (e.g. http://localhost:3000) to the
 * backend's SECURITY_TRUSTED_ORIGINS.
 */
const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` },
      { source: "/version", destination: `${BACKEND_URL}/version` },
    ];
  },
};

export default nextConfig;
