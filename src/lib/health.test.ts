import { PROBE_EMAIL, checkBackend } from "./health";

type Route = (init?: RequestInit) => Response;

function backend(routes: Record<string, Route>): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const path = new URL(url).pathname;
    const key = path === "/api/auth/login" && new Headers(init?.headers).get("Origin") ? "foreign-login" : path;
    const route = routes[key];
    if (!route) throw new TypeError("connection refused");
    return route(init);
  }) as unknown as typeof fetch;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const healthy = {
  "/version": () => json(200, { version: "1.25.0" }),
  "/api/auth/login": () => json(401, { success: false, code: "INVALID_CREDENTIALS", msg: "Invalid email or password." }),
  "foreign-login": () => json(403, { success: false, code: "ORIGIN_REFUSED", msg: "..." }),
};

describe("checkBackend", () => {
  it("reports a healthy backend and its version", async () => {
    const report = await checkBackend("http://backend:8000/", backend(healthy));
    expect(report.ok).toBe(true);
    expect(report.version).toBe("1.25.0");
    expect(report.checks.map((c) => [c.name, c.ok])).toEqual([
      ["version", true],
      ["auth", true],
      ["origin-check", true],
    ]);
  });

  it("probes sign-in with a reserved example.com address only", async () => {
    const fetcher = backend(healthy);
    await checkBackend("http://backend:8000", fetcher);
    const bodies = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls.map(([, init]) => init?.body ?? "");
    expect(bodies.some((b: string) => b.includes(PROBE_EMAIL))).toBe(true);
    expect(PROBE_EMAIL.endsWith("@example.com")).toBe(true);
  });

  it("fails auth when the database lookup errors (5xx)", async () => {
    const report = await checkBackend(
      "http://backend:8000",
      backend({ ...healthy, "/api/auth/login": () => json(500, { success: false, code: "INTERNAL" }) }),
    );
    expect(report.ok).toBe(false);
    expect(report.checks.find((c) => c.name === "auth")).toMatchObject({ ok: false, status: 500 });
  });

  it("fails origin-check when a foreign origin is admitted", async () => {
    const report = await checkBackend(
      "http://backend:8000",
      backend({ ...healthy, "foreign-login": () => json(422, { success: false, code: "VALIDATION_ERROR" }) }),
    );
    expect(report.checks.find((c) => c.name === "origin-check")?.ok).toBe(false);
  });

  it("reports an unreachable backend without throwing", async () => {
    const report = await checkBackend("http://backend:8000", backend({}));
    expect(report.ok).toBe(false);
    expect(report.version).toBeNull();
    expect(report.checks.every((c) => c.status === 0 && c.detail.startsWith("unreachable"))).toBe(true);
  });
});
