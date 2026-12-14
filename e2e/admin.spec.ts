import { expect, test, type Page } from "@playwright/test";
import { hasAccount, signIn } from "./session";

/** The admin order pages against the real backend: the backend decides who sees them, this app renders them. No action is sent. */

const ported = async (page: Page) => expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);

test("without a sign-in, /admin/orders goes to sign in", async ({ page }) => {
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Forders$/);
});

test("a customer is sent where the backend sends them", async ({ page, context }) => {
  test.skip(!hasAccount("customer"), "set E2E_EMAIL and E2E_PASSWORD");
  await signIn(context, "customer");
  await page.goto("/admin/orders");
  await expect(page).not.toHaveURL(/\/admin\/orders/);
  await page.goto("/admin/reviews");
  await expect(page).not.toHaveURL(/\/admin\/reviews/);
});

test.describe("as an admin", () => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  test.beforeEach(async ({ context, page }) => {
    await signIn(context, "admin");
    // Nothing is posted to the backend from these tests.
    await page.route("**/api/admin/orders/**", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  });

  test("/admin/orders shows every tab and moves between them", async ({ page }) => {
    await page.goto("/admin/orders");
    await ported(page);
    await expect(page).toHaveTitle("Orders · Feasibility.Earth admin");
    await expect(page.getByRole("heading", { name: "Orders", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Needs attention" })).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "Kept leads" }).click();
    await expect(page).toHaveURL(/tab=kept$/);
    await expect(page.getByRole("link", { name: "Kept leads" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#aoTabNote")).toBeVisible();
    await expect(page.locator(".ao-table, .ao-empty").first()).toBeVisible();
  });

  test("/admin/reviews lists both sections", async ({ page }) => {
    await page.goto("/admin/reviews");
    await ported(page);
    await expect(page).toHaveTitle("Reviews · Feasibility.Earth admin");
    await expect(page.getByRole("heading", { name: "Customer orders ready for review" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "RFP reports, internal approval" })).toBeVisible();
  });

  test("an order opens its own page with the Customer order panel", async ({ page }) => {
    let href: string | null = null;
    for (const tab of ["attention", "ready", "analysing", "unconfirmed", "released", "abandoned", "leads"]) {
      await page.goto(`/admin/orders?tab=${tab}`);
      href = await page.locator('.ao-table a[href^="/admin/orders/"]').first().getAttribute("href", { timeout: 1000 }).catch(() => null);
      if (href) break;
    }
    test.skip(!href, "no order in the local data");
    await page.goto(href!);
    await ported(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Order /);
    await expect(page.locator("section.oa-panel")).toBeVisible();
  });

  test("a kept lead opens its page; Delete asks first", async ({ page }) => {
    await page.goto("/admin/orders?tab=kept");
    const href = await page.locator('.ao-table a[href^="/admin/leads/"]').first().getAttribute("href", { timeout: 1000 }).catch(() => null);
    test.skip(!href, "no kept lead in the local data");
    await page.goto(href!);
    await ported(page);
    await expect(page.locator("#leadAdmin")).toBeVisible();
    page.once("dialog", (d) => void d.dismiss());
    await page.getByRole("button", { name: "Delete this lead" }).click();
    await expect(page.locator("#leadStatus")).toHaveText("");
  });

  test("an unknown order or lead is not found, as on the backend", async ({ page }) => {
    expect((await page.goto("/admin/orders/no-such-order"))!.status()).toBe(404);
    expect((await page.goto("/admin/leads/no-such-lead"))!.status()).toBe(404);
  });
});
