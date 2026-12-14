import { expect, test } from "@playwright/test";

/**
 * Sign-in, end to end: this app's /login page, through the proxy, against the real backend.
 * The real sign-in runs only with E2E_EMAIL and E2E_PASSWORD set (an account on the backend's own database; put
 * them in .env.local, never in the repo).
 */
const EMAIL = process.env.E2E_EMAIL;
const PASSWORD = process.env.E2E_PASSWORD;

test.describe("sign-in page", () => {
  test("is this app's page, with the original title and heading", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveTitle("Sign in · Feasibility.Earth");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in." })).toBeVisible();
    expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  });

  test("asks for the address before calling the API", async ({ page }) => {
    let called = false;
    page.on("request", (r) => {
      if (r.url().includes("/api/auth/")) called = true;
    });
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Enter your email address.")).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeFocused();
    expect(called).toBe(false);
  });

  test("shows the backend's refusal for an unknown account", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill("nobody-e2e@example.com");
    await page.getByLabel("Password", { exact: true }).fill("not-a-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    const alert = page.locator("#errorBanner");
    await expect(alert).toHaveText("Invalid email or password.");
    await expect(alert).toBeFocused();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("the eye shows and hides the password", async ({ page }) => {
    await page.goto("/login");
    const pw = page.getByLabel("Password", { exact: true });
    await pw.fill("secret-value");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(pw).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(pw).toHaveAttribute("type", "password");
  });

  test("drops ?notice= from the address after showing it", async ({ page }) => {
    await page.goto("/login?notice=signed_out");
    await expect(page.getByText("You are signed out.")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("ignores an off-site next", async ({ page, baseURL }) => {
    test.skip(!EMAIL || !PASSWORD, "set E2E_EMAIL and E2E_PASSWORD");
    await page.goto("/login?next=//evil.example");
    await page.getByLabel("Email address").fill(EMAIL!);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
    expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
    expect(page.url()).not.toContain("evil.example");
  });

  test("signs in and lands in the app with the session cookie", async ({ page, context, baseURL }) => {
    test.skip(!EMAIL || !PASSWORD, "set E2E_EMAIL and E2E_PASSWORD");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(EMAIL!);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
    expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
    const cookies = await context.cookies(baseURL!);
    expect(cookies.some((c) => c.httpOnly)).toBe(true);
    const stored = await page.evaluate(() => [localStorage.getItem("access_token"), sessionStorage.getItem("access_token")]);
    expect(stored).toEqual([null, null]);
  });
});
