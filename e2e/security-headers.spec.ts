import { expect, test } from "@playwright/test";

/** This app's own pages send the backend's security headers, and still work under them. */

test("GET /login sends the CSP, no-store and the hardening headers", async ({ request }) => {
  const res = await request.get("/login");
  const h = res.headers();
  expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(h["content-security-policy"]).toContain("style-src 'self'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["content-security-policy"]).not.toContain("unsafe-inline");
  expect(h["cache-control"]).toBe("no-store");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("each response gets a fresh nonce", async ({ request }) => {
  const nonce = async () => /nonce-([^']+)'/.exec((await request.get("/login")).headers()["content-security-policy"])![1];
  expect(await nonce()).not.toBe(await nonce());
});

/** Every page this app owns, each with something that only works once React runs. */
const OWN_PAGES: Array<{ path: string; interact: (page: import("@playwright/test").Page) => Promise<void> }> = [
  {
    path: "/",
    interact: async (page) => {
      await page.getByRole("link", { name: "Skip to the form" }).focus();
    },
  },
  {
    path: "/login",
    interact: async (page) => {
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByText("Enter your email address.")).toBeVisible();
    },
  },
  {
    path: "/forgot-password",
    interact: async (page) => {
      await page.getByRole("button", { name: "Email me a reset link" }).click();
      await expect(page.getByText("Enter an email address like name@example.org.")).toBeVisible();
    },
  },
  {
    path: "/reset-password#token=e2e-fake-token",
    interact: async (page) => {
      await page.getByRole("button", { name: "Change password" }).click();
      await expect(page.getByText("Use at least 12 characters.")).toBeVisible();
    },
  },
  {
    path: "/link?t=e2e-fake-token",
    interact: async (page) => {
      await expect(page.locator("#stateInvalid")).toBeVisible(); // checked with the backend, rendered by React
    },
  },
];

for (const { path, interact } of OWN_PAGES) {
  test(`${path} runs under its CSP with no violations`, async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (m) => {
      if (/Content Security Policy|Refused to/.test(m.text())) violations.push(m.text());
    });
    const res = await page.goto(path);
    expect(res!.headers()["content-security-policy"]).toContain("'strict-dynamic'");
    await interact(page); // React is running
    expect(violations).toEqual([]);
  });
}
