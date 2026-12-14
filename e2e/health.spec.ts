import { expect, test } from "@playwright/test";

/** The API health checks, end to end: through this app's proxy, against the real backend. */

test.describe("API health", () => {
  test("GET /healthz: the app and every backend check are healthy", async ({ request }) => {
    const res = await request.get("/healthz");
    const body = await res.json();
    expect(body.backend.checks, JSON.stringify(body.backend.checks)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "version", ok: true }),
        expect.objectContaining({ name: "auth", ok: true }),
        expect.objectContaining({ name: "origin-check", ok: true }),
      ]),
    );
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
  });

  test("GET /version is proxied to the backend", async ({ request }) => {
    const res = await request.get("/version");
    expect(res.status()).toBe(200);
    expect((await res.json()).version).toMatch(/^\d+\.\d+\.\d+/);
  });

  test("POST /api/auth/login is proxied and answers in the backend's envelope", async ({ request, baseURL }) => {
    const res = await request.post("/api/auth/login", {
      headers: { Origin: baseURL! },
      data: { email: "health-probe@example.com", password: "not-a-password" },
    });
    expect(res.status()).toBe(401);
    expect(await res.json()).toMatchObject({ success: false, code: "INVALID_CREDENTIALS" });
  });

  test("the proxy keeps the backend's Origin check: a foreign origin is refused", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      headers: { Origin: "https://attacker.invalid" },
      data: {},
    });
    expect(res.status()).toBe(403);
    expect((await res.json()).code).toBe("ORIGIN_REFUSED");
  });
});
