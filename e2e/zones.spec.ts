import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { comparePngs } from "./parity/compare";
import { MAX_DIFF_RATIO, VIEWPORTS } from "./parity/pages";

/**
 * The list of the boundary file's areas, against the real backend, signed in as an admin (orders open to admins):
 * the same made-up two-area file on the original page and on this app's, the list compared pixel by pixel, and the
 * answers checked in what the form sends (the submit is intercepted: nothing is stored, no method check runs).
 * The boundary check answers with the backend's own recorded answer for that file, on both pages: the backend
 * allows 30 checks an hour per address, and e2e/start.spec.ts already runs a real one.
 */
const CHECKED = readFileSync(join(process.cwd(), "src/components/order/__fixtures__/boundary-two-areas.json"), "utf8");
const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");
const ADMIN = { email: process.env.E2E_ADMIN_EMAIL ?? "", password: process.env.E2E_ADMIN_PASSWORD ?? "" };
const OUT = join(process.cwd(), "parity-output");
// An outline with a planting area inside it, in open country: made up, stored nowhere.
const KML = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<Placemark><name>Outline</name><Polygon><outerBoundaryIs><LinearRing><coordinates>36.80,-1.30 36.83,-1.30 36.83,-1.33 36.80,-1.33 36.80,-1.30</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
<Placemark><name>Planting</name><Polygon><outerBoundaryIs><LinearRing><coordinates>36.81,-1.31 36.82,-1.31 36.82,-1.32 36.81,-1.32 36.81,-1.31</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
</Document></kml>`;
const FILE = { name: "two.kml", mimeType: "application/vnd.google-earth.kml+xml", buffer: Buffer.from(KML) };

test.skip(!(ADMIN.email && ADMIN.password) || process.env.START_FORM_HERE !== "1", "needs E2E_ADMIN_* and START_FORM_HERE=1");
test.describe.configure({ mode: "serial" });

async function listShown(page: Page, base: string) {
  await page.route("**/api/intake/boundary-check", (route) => route.fulfill({ status: 200, contentType: "application/json", body: CHECKED }));
  await page.goto(`${base}/`);
  await page.locator("#kml_file").setInputFiles(FILE);
  await expect(page.locator("#zonesBox")).toBeVisible();
  await expect(page.locator("#zonesList > li")).toHaveCount(2);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

for (const vp of VIEWPORTS) {
  test(`the list of areas @ ${vp.name} (${vp.width}px) matches the original`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    expect((await context.request.post(`${BACKEND_URL}/api/auth/login`, { data: ADMIN, headers: { Origin: BACKEND_URL } })).ok()).toBeTruthy();
    const page = await context.newPage();
    await listShown(page, BACKEND_URL);
    const oldShot = await page.locator("#zonesBox").screenshot({ animations: "disabled", caret: "hide" });
    await listShown(page, baseURL!);
    expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
    const newShot = await page.locator("#zonesBox").screenshot({ animations: "disabled", caret: "hide" });
    await context.close();
    const cmp = comparePngs(oldShot, newShot);
    mkdirSync(OUT, { recursive: true });
    const base = join(OUT, `zones-${vp.name}`);
    writeFileSync(`${base}-old.png`, oldShot);
    writeFileSync(`${base}-new.png`, newShot);
    writeFileSync(`${base}-diff.png`, cmp.diff);
    expect(cmp.newSize.height, "same height").toBe(cmp.oldSize.height);
    expect(cmp.ratio, `${cmp.diffPixels} px differ`).toBeLessThanOrEqual(MAX_DIFF_RATIO);
  });
}

test("sends the areas' answers with the form", async ({ page }) => {
  expect((await page.request.post(`${BACKEND_URL}/api/auth/login`, { data: ADMIN, headers: { Origin: BACKEND_URL } })).ok()).toBeTruthy();
  let body = "";
  await page.route("**/api/intake/submit", async (route) => {
    body = route.request().postData() ?? "";
    await route.fulfill({ status: 201, json: { ok: true, order: "e2eorder", next: "/order/e2eorder#method" } });
  });
  await page.route("**/order/e2eorder", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>method</title>" }));
  await listShown(page, "");
  await page.getByLabel("Project name").fill("E2E areas");
  await page.getByLabel("Project type").selectOption("Reforestation");
  await page.getByLabel("Describe your project in one or two sentences").fill("Planting native trees.");
  await page.getByLabel("Country of the project").selectOption("Kenya");
  await page.getByLabel("First name").fill("Test");
  await page.getByLabel("Last name").fill("Person");
  await page.getByLabel("Company or organisation name").fill("Example Org");
  await page.getByLabel("Email").fill("e2e@example.com");

  // The planting area's treatment is missing: the page says so at that field.
  await page.locator("#submitBtn").click();
  await expect(page.locator("#zones-error")).toBeVisible();
  await expect(page.locator("#zf-zone-1-0-treatment")).toBeFocused();

  const area = page.locator("#zone-1");
  await area.getByLabel("Treatment").selectOption("restoration");
  await area.getByLabel("Trees per hectare").fill("600");
  await page.locator("#submitBtn").click();
  await expect(page).toHaveURL(/\/order\/e2eorder#method$/);
  const sent = /name="zones_json"\r\n\r\n(.*)\r\n/.exec(body)?.[1] ?? "";
  const zones = JSON.parse(sent);
  expect(zones.parts.map((p: { role: string }) => p.role)).toEqual(["outline", "intervention"]);
  expect(zones.parts[1].rows).toEqual([{ treatment: "restoration", trees_per_ha: "600", trees_unknown: false }]);
});
