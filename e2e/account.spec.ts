import { expect, test } from "@playwright/test";
import { account, freshSignIn, hasAccount, signIn } from "./session";

/** /account against the real backend: the backend decides who sees it, this app renders it. */

test("without a sign-in, goes to the sign-in page and back", async ({ page }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
});

test("a customer sees this app's page with their orders, under the original's headers", async ({ page, context }) => {
  test.skip(!hasAccount("customer"), "set E2E_EMAIL and E2E_PASSWORD");
  await signIn(context, "customer");
  const res = await page.goto("/account");
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page).toHaveTitle("Your orders · Feasibility.Earth");
  await expect(page.getByText(`Signed in as ${account("customer").email}`)).toBeVisible();
  expect(res!.headers()["cache-control"]).toBe("no-store");
  expect(res!.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("an admin goes to the orders list, as on the backend", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  await page.goto("/account");
  await expect(page).toHaveURL(/\/admin\/orders$/);
});

test("Sign out signs out and says so", async ({ page, context }) => {
  test.skip(!hasAccount("customer"), "set E2E_EMAIL and E2E_PASSWORD");
  // A session of its own: signing out ends the session it used, which the other tests share otherwise.
  await freshSignIn(context, "customer");
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  // The sign-in page takes the notice out of its address (login.js) and shows it.
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText(/signed out/i).first()).toBeVisible();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
});

test("/methodology is this app's page, with the backend's reference text", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  const res = await page.goto("/methodology");
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page.getByText("Minimum eligible area")).toBeVisible();
  expect(res!.headers()["cache-control"]).toBe("no-store");
  await page.getByRole("button", { name: "Back to Overview" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("/methodology without a sign-in goes to sign in", async ({ page }) => {
  await page.goto("/methodology");
  await expect(page).toHaveURL(/\/login/);
});

test("/reports lists the backend's reports in this app's page", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  const list = page.waitForResponse((r) => r.url().includes("/api/report/list"));
  await page.goto("/reports");
  expect((await list).ok()).toBeTruthy();
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page.locator("#rpBody")).not.toContainText("Loading reports…");
  await expect(page.locator(".rp-chip").first()).toContainText("All");
});

test("/dashboard shows the backend's figures and opens New Project (never sent)", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  let created = false;
  await page.route("**/api/project/create**", (route) => {
    created = true;
    return route.abort();
  });
  const stats = page.waitForResponse((r) => r.url().includes("/api/project/stats"));
  await page.goto("/dashboard");
  expect((await stats).ok()).toBeTruthy();
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page.locator("#tablePill")).toHaveText(/^\d+ total$/);
  await page.getByRole("button", { name: "New Project" }).click();
  await expect(page.locator("#modalOverlay")).toHaveClass(/open/);
  await page.getByRole("button", { name: "Create Project" }).click();
  await expect(page.locator("#modalError")).toHaveText("Please fill in: Project name");
  await page.keyboard.press("Escape");
  await expect(page.locator("#modalOverlay")).not.toHaveClass(/open/);
  expect(created).toBe(false);
});

test("/projects-list shows the backend's projects; delete asks first (never sent)", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  let deleted = false;
  await page.route("**/api/project/*", (route) => {
    if (route.request().method() === "DELETE") {
      deleted = true;
      return route.abort();
    }
    return route.fallback();
  });
  const list = page.waitForResponse((r) => r.url().includes("/api/project/list"));
  await page.goto("/projects-list");
  expect((await list).ok()).toBeTruthy();
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page.locator("#resultsCount")).toHaveText(/^\d+ projects?$/);
  const del = page.getByTitle("Delete").first();
  if (await del.count()) {
    await del.click();
    await expect(page.locator("#deleteModalOverlay")).toHaveClass(/open/);
    await page.locator("#deleteModalOverlay").getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator("#deleteModalOverlay")).not.toHaveClass(/open/);
  }
  expect(deleted).toBe(false);
});

test("/projects lists the backend's projects in this app's page", async ({ page, context }) => {
  test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
  await signIn(context, "admin");
  const list = page.waitForResponse((r) => r.url().includes("/api/project/list"));
  await page.goto("/projects");
  expect((await list).ok()).toBeTruthy();
  expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
  await expect(page.locator("#projectRegistryTableBody")).not.toContainText("Initializing");
});
