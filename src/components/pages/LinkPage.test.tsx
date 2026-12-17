/**
 * /link (ISO/IEC 27001:2022 A.8.5 secure authentication, A.8.28 secure coding): opening the page uses nothing up;
 * the token leaves the address bar at once; only the button redeems; the browser goes only to a path on this site.
 * GDPR Art. 5(1)(f): the page shows the address masked, as the backend sends it.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LinkPage, readLinkCheck, samePath } from "./LinkPage";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
type Call = { path: string; body: unknown };

function api(answer: (path: string) => Response) {
  const calls: Call[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return answer(path);
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

const VALID = { state: "valid", purpose: "order_confirm", email_masked: "t***@example.test", ref: "FE-1001", signed_in_as_other: false, continue_url: null, renewable: false };

function open(search: string, answer: (path: string) => Response) {
  window.history.replaceState(null, "", `/link${search}`);
  const navigate = vi.fn();
  const { fetcher, calls } = api(answer);
  render(<LinkPage support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} navigate={navigate} />);
  return { calls, navigate };
}

afterEach(() => sessionStorage.clear());

describe("LinkPage", () => {
  it("checks the link without using it, and takes the token out of the address at once", async () => {
    const { calls } = open("?t=test-token", () => json(200, VALID));
    expect(window.location.pathname + window.location.search).toBe("/link");
    expect(await screen.findByText("FE-1001")).toBeInTheDocument();
    expect(screen.getByText("t***@example.test")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Confirm your email.");
    expect(calls).toEqual([{ path: "/api/auth/link/check", body: { token: "test-token" } }]);
  });

  it("redeems only on the button, then goes where the server says", async () => {
    const { calls, navigate } = open("?t=test-token", (p) => (p.endsWith("/check") ? json(200, VALID) : json(200, { success: true, redirect: "/account/orders/FE-1001" })));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm and continue" }));
    expect(calls.map((c) => c.path)).toEqual(["/api/auth/link/check", "/api/auth/link/redeem"]);
    expect(navigate).toHaveBeenCalledWith("/account/orders/FE-1001");
  });

  it("never follows a redirect off this site", async () => {
    const { navigate } = open("?t=test-token", (p) => (p.endsWith("/check") ? json(200, VALID) : json(200, { success: true, redirect: "//evil.example/x" })));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm and continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(navigate).not.toHaveBeenCalled();
    expect(samePath("https://evil.example")).toBeNull();
    expect(samePath("/\\evil.example")).toBeNull();
    expect(samePath("/account")).toBe("/account");
  });

  it("signs in with a sign-in link, and hands the address to the sign-in page when the server asks", async () => {
    const { navigate } = open("?t=test-token", (p) =>
      p.endsWith("/check") ? json(200, { ...VALID, purpose: "signin", signed_in_as_other: true }) : json(200, { success: true, redirect: "/login", email: "test.user@example.test" }),
    );
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Sign in to Feasibility.Earth.");
    expect(screen.getByRole("status")).toHaveTextContent("You are signed in as another account. Continuing signs you in as t***@example.test.");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(navigate).toHaveBeenCalledWith("/login");
    expect(sessionStorage.getItem("fe_login_email")).toBe("test.user@example.test");
  });

  it("says a used link is used, with Continue to where it led", async () => {
    open("?t=test-token", () => json(200, { ...VALID, state: "used", continue_url: "/account/orders/FE-1001" }));
    expect(await screen.findByRole("heading", { name: "This link has already been used." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/account/orders/FE-1001");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your emailed link.");
  });

  it("shows what a link became when it was used up meanwhile (410)", async () => {
    open("?t=test-token", (p) => (p.endsWith("/check") ? json(200, VALID) : json(410, { success: false, code: "LINK_USED", state: "used", msg: "Used." })));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm and continue" }));
    expect(await screen.findByRole("heading", { name: "This link has already been used." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("renews an expired order link", async () => {
    const { calls } = open("?t=test-token", (p) => (p.endsWith("/check") ? json(200, { ...VALID, state: "expired", renewable: true }) : json(202, { success: true, msg: "We have emailed a new link." })));
    await userEvent.click(await screen.findByRole("button", { name: "Send me a new link" }));
    expect(await screen.findByRole("heading", { name: "Check your email." })).toBeInTheDocument();
    expect(screen.getByText("We have emailed a new link.")).toBeInTheDocument();
    expect(calls.at(-1)).toEqual({ path: "/api/auth/link/renew", body: { token: "test-token" } });
  });

  it("sends an expired sign-in link to the sign-in page", async () => {
    open("?t=test-token", () => json(200, { ...VALID, purpose: "signin", state: "expired" }));
    expect(await screen.findByText("Ask for a new sign-in link on the sign-in page.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send me a new link" })).toBeNull();
  });

  it("sends a staff account to the password sign-in", async () => {
    open("?t=test-token", (p) => (p.endsWith("/check") ? json(200, { ...VALID, purpose: "signin" }) : json(403, { success: false, code: "STAFF_PASSWORD_ONLY", msg: "Staff." })));
    await userEvent.click(await screen.findByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?notice=staff");
  });

  it("says a link without a token is incomplete, and asks nothing", async () => {
    const { calls } = open("", () => json(200, VALID));
    expect(await screen.findByRole("heading", { name: "This link is incomplete." })).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it("says when the network or the rate limit stops the check", async () => {
    open("?t=test-token", () => json(429, { success: false, code: "RATE_LIMITED" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts from this network.");
    expect(screen.getByRole("heading", { name: "This link does not work." })).toBeInTheDocument();
  });

  it("reads only what it shows from the check, and drops a continue address off this site", () => {
    expect(readLinkCheck({ state: "used", continue_url: "https://evil.example" }).continueUrl).toBeNull();
    expect(readLinkCheck(null).state).toBe("invalid");
  });
});
