import { expect, test, type APIRequestContext } from "@playwright/test";

const BACKEND = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");

/** The backend's own start page decides the state: closed when it shows the closed card. */
async function backendClosed(request: APIRequestContext): Promise<boolean> {
  const html = await (await request.get(`${BACKEND}/`)).text();
  return html.includes('data-state="closed"') && !html.includes('id="submitForm"');
}

/**
 * GET /, the start page, against the real backend. With orders closed (the local default) this app renders it;
 * in any other state the middleware hands it to the backend's own page on the same origin.
 */
test("the backend's page says which start page; this app renders the closed one", async ({ page, request }) => {
  const closed = await backendClosed(request);

  const res = await page.goto("/");
  expect(res!.headers()["cache-control"]).toBe("no-store");
  const ours = (await page.locator('script[src*="/_next/"]').count()) > 0;
  if (closed) {
    expect(ours).toBe(true);
    await expect(page).toHaveTitle("Start your feasibility study · Feasibility.Earth");
    await expect(page.getByRole("heading", { level: 1, name: "New orders open soon." })).toBeVisible();
    await expect(page.locator('[data-state="closed"]').getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  } else {
    expect(ours).toBe(false); // the backend's page, not yet ported
  }
});

test("the closed page's sign in reaches this app's sign-in page", async ({ page, request }) => {
  test.skip(!(await backendClosed(request)), "orders are open on this backend");
  await page.goto("/");
  await page.locator('[data-state="closed"]').getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test.describe("the short step 1, signed in as an admin (orders open to admins)", () => {
  const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");
  const ADMIN = { email: process.env.E2E_ADMIN_EMAIL ?? "", password: process.env.E2E_ADMIN_PASSWORD ?? "" };
  // A square of about 1 km² in open country: a made-up boundary, stored nowhere (the check keeps nothing).
  const KML = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>36.80,-1.30 36.81,-1.30 36.81,-1.31 36.80,-1.31 36.80,-1.30</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>`;

  test.beforeEach(async ({ page }) => {
    test.skip(!(ADMIN.email && ADMIN.password) || process.env.START_FORM_HERE !== "1", "needs E2E_ADMIN_* and START_FORM_HERE=1");
    const res = await page.request.post(`${BACKEND_URL}/api/auth/login`, { data: ADMIN, headers: { Origin: BACKEND_URL } });
    expect(res.ok()).toBeTruthy();
  });

  test("is this app's form, and checks the answers before sending", async ({ page }) => {
    let posted = false;
    await page.route("**/api/intake/submit", (route) => {
      posted = true;
      return route.abort();
    });
    await page.goto("/");
    expect(await page.locator('script[src*="/_next/"]').count()).toBeGreaterThan(0);
    await expect(page.getByText("Step 1 of 5")).toBeVisible();
    await page.locator("#submitBtn").click();
    await expect(page.getByText("Enter the name of the project.")).toBeVisible();
    await expect(page.getByLabel("Project name")).toBeFocused();
    expect(posted).toBe(false);
  });

  test("checks a boundary file with the real backend", async ({ page }) => {
    await page.goto("/");
    await page.locator("#kml_file").setInputFiles({ name: "site.kml", mimeType: "application/vnd.google-earth.kml+xml", buffer: Buffer.from(KML) });
    await expect(page.locator("#kmlStatus")).toHaveText(/^site\.kml · \d+ bytes$/);
    await expect(page.locator("#kmlCheck")).toHaveText(/^Boundary OK: one area, about [\d,]+ ha\./);
    await page.locator("#kml_file").setInputFiles({ name: "site.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
    await expect(page.locator("#kmlCheck")).toHaveText("Only .kml and .kmz files are accepted.");
  });

  test("sends the form and follows the answer to the method step", async ({ page }) => {
    let body = "";
    await page.route("**/api/intake/submit", async (route) => {
      body = route.request().postData() ?? "";
      await route.fulfill({ status: 201, json: { ok: true, order: "e2eorder", next: "/order/e2eorder#method" } });
    });
    await page.route("**/order/e2eorder", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>method</title>" }));
    await page.goto("/");
    await page.getByLabel("Project name").fill("E2E hillside");
    await page.getByLabel("Project type").selectOption("Reforestation");
    await page.getByLabel("Describe your project in one or two sentences").fill("Planting native trees.");
    await page.getByLabel("Country of the project").selectOption("Kenya");
    await page.getByLabel("First name").fill("Test");
    await page.getByLabel("Last name").fill("Person");
    await page.getByLabel("Company or organisation name").fill("Example Org");
    await page.getByLabel("Email").fill("e2e@example.com");
    await page.locator("#submitBtn").click();
    await expect(page).toHaveURL(/\/order\/e2eorder#method$/);
    expect(body).toContain('name="form_part"');
    expect(body).toContain("E2E hillside");
  });

  test("keeps the typed answers through a reload, never the email", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Project name").fill("Kept through reload");
    await page.getByLabel("Email").fill("e2e@example.com");
    await page.waitForFunction(() => (localStorage.getItem("fe_intake_draft_v1") ?? "").includes("Kept through reload"));
    page.on("dialog", (d) => d.accept()); // the unsaved-changes question
    await page.reload();
    await expect(page.getByLabel("Project name")).toHaveValue("Kept through reload");
    await expect(page.getByLabel("Email")).toHaveValue("");
    await page.evaluate(() => localStorage.removeItem("fe_intake_draft_v1"));
  });

  test("takes the attribution out of the address and still sends it", async ({ page }) => {
    let body = "";
    await page.route("**/api/intake/submit", async (route) => {
      body = route.request().postData() ?? "";
      await route.fulfill({ status: 503, json: { ok: false, msg: "Down for the test." } });
    });
    await page.goto("/?utm_source=e2e-news&study=full");
    await expect(page).toHaveURL(/\/\?study=full$/);
    await page.getByLabel("Project name").fill("Attribution");
    await page.getByLabel("Project type").selectOption("I don't know");
    await page.getByLabel("Describe your project in one or two sentences").fill("A test.");
    await page.getByLabel("Country of the project").selectOption("Kenya");
    await page.getByLabel("First name").fill("Test");
    await page.getByLabel("Last name").fill("Person");
    await page.getByLabel("Company or organisation name").fill("Example Org");
    await page.getByLabel("Email").fill("e2e@example.com");
    await page.locator("#submitBtn").click();
    await expect(page.locator("#formAlert")).toHaveText("Down for the test.");
    expect(body).toMatch(/name="utm_source"\r\n\r\ne2e-news\r\n/);
    await page.evaluate(() => localStorage.removeItem("fe_intake_draft_v1"));
  });
});
