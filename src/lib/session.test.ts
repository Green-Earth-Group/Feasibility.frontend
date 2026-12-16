/**
 * Sign-in pages only without a session (ISO/IEC 27001:2022 A.5.15 access control, A.8.5 secure authentication).
 * The app never reads the token: it forwards the visitor's own Cookie header to the backend and trusts only a home
 * path on this site. GDPR Art. 5(1)(c): the answer it uses holds no personal data.
 */
import { sessionState, signedInHome } from "./session";

const answer = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("signedInHome", () => {
  it("asks nothing without an access_token cookie", async () => {
    const fetcher = answer(200, { signed_in: true, home: "/account" });
    expect(await signedInHome(null, fetcher)).toBeNull();
    expect(await signedInHome("theme=dark; access_token=", fetcher)).toBeNull();
    expect(await signedInHome("other_access_token=x", fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("forwards only the visitor's cookie to the backend's session endpoint, never cached", async () => {
    const fetcher = answer(200, { signed_in: true, role: "customer", home: "/account" });
    expect(await signedInHome("access_token=abc; theme=dark", fetcher)).toBe("/account");
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/auth\/session$/);
    expect(init.cache).toBe("no-store");
    expect((init.headers as Record<string, string>).Cookie).toBe("access_token=abc; theme=dark");
  });

  it("counts a signed-out answer, an error or no answer as signed out", async () => {
    expect(await signedInHome("access_token=x", answer(200, { signed_in: false }))).toBeNull();
    expect(await signedInHome("access_token=x", answer(429, { success: false }))).toBeNull();
    expect(await signedInHome("access_token=x", answer(200, "nonsense"))).toBeNull();
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await signedInHome("access_token=x", down)).toBeNull();
  });

  it("never sends a visitor off this site, whatever the answer says", async () => {
    expect(await signedInHome("access_token=x", answer(200, { signed_in: true, home: "https://evil.example.org" }))).toBe(
      "/dashboard",
    );
    expect(await signedInHome("access_token=x", answer(200, { signed_in: true, home: "//evil.example.org" }))).toBe(
      "/dashboard",
    );
  });
});

describe("signedInHome, whoever is signed in", () => {
  it("sends every signed-in client or customer to their home: the sign-in pages are only for visitors without a session", async () => {
    for (const [role, home] of [["client", "/dashboard"], ["customer", "/account"]]) {
      expect(await signedInHome("access_token=x", answer(200, { signed_in: true, role, home }))).toBe(home);
    }
  });

  it("sends a staff session to the staff page, never into the client app", async () => {
    expect(await signedInHome("access_token=x", answer(200, { signed_in: true, role: "admin", home: "/dashboard" }))).toBe("/staff");
  });
});

describe("sessionState", () => {
  it("gives the role and home of a signed-in visitor", async () => {
    expect(await sessionState("access_token=x", answer(200, { signed_in: true, role: "client", home: "/dashboard" }))).toEqual({
      role: "client",
      home: "/dashboard",
    });
  });

  it("reads a missing or unknown role as customer, as the backend's access control does", async () => {
    for (const role of [undefined, "Admin ", "superuser", 7]) {
      const state = await sessionState("access_token=x", answer(200, { signed_in: true, role, home: "/account" }));
      expect(state?.role).toBe("customer");
    }
  });

  it("is null when signed out", async () => {
    expect(await sessionState("access_token=x", answer(200, { signed_in: false }))).toBeNull();
    expect(await sessionState(null, answer(200, { signed_in: true, role: "client" }))).toBeNull();
  });
});
