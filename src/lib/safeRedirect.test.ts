import { DEFAULT_REDIRECT, safeRedirectPath, signInReturn } from "./safeRedirect";

describe("safeRedirectPath", () => {
  it.each(["/dashboard", "/project/abc?tab=carbon", "/account#orders"])("keeps the site path %s", (p) => {
    expect(safeRedirectPath(p)).toBe(p);
  });

  it.each([
    ["absolute URL", "https://evil.example/x"],
    ["scheme-relative", "//evil.example"],
    ["backslash variant", "/\\evil.example"],
    ["backslash later", "/a\\b"],
    ["header splitting", "/a\r\nSet-Cookie: x=1"],
    ["tab", "/a\tb"],
    ["control char", "/a\u0001"],
    ["relative", "dashboard"],
    ["empty", ""],
  ])("falls back to the dashboard for %s", (_, p) => {
    expect(safeRedirectPath(p)).toBe(DEFAULT_REDIRECT);
  });

  it("falls back for non-strings", () => {
    expect(safeRedirectPath(undefined)).toBe(DEFAULT_REDIRECT);
    expect(safeRedirectPath(42)).toBe(DEFAULT_REDIRECT);
  });
});

describe("signInReturn", () => {
  it("keeps a site path", () => {
    expect(signInReturn("/project/1")).toBe("/project/1");
  });

  it.each(["/login", "/LOGIN/", "/login?x=1", "/link", "/link/x", "/api", "/api/auth/login"])(
    "never returns to %s",
    (p) => {
      expect(signInReturn(p)).toBeNull();
    },
  );

  it("allows paths that only start with the same letters", () => {
    expect(signInReturn("/linked-orders")).toBe("/linked-orders");
  });

  it("refuses unsafe and over-long targets", () => {
    expect(signInReturn("//evil.example")).toBeNull();
    expect(signInReturn(`/${"a".repeat(500)}`)).toBeNull();
    expect(signInReturn(null)).toBeNull();
  });
});
