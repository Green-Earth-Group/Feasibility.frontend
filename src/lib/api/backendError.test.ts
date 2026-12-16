import { backendErrorBody } from "./backendError";

const h = new Map<string, string>();
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (k: string) => h.get(k) ?? null }),
  cookies: async () => ({ toString: () => "fe_session=abc" }),
}));

const res = (status: number, body: string, type: string) => new Response(body, { status, headers: { "Content-Type": type } });
const ERR = '{"success":false,"code":"HTTP_ERROR","msg":"Project not found","data":{}}';

describe("backendErrorBody", () => {
  beforeEach(() => h.clear());

  it("returns the backend's JSON error for the page's own path, asked with the visitor's cookie", async () => {
    h.set("x-page-path", "/project/000000000000000000000000");
    const fetcher = vi.fn(async () => res(404, ERR, "application/json"));
    expect(await backendErrorBody(fetcher)).toBe(ERR);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/project\/000000000000000000000000$/);
    expect((init.headers as Record<string, string>).Cookie).toBe("fe_session=abc");
    expect(init.redirect).toBe("manual");
  });

  it("returns nothing for an HTML answer, a success, a failed call or an odd path", async () => {
    h.set("x-page-path", "/project/x");
    expect(await backendErrorBody(vi.fn(async () => res(404, "<html></html>", "text/html")))).toBe("");
    expect(await backendErrorBody(vi.fn(async () => res(200, "{}", "application/json")))).toBe("");
    expect(await backendErrorBody(vi.fn(async () => Promise.reject(new TypeError("down"))))).toBe("");
    h.set("x-page-path", "//evil.example/x?y");
    const fetcher = vi.fn();
    expect(await backendErrorBody(fetcher)).toBe("");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
