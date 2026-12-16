import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";

// The same .env / .env.local files Next.js reads (E2E_EMAIL, E2E_PASSWORD, BACKEND_URL).
loadEnvConfig(process.cwd());

/**
 * e2e and visual parity tests. They need the FastAPI backend running (BACKEND_URL, default http://localhost:8000):
 * this app proxies /api to it, and the parity tests compare each page with the backend's own server-rendered page.
 */
const PORT = Number(process.env.PORT ?? 3100);
export const WEB_URL = process.env.WEB_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./e2e/session.ts",
  use: {
    baseURL: WEB_URL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.WEB_URL
    ? undefined
    : {
        command: `npm run build && npx next start -p ${PORT}`,
        url: `${WEB_URL}/`,
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
      },
});
