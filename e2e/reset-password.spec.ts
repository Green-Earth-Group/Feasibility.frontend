import { expect, test } from "@playwright/test";

/** "Choose a new password", end to end against the real backend, with a made-up token (it changes nothing). */

test("sends no Referer, is never cached or indexed", async ({ page }) => {
  const res = await page.goto("/reset-password");
  const h = res!.headers();
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["x-robots-tag"]).toBe("noindex, nofollow");
  expect(h["cache-control"]).toBe("no-store");
  await expect(page).toHaveTitle("Choose a new password · Feasibility.Earth");
});

test("without a token says the link does not work", async ({ page }) => {
  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "This link does not work." })).toBeVisible();
});

test("takes the token out of the address bar", async ({ page }) => {
  await page.goto("/reset-password#token=e2e-fake-token");
  await expect(page.getByLabel("New password", { exact: true })).toBeFocused();
  expect(page.url()).toMatch(/\/reset-password$/);
});

test("a token the backend does not know ends in the bad-link state", async ({ page }) => {
  await page.goto("/reset-password#token=e2e-fake-token");
  await page.getByLabel("New password", { exact: true }).fill("e2e-password-123");
  await page.getByLabel("Repeat the new password").fill("e2e-password-123");
  const answer = page.waitForResponse("**/api/auth/password-reset/confirm");
  await page.getByRole("button", { name: "Change password" }).click();
  const res = await answer;
  expect(res.status()).toBe(400);
  await expect(page.getByRole("heading", { name: "This link does not work." })).toBeVisible();
});
