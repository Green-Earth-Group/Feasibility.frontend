import { expect, test } from "@playwright/test";

/** The emailed-link page, end to end against the real backend, with made-up tokens (nothing is used up). */

test("no Referer, never cached or indexed", async ({ page }) => {
  const res = await page.goto("/link");
  const h = res!.headers();
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["x-robots-tag"]).toBe("noindex, nofollow");
  expect(h["cache-control"]).toBe("no-store");
});

test("without a token: incomplete, and no request", async ({ page }) => {
  let called = false;
  page.on("request", (r) => {
    if (r.url().includes("/api/auth/link/")) called = true;
  });
  await page.goto("/link");
  await expect(page.getByRole("heading", { name: "This link is incomplete." })).toBeVisible();
  await expect(page).toHaveTitle("Your link · Feasibility.Earth");
  expect(called).toBe(false);
});

test("an unknown token: checked (read-only) and refused, token gone from the address", async ({ page }) => {
  const check = page.waitForRequest("**/api/auth/link/check");
  await page.goto("/link?t=e2e-fake-token");
  expect(JSON.parse((await check).postData()!)).toEqual({ token: "e2e-fake-token" });
  await expect(page.getByRole("heading", { name: "This link does not work." })).toBeVisible();
  expect(page.url()).toMatch(/\/link$/);
});
