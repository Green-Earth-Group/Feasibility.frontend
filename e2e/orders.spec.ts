import { expect, test, type Page } from "@playwright/test";
import { hasAccount, signIn } from "./session";

/**
 * The order pages against the real local backend: /account/orders/{id}, /order/{id} (step 2) and the staging Stripe
 * stub. No order is created here (an order starts the method check: Earth Engine and Anthropic; a checkout reaches
 * Stripe; both send e-mail): the tests use an order the customer test account already has, or skip. Every POST to
 * /api/order/ is stopped before it reaches the backend.
 */

const UNKNOWN = "AbCdEfGhIjKlMnOpQrStUv";

async function blockOrderWrites(page: Page) {
  await page.route("**/api/order/**", (route) =>
    route.request().method() === "GET" ? route.continue() : route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ msg: "Stopped by the e2e test." }) }),
  );
}

/** The customer's first order link on /account matching the selector, or "" when the account has none. */
async function orderLink(page: Page, selector: string): Promise<string> {
  await page.goto("/account");
  const link = page.locator(selector).first();
  return (await link.count()) ? ((await link.getAttribute("href")) ?? "") : "";
}

test("/account/orders/{id} without a sign-in goes to sign in", async ({ page }) => {
  await page.goto(`/account/orders/${UNKNOWN}`);
  await expect(page).toHaveURL(/\/login/);
});

test("an order that is not the account's is this app's notice", async ({ page, context }) => {
  test.skip(!hasAccount("customer"), "set E2E_EMAIL and E2E_PASSWORD");
  await signIn(context, "customer");
  await page.goto(`/account/orders/${UNKNOWN}`);
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We could not find this order.");
  await expect(page.locator(".fe-header-cta a")).toHaveText("Your orders");
});

test("an order this browser cannot open is this app's notice", async ({ page }) => {
  await page.goto(`/order/${UNKNOWN}`);
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  // Orders closed (ORDERS_ENABLED=false locally) or not found: either way the backend's notice, rendered here.
  await expect(page.locator("[data-notice]")).toHaveAttribute("data-notice", /^(closed|missing)$/);
});

test("the customer's order page shows its status", async ({ page, context }) => {
  test.skip(!hasAccount("customer"), "set E2E_EMAIL and E2E_PASSWORD");
  await signIn(context, "customer");
  const href = await orderLink(page, '.account-card-actions a[href^="/account/orders/"]');
  test.skip(!href, "the customer test account has no placed order in the local database (none is created here)");
  await page.goto(href);
  await expect(page.locator(".order-status h2")).toHaveText("Status");
  await expect(page.locator(".order-back")).toHaveAttribute("href", "/account");
  await expect(page.locator(".order-side-card h2").first()).toHaveText("Order");
});

test("step 2 of an open order renders, and a checkout is never sent", async ({ page, context }) => {
  test.skip(!hasAccount("customer"), "set E2E_EMAIL and E2E_PASSWORD");
  await signIn(context, "customer");
  await blockOrderWrites(page);
  const href = await orderLink(page, '.account-card-actions a[href^="/order/"]');
  test.skip(!href, "the customer test account has no open order in the local database (none is created here)");
  await page.goto(href);
  await expect(page.locator(".order-recap")).toBeVisible();
  const form = page.locator("#chooseForm");
  if ((await form.isVisible()) && !(await form.getAttribute("data-lock"))) {
    await page.locator("#chooseForm").evaluate((f: HTMLFormElement) => f.requestSubmit());
    await expect(page.locator(".fe-field-error:visible").first()).toBeVisible();
  }
});

test("the Stripe stub is not mounted here: 404", async ({ page }) => {
  const res = await page.goto("/_stub/checkout/cs_test_stub_unknown");
  expect(res!.status()).toBe(404);
});
