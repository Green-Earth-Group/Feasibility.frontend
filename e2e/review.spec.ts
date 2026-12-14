import { expect, test, type Page } from "@playwright/test";
import { hasAccount, signIn } from "./session";

/**
 * /admin/projects/{id}/review and /project/{id}/print against the real backend. Nothing is saved: every request
 * that would change a review (POST/PUT to the review API, the order API) is answered here and never reaches the
 * backend, and the PDF preview is not opened.
 */

const BACKEND = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");

/** The first review link on the backend's own /admin/reviews, or null. */
async function firstReview(page: Page): Promise<string | null> {
  const res = await page.request.get(`${BACKEND}/admin/reviews`, { maxRedirects: 0 });
  if (res.status() !== 200) return null;
  const m = /href="(\/admin\/projects\/([A-Za-z0-9_-]+)\/review)"/.exec(await res.text());
  return m ? m[2] : null;
}

/** Every write to the review or order API is refused here, and counted. */
async function blockWrites(page: Page) {
  const writes: string[] = [];
  await page.route(/\/api\/admin\/(projects\/[^/]+\/review|orders\/)/, async (route) => {
    const method = route.request().method();
    if (method === "GET") return route.continue();
    writes.push(`${method} ${new URL(route.request().url()).pathname}`);
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, msg: "Blocked by the e2e test." }) });
  });
  return writes;
}

test("without a sign-in, the review goes to the sign-in page", async ({ page }) => {
  await page.goto("/admin/projects/abc/review");
  await expect(page).toHaveURL(/\/login/);
});

test("an admin sees this app's review page with the backend's report, and nothing is saved", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  const id = await firstReview(page);
  test.skip(!id, "no report is waiting for review in the local database");
  // The backend answers GET …/review?full=1 slowly on a local database (about 15 s): the page waits as the original does.
  test.setTimeout(120_000);
  const writes = await blockWrites(page);

  await page.goto(`/admin/projects/${id}/review`);
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page).toHaveTitle(/^Review · .* · Feasibility\.Earth admin$/);
  await expect(page.getByRole("link", { name: "Reviews" })).toHaveAttribute("href", "/admin/reviews");
  await expect(page.locator("#rvPdfState")).not.toHaveText("Loading…", { timeout: 60_000 });
  await expect(page.locator("#rvSections")).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });
  await expect(page.locator(".rv-card").first()).toBeVisible();
  await expect(page.locator("#rvHistory h3").first()).toHaveText("Edits");

  // Edit a section and try to save: the save is answered here, never by the backend.
  const edit = page.locator(".rv-card-actions button", { hasText: "Edit" }).first();
  if (await edit.count()) {
    await edit.click();
    const box = page.locator(".rv-textarea").first();
    await box.focus();
    await box.press("End");
    await box.type(" e2e");
    await expect(page.locator(".rv-verdict p").first()).toBeVisible({ timeout: 30_000 });
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Cancel" }).click();
  }
  expect(writes.every((w) => w.endsWith("/check"))).toBe(true);
});

test("the print page builds the report for the browser (pdf mode: no dialog)", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  const id = await firstReview(page);
  test.skip(!id, "no reviewed project with a report in the local database");
  await page.goto(`/project/${id}/print?mode=pdf`);
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page.locator(".rp-bar")).toHaveClass(/rp-bar-off/);
  await page.waitForFunction(() => (window as unknown as { __REPORT_READY__?: boolean }).__REPORT_READY__ === true, null, { timeout: 30_000 });
  const empty = await page.locator(".rp-empty").count();
  if (!empty) {
    await expect(page.locator(".cover .cover-eyebrow")).toHaveText("Feasibility study");
    await expect(page.locator("#rp-legal h2")).toHaveText("Important notice");
    await expect(page).toHaveTitle(/— Feasibility\.Earth report$/);
  }
});

test("the print page without a sign-in goes to sign in", async ({ page }) => {
  await page.goto("/project/abc/print");
  await expect(page).toHaveURL(/\/login/);
});
