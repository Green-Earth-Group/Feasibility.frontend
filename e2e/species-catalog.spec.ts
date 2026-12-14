import { expect, test } from "@playwright/test";
import { hasAccount, signIn } from "./session";

/** /species-catalog against the real backend (admins only, FET-75). Writes are intercepted: no catalog data changes. */

test("without a sign-in, goes to sign in", async ({ page }) => {
  await page.goto("/species-catalog");
  await expect(page).toHaveURL(/\/login/);
});

test("a customer cannot open it", async ({ page, context }) => {
  test.skip(!hasAccount("customer"), "set E2E_EMAIL and E2E_PASSWORD");
  await signIn(context, "customer");
  const res = await page.goto("/species-catalog");
  expect(page.url().includes("/species-catalog") ? res!.status() : 404).toBeGreaterThanOrEqual(300);
});

test("an admin sees the catalog and its writes go to the original endpoints", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  const writes: string[] = [];
  await page.route("**/api/species-catalog**", async (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.continue();
    writes.push(`${req.method()} ${new URL(req.url()).pathname}`);
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) });
  });
  const res = await page.goto("/species-catalog");
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page).toHaveTitle("Species Catalog · Feasibility.Earth");
  expect(res!.headers()["cache-control"]).toContain("no-store");
  await expect(page.locator("#headSub")).toHaveText(/species in catalog/);

  await page.getByRole("button", { name: "Add Species" }).click();
  await page.getByLabel("Scientific Name *").fill("E2e testus");
  await page.getByLabel("Wood Density (g/cm³) *").fill("0.5");
  await page.getByRole("button", { name: "Save Species" }).click();
  await expect(page.locator("#toast")).toHaveText("Species created");
  expect(writes).toContain("POST /api/species-catalog");

  const rows = await page.getByTitle("Edit").count();
  test.skip(rows === 0, "the catalog has no species to edit or delete");
  await page.getByTitle("Edit").first().click();
  await page.getByRole("button", { name: "Update Species" }).click();
  await expect(page.locator("#toast")).toHaveText("Species updated");
  page.once("dialog", (d) => void d.accept());
  await page.getByTitle("Delete").first().click();
  await expect(page.locator("#toast")).toHaveText(/deactivated/);
  expect(writes.filter((w) => w.startsWith("PUT ")).length).toBe(1);
  expect(writes.filter((w) => w.startsWith("DELETE ")).length).toBe(1);
});
