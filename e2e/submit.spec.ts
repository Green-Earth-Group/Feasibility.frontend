import { expect, test } from "@playwright/test";

/**
 * The return from Stripe (/order/{id}/complete) and the free submission page (GET / in its submit_project state),
 * against the real backend. Nothing is ever submitted: POST /api/intake/submit is answered here by page.route.
 */
const BACKEND = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");

test("/order/{unknown}/complete is this app's page, saying nothing about any order", async ({ page }) => {
  const res = await page.goto("/order/ord_e2e_unknown/complete?session_id=cs_test_fake");
  expect(res!.status()).toBe(200);
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page).toHaveTitle("Order received · Feasibility.Earth");
  await expect(page.locator("#pageTitle")).toHaveText("Thank you.");
  await expect(page.locator('.fe-card[data-state="generic"] .order-lead')).toHaveText(/^Thank you\. If your payment went through/);
  await expect(page.locator(".order-steps")).toHaveCount(0);
  await expect(page.locator("#resendBtn")).toHaveCount(0);
});

test("the submission page checks the answers before sending (the submit is intercepted, never sent)", async ({ page, request }) => {
  const backendStart = await (await request.get(`${BACKEND}/`)).text();
  test.skip(!backendStart.includes('id="submitForm"'), "the backend's GET / is not the open submission page (needs orders closed and APP_INTAKE_ENABLED on, the method check's orders switch off)");
  let sent = 0;
  await page.route("**/api/intake/submit", (route) => {
    sent += 1;
    return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true, reference: "E2E-FAKE-1" }) });
  });
  await page.goto("/");
  test.skip((await page.locator('script[src*="/_next/"]').count()) === 0, "GET / in this state is still the backend's page (src/middleware.ts servedHere)");
  await page.getByRole("button", { name: "Submit project" }).click();
  await expect(page.locator("#project_title-error")).toBeVisible();
  expect(sent).toBe(0);
});
