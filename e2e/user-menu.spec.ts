import { expect, test } from "@playwright/test";
import { hasAccount, signIn } from "./session";

/**
 * The account menu in a real browser. React's events are handled on document in this app, so a "click outside
 * closes it" listener on document used to close the menu in the same click that opened it; the unit tests mount
 * React in a container and could not see that.
 */
for (const path of ["/dashboard", "/projects-list", "/reports"]) {
  test(`the account menu opens, and closes on a click outside or Escape (${path})`, async ({ page, context }) => {
    test.skip(!hasAccount("admin"), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
    await signIn(context, "admin");
    await page.goto(path);
    const avatar = page.locator("#umAvatar"), menu = page.locator("#umMenu");
    await avatar.click();
    await expect(menu).toHaveClass(/\bopen\b/);
    await expect(avatar).toHaveAttribute("aria-expanded", "true");
    await expect(menu.getByRole("menuitem", { name: /Sign out/ })).toBeVisible();
    await menu.locator(".um-head").click();
    await expect(menu).toHaveClass(/\bopen\b/);
    await page.locator("h1").first().click();
    await expect(menu).not.toHaveClass(/\bopen\b/);
    await avatar.click();
    await page.keyboard.press("Escape");
    await expect(menu).not.toHaveClass(/\bopen\b/);
  });
}
