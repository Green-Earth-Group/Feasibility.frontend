import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { comparePngs } from "./parity/compare";
import { MAX_DIFF_RATIO, PARITY_PAGES, VIEWPORTS } from "./parity/pages";

/**
 * Visual parity: every ported page must look the same as the backend's original, at phone, tablet and desktop
 * widths. Screenshots and diffs go to parity-output/ (git-ignored: never commit screenshots), and a summary to
 * parity-output/results.json, which scripts/parity-report.mjs turns into docs/PARITY.md.
 */
const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");
const OUT = join(process.cwd(), "parity-output");
const results: Array<Record<string, unknown>> = [];

test.describe.configure({ mode: "serial" });

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

const ADMIN = { email: process.env.E2E_ADMIN_EMAIL ?? "", password: process.env.E2E_ADMIN_PASSWORD ?? "" };

for (const p of PARITY_PAGES) {
  for (const vp of VIEWPORTS) {
    test(`${p.name} @ ${vp.name} (${vp.width}px) matches the original`, async ({ browser, baseURL }) => {
      test.skip(!!p.auth && !(ADMIN.email && ADMIN.password), "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
      if (p.auth) {
        // One sign-in serves both apps: cookies belong to the host, not the port.
        const res = await context.request.post(`${BACKEND_URL}/api/auth/login`, { data: ADMIN, headers: { Origin: BACKEND_URL } });
        expect(res.ok(), "admin sign-in").toBeTruthy();
      }
      const page = await context.newPage();

      await page.goto(`${BACKEND_URL}${p.path}`);
      await settle(page);
      const oldShot = await page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" });

      await page.goto(`${baseURL}${p.path}`);
      await settle(page);
      // The page under test is this app's own, not the backend's served through the fallback rewrite.
      expect(await page.locator('script[src*="/_next/"]').count(), "served by Next.js").toBeGreaterThan(0);
      const newShot = await page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" });
      await context.close();

      const cmp = comparePngs(oldShot, newShot);
      const base = join(OUT, `${p.name}-${vp.name}`);
      writeFileSync(`${base}-old.png`, oldShot);
      writeFileSync(`${base}-new.png`, newShot);
      writeFileSync(`${base}-diff.png`, cmp.diff);

      results.push({
        page: p.name,
        path: p.path,
        template: p.template,
        viewport: vp.name,
        width: vp.width,
        oldHeight: cmp.oldSize.height,
        newHeight: cmp.newSize.height,
        diffPixels: cmp.diffPixels,
        ratio: cmp.ratio,
        pass: cmp.ratio <= MAX_DIFF_RATIO,
      });

      expect(cmp.newSize.height, "page height").toBe(cmp.oldSize.height);
      expect(cmp.ratio, `differing pixels (${cmp.diffPixels}); see ${base}-diff.png`).toBeLessThanOrEqual(MAX_DIFF_RATIO);
    });
  }
}

test.afterAll(() => {
  writeFileSync(
    join(OUT, "results.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), maxDiffRatio: MAX_DIFF_RATIO, results }, null, 2),
  );
});
