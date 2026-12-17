import { NO_STORE_PATHS } from "@/lib/securityHeaders";
/**
 * The client app serves clients and customers; staff pages and APIs are not passed on to the backend from here
 * (ISO/IEC 27001:2022 A.8.22 segregation of networks/services, A.5.15 access control). The backend still checks
 * every request itself. GDPR Art. 25: staff views of every customer's data are not reachable through this app.
 */
import { NextRequest } from "next/server";
import { ACCOUNT_ORDER, ORDER_COMPLETE, ORDER_DETAILS, ORDER_PAGE, ORDER_STEP, config, isClassicProjectView, isStaffOnly, middleware } from "./middleware";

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

  it("leaves the order form's \"Edit details\" link (?edit=) to the backend, with its own headers", () => {
    const response = middleware(new NextRequest("http://localhost:3000/?edit=abc"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
  });

  it.each(["/?code=SPRING", "/?study=full", "/?study=&utm_source=mail"])("shows this app's order page for %s, at the same address, never cached", (url) => {
    const response = middleware(new NextRequest(`http://localhost:3000${url}`));
    expect(response.headers.get("location")).toBeNull();
    const target = new URL(response.headers.get("x-middleware-rewrite") ?? "");
    expect(target.pathname).toBe(ORDER_PAGE);
    expect(target.search).toBe(new URL(`http://localhost:3000${url}`).search);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    // The order page alone may frame the spam check.
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-src https://challenges.cloudflare.com");
  });

  it("allows the spam check on the order page only", () => {
    expect(config.matcher).toContain(ORDER_PAGE);
    expect(middleware(new NextRequest(`http://localhost:3000${ORDER_PAGE}`)).headers.get("Content-Security-Policy")).toContain("challenges.cloudflare.com");
    for (const path of ["/login", "/dashboard", "/account"]) {
      const csp = middleware(new NextRequest(`http://localhost:3000${path}`)).headers.get("Content-Security-Policy") ?? "";
      expect(csp).toContain("frame-src 'none'");
      expect(csp).not.toContain("challenges.cloudflare.com");
    }
  });

  it("runs on /", () => expect(config.matcher).toContain("/"));
  it.each(["/projects-list", "/projects/new", "/reports", "/methodology", "/account", "/account/orders", "/account/settings", "/staff"])("runs on %s, so the signed-in pages get this app's CSP and are never cached", (path) => {
    expect(config.matcher).toContain(path);
    expect(NO_STORE_PATHS).toContain(path);
  });

  it("runs on /project/{id}, and leaves /project/{id}?view=… to the backend's page and headers", () => {
    expect(config.matcher).toContain("/project/:id");
    expect(isClassicProjectView("/project/6b12c0609434c670b1286937", new URLSearchParams("view=report"))).toBe(true);
    expect(isClassicProjectView("/project/6b12c0609434c670b1286937", new URLSearchParams())).toBe(false);
    expect(isClassicProjectView("/project/6b12c0609434c670b1286937/print", new URLSearchParams("view=x"))).toBe(false);
  });

  it("runs on /link, the emailed links' page: this app's CSP, never cached, and no Referer carrying the token", () => {
    expect(config.matcher).toContain("/link");
    const response = middleware(new NextRequest("http://localhost:3000/link?t=test-token"));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src");
  });

  it("runs on /dashboard, so the overview gets this app's CSP and is never cached", () => {
    expect(config.matcher).toContain("/dashboard");
    expect(NO_STORE_PATHS).toContain("/dashboard");
  });

  it("runs on /order/{id}, so the order's step 2 gets this app's CSP and is never cached; deeper order pages stay on the backend", () => {
    expect(config.matcher).toContain("/order/:id");
    const response = middleware(new NextRequest("http://localhost:3000/order/testOrder1"));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Security-Policy")).toContain("'strict-dynamic'");
    expect(ORDER_STEP.test("/order/testOrder1")).toBe(true);
    expect(ORDER_STEP.test("/order/testOrder1/details")).toBe(false);
    expect(ORDER_STEP.test("/order/testOrder1/complete")).toBe(false);
  });

  it("runs on /order/{id}/details, \"Your details\": this app's CSP with the spam check, never cached", () => {
    expect(config.matcher).toContain("/order/:id/details");
    const response = middleware(new NextRequest("http://localhost:3000/order/testOrder1/details"));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-src https://challenges.cloudflare.com");
    expect(ORDER_DETAILS.test("/order/testOrder1/details")).toBe(true);
    expect(ORDER_DETAILS.test("/order/testOrder1")).toBe(false);
    expect(ORDER_DETAILS.test("/order/a/b/details")).toBe(false);
  });

  it("runs on /account/orders/{id}, so one order gets this app's CSP and is never cached", () => {
    expect(config.matcher).toContain("/account/orders/:id");
    const response = middleware(new NextRequest("http://localhost:3000/account/orders/AbCdEfGhIjKlMnOpQrStUv"));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Content-Security-Policy")).toContain("'strict-dynamic'");
    expect(ACCOUNT_ORDER.test("/account/orders/AbCdEfGhIjKlMnOpQrStUv")).toBe(true);
    expect(ACCOUNT_ORDER.test("/account/orders")).toBe(false);
    expect(ACCOUNT_ORDER.test("/account/orders/x/pdf")).toBe(false);
    expect(ACCOUNT_ORDER.test("/account/orders/AbCdEfGhIjKlMnOpQrStUv/results")).toBe(true);
  });

  it("runs on /order/{id}/complete, the return from Stripe: this app's CSP, never cached, and no Referer carrying the session id", () => {
    expect(config.matcher).toContain("/order/:id/complete");
    const response = middleware(new NextRequest("http://localhost:3000/order/testOrder1/complete?session_id=cs_test_abc"));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("Content-Security-Policy")).toContain("'strict-dynamic'");
    expect(ORDER_COMPLETE.test("/order/testOrder1/complete")).toBe(true);
    expect(ORDER_COMPLETE.test("/order/testOrder1/details")).toBe(false);
    expect(ORDER_COMPLETE.test("/order/a/b/complete")).toBe(false);
  });
});
