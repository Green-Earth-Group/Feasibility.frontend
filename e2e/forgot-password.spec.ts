import { expect, test } from "@playwright/test";

/** "Forgot password", end to end against the real backend. Uses a reserved example.com address: nothing is sent. */

test("is this app's page with the original title and headers", async ({ page }) => {
  const res = await page.goto("/forgot-password");
  await expect(page).toHaveTitle("Forgot password · Feasibility.Earth");
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  const h = res!.headers();
  expect(h["cache-control"]).toBe("no-store");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("checks the address before calling the API", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill("no-at-sign");
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  await expect(page.getByText("Enter an email address like name@example.org.")).toBeVisible();
});

test("asks the backend for a reset link and shows its answer", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill("nobody-e2e@example.com");
  const answer = page.waitForResponse("**/api/auth/password-reset/request");
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  const res = await answer;
  if (res.ok()) {
    await expect(page.getByRole("heading", { name: "Check your email." })).toBeVisible();
    await expect(page.locator("#sentMessage")).not.toBeEmpty();
  } else {
    // The backend can refuse (rate limit, Turnstile): then its message shows in the banner, as before.
    await expect(page.locator("#errorBanner")).toBeVisible();
  }
});
