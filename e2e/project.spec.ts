import { expect, test } from "@playwright/test";
import { hasAccount, signIn } from "./session";

/**
 * /project/{id} against the real backend, as an admin, on a project of the local data (E2E_PROJECT_ID). Nothing
 * that costs anything is sent: running an analysis and generating a report (Earth Engine, the LLM) are blocked.
 */
const ID = process.env.E2E_PROJECT_ID ?? "";

test.beforeEach(async ({ page, context }) => {
  test.skip(!ID || !hasAccount("admin"), "set E2E_PROJECT_ID, E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  for (const path of ["**/api/analysis/add-**", "**/api/report/generate-report/**", "**/api/report/regenerate-carbon/**", "**/api/analysis/retry"]) {
    await page.route(path, (r) => r.abort());
  }
});

test("without a sign-in, goes to the sign-in page", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`/project/${ID}`);
  await expect(page).toHaveURL(/\/login/);
  await ctx.close();
});

test("renders here under this app's headers, with no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const res = await page.goto(`/project/${ID}`);
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  expect(res!.headers()["cache-control"]).toContain("no-store");
  expect(res!.headers()["content-security-policy"]).toContain("style-src 'self'");
  await expect(page.locator("#bcTitle")).not.toHaveText("—");
  await expect(page.locator(".ac-card, .analysis-card").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("every completed card opens its results", async ({ page }) => {
  await page.goto(`/project/${ID}`);
  const cards = page.locator(".ac-card.completed, .analysis-card.completed");
  const n = await cards.count();
  for (let i = 0; i < n; i++) {
    await cards.nth(i).click();
    await expect(page.locator("#viewModalOverlay.open")).toBeVisible();
    await expect(page.locator("#viewModalTitle")).toHaveText(/Results$/);
    expect((await page.locator("#viewModalBody").innerText()).length).toBeGreaterThan(100);
    await page.locator("#viewModalOverlay .modal-close").click();
    await expect(page.locator("#viewModalOverlay")).toHaveCount(0);
  }
});

test("Update Report lists the analyses; the comparison loads the studies", async ({ page }) => {
  await page.goto(`/project/${ID}`);
  await page.locator("#heroGenerateBtn").click();
  await expect(page.locator(".gen-row").first()).toBeVisible();
  await expect(page.locator("#genSelSummary")).toContainText("selected");
  await page.locator("#genReportModalOverlay .modal-close").click();
  const studies = page.waitForResponse((r) => r.url().includes("/api/analysis/carbon-studies"));
  await page.locator(".cc-open-btn").click();
  expect((await studies).ok()).toBe(true);
});
