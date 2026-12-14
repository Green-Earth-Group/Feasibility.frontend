import { ApiError, GENERIC_ERROR_MESSAGE, NETWORK_ERROR_MESSAGE, apiFetch, postJson } from "./client";

function respond(status: number, body: unknown): typeof fetch {
  return vi.fn(async () =>
    new Response(body === undefined ? "" : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  ) as unknown as typeof fetch;
}

describe("apiFetch", () => {
  it("returns the envelope on success and sends JSON same-origin", async () => {
    const fetcher = respond(200, { success: true, msg: "ok", data: { id: "1" } });
    const out = await apiFetch<{ id: string }>("/api/thing", { method: "POST", json: { a: 1 } }, fetcher);
    expect(out.data).toEqual({ id: "1" });
    const [url, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("/api/thing");
    expect(init.credentials).toBe("same-origin");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.body).toBe('{"a":1}');
  });

  it("sends no body or content type on a GET", async () => {
    const fetcher = respond(200, { success: true });
    await apiFetch("/api/thing", {}, fetcher);
    const [, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(init.body).toBeUndefined();
    expect(init.headers["Content-Type"]).toBeUndefined();
  });

  it("raises the backend's code and message", async () => {
    const fetcher = respond(401, { success: false, code: "INVALID_CREDENTIALS", msg: "Invalid email or password." });
    await expect(apiFetch("/api/auth/login", { method: "POST", json: {} }, fetcher)).rejects.toMatchObject({
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid email or password.",
    });
  });

  it("treats success:false as an error even with 200", async () => {
    const fetcher = respond(200, { success: false, code: "NOPE", msg: "No." });
    await expect(apiFetch("/api/x", {}, fetcher)).rejects.toBeInstanceOf(ApiError);
  });

  it("names a 413 without JSON as too large", async () => {
    const fetcher = vi.fn(async () => new Response("<html>413</html>", { status: 413 })) as unknown as typeof fetch;
    await expect(apiFetch("/api/project/create", { method: "POST" }, fetcher)).rejects.toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
      message: GENERIC_ERROR_MESSAGE,
    });
  });

  it("turns a failed connection into a network error", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    await expect(apiFetch("/api/x", {}, fetcher)).rejects.toMatchObject({ code: "NETWORK_ERROR", message: NETWORK_ERROR_MESSAGE });
  });

  it("refuses an absolute URL", async () => {
    await expect(apiFetch("https://elsewhere.example/api", {}, respond(200, {}))).rejects.toThrow(/same-origin/);
  });
});

describe("postJson", () => {
  it("returns status and body for success and failure alike", async () => {
    const ok = await postJson("/api/auth/link/check", { token: "t" }, respond(200, { state: "valid" }));
    expect(ok).toEqual({ status: 200, ok: true, body: { state: "valid" } });
    const gone = await postJson("/api/auth/link/redeem", { token: "t" }, respond(410, { state: "used" }));
    expect(gone).toEqual({ status: 410, ok: false, body: { state: "used" } });
  });

  it("gives an empty body when the answer is not JSON", async () => {
    const fetcher = vi.fn(async () => new Response("oops", { status: 502 })) as unknown as typeof fetch;
    expect(await postJson("/api/x", {}, fetcher)).toEqual({ status: 502, ok: false, body: {} });
  });

  it("throws a network error only when nothing answered", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    await expect(postJson("/api/x", {}, fetcher)).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });
});
