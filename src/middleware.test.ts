import { NO_STORE_PATHS } from "@/lib/securityHeaders";
/**
 * The client app serves clients and customers; staff pages and APIs are not passed on to the backend from here
 * (ISO/IEC 27001:2022 A.8.22 segregation of networks/services, A.5.15 access control). The backend still checks
 * every request itself. GDPR Art. 25: staff views of every customer's data are not reachable through this app.
 */
import { NextRequest } from "next/server";
import { config, isClassicProjectView, isStaffOnly, middleware } from "./middleware";

describe("isStaffOnly", () => {
  it.each(["/admin", "/admin/orders", "/admin/projects/abc/review", "/api/admin/orders", "/api/docs", "/api/docs/openapi.json", "/api/internal/metrics", "/ADMIN/orders", "//admin/orders"])(
    "blocks %s",
    (path) => expect(isStaffOnly(path)).toBe(true),
  );

  it.each(["/login", "/account", "/dashboard", "/api/auth/login", "/administration-guide", "/api/admins", "/order/abc"])(
    "lets %s through",
    (path) => expect(isStaffOnly(path)).toBe(false),
  );
});

describe("middleware", () => {
  it("answers 404 for a staff page, with the security headers", () => {
    const response = middleware(new NextRequest("http://localhost:3000/admin/orders"));
    expect(response.status).toBe(404);
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  });

  it("still serves the sign-in page", () => {
    const response = middleware(new NextRequest("http://localhost:3000/login"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });

  it("runs for every staff prefix", () => {
    for (const p of ["/admin", "/api/admin", "/api/docs", "/api/internal"]) {
      expect(config.matcher).toContain(p);
      expect(config.matcher).toContain(`${p}/:path*`);
    }
  });
});

describe("the front door", () => {
  it("sends / to sign-in", () => {
    const response = middleware(new NextRequest("http://localhost:3000/"));
    expect(response.status).toBe(302);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/login");
  });

  it.each(["/?code=SPRING", "/?study=full", "/?edit=abc"])("leaves an order-form link %s to the backend", (url) => {
    const response = middleware(new NextRequest(`http://localhost:3000${url}`));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
  });

  it("runs on /", () => expect(config.matcher).toContain("/"));
  it.each(["/projects-list", "/projects/new", "/account", "/account/orders"])("runs on %s, so the signed-in pages get this app's CSP and are never cached", (path) => {
    expect(config.matcher).toContain(path);
    expect(NO_STORE_PATHS).toContain(path);
  });

  it("runs on /project/{id}, and leaves /project/{id}?view=… to the backend's page and headers", () => {
    expect(config.matcher).toContain("/project/:id");
    expect(isClassicProjectView("/project/6b12c0609434c670b1286937", new URLSearchParams("view=report"))).toBe(true);
    expect(isClassicProjectView("/project/6b12c0609434c670b1286937", new URLSearchParams())).toBe(false);
    expect(isClassicProjectView("/project/6b12c0609434c670b1286937/print", new URLSearchParams("view=x"))).toBe(false);
  });

  it("runs on /dashboard, so the overview gets this app's CSP and is never cached", () => {
    expect(config.matcher).toContain("/dashboard");
    expect(NO_STORE_PATHS).toContain("/dashboard");
  });
});
