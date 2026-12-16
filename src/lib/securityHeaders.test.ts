import { contentSecurityPolicy, makeNonce } from "./securityHeaders";

describe("contentSecurityPolicy", () => {
  const csp = contentSecurityPolicy("abc123");
  const directives = Object.fromEntries(
    csp.split("; ").map((d) => {
      const [name, ...values] = d.split(" ");
      return [name, values.join(" ")];
    }),
  );

  it("keeps the backend's sign-in page policy", () => {
    expect(directives["default-src"]).toBe("'self'");
    expect(directives["style-src"]).toBe("'self'");
    expect(directives["img-src"]).toBe("'self' data:");
    expect(directives["font-src"]).toBe("'self'");
    expect(directives["connect-src"]).toBe("'self'");
    expect(directives["form-action"]).toBe("'self'");
    expect(directives["frame-src"]).toBe("'none'");
    expect(directives["base-uri"]).toBe("'none'");
    expect(directives["object-src"]).toBe("'none'");
    expect(directives["frame-ancestors"]).toBe("'none'");
  });

  it("allows scripts only from this origin or with the nonce", () => {
    expect(directives["script-src"]).toBe("'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("frames nothing, and loads Cloudflare Turnstile only when the page asks for it", () => {
    expect(csp).toContain("frame-src 'none'");
    expect(csp).not.toContain("challenges.cloudflare.com");
    const order = contentSecurityPolicy("n", { turnstile: true });
    expect(order).toContain("frame-src https://challenges.cloudflare.com;");
    expect(order).toContain("script-src 'self' 'nonce-n' 'strict-dynamic' https://challenges.cloudflare.com");
    expect(order).toContain("style-src 'self';");
  });

  it("relaxes eval and websockets in development only", () => {
    const dev = contentSecurityPolicy("n", { dev: true });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("connect-src 'self' ws:");
  });
});

describe("makeNonce", () => {
  it("is 16 random bytes, base64, different every time", () => {
    const a = makeNonce();
    const b = makeNonce();
    expect(a).not.toBe(b);
    expect(atob(a)).toHaveLength(16);
  });
});
