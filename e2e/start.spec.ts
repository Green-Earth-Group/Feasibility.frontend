import { expect, test } from "@playwright/test";

/**
 * GET /, the start page, against the real backend. With orders closed (the local default) this app renders it;
 * in any other state the middleware hands it to the backend's own page on the same origin.
 */
test("the backend says which start page; this app renders the closed one", async ({ page, request }) => {
  const ctx = await request.get("/api/intake/start-context");
  expect(ctx.ok()).toBeTruthy();
  expect(ctx.headers()["cache-control"]).toBe("no-store");
  const { page: kind, context } = await ctx.json();

  const res = await page.goto("/");
  expect(res!.headers()["cache-control"]).toBe("no-store");
  const ours = (await page.locator('script[src*="/_next/"]').count()) > 0;
  if (kind === "order_intake" && !context.orders_open) {
    expect(ours).toBe(true);
    await expect(page).toHaveTitle("Start your feasibility study · Feasibility.Earth");
    await expect(page.getByRole("heading", { level: 1, name: "New orders open soon." })).toBeVisible();
    await expect(page.locator('[data-state="closed"]').getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  } else {
    expect(ours).toBe(false); // the backend's page, not yet ported
  }
});

test("the closed page's sign in reaches this app's sign-in page", async ({ page, request }) => {
  const { page: kind, context } = await (await request.get("/api/intake/start-context")).json();
  test.skip(kind !== "order_intake" || context.orders_open, "orders are open on this backend");
  await page.goto("/");
  await page.locator('[data-state="closed"]').getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});
