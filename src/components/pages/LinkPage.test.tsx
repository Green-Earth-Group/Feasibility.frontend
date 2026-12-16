import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LINK_MESSAGES, headingFor, stateFor } from "@/components/forms/useLinkFlow";
import { LinkPage } from "./LinkPage";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Routes = Record<string, () => Response>;
function backend(routes: Routes) {
  const fn = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) => {
    void _init;
    const route = routes[String(url)];
    if (!route) throw new TypeError("offline");
    return route();
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function open(url: string) {
  window.history.replaceState(null, "", url);
}

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  open("/");
});

const visible = (id: string) => expect(document.getElementById(id)).toBeVisible();

describe("stateFor and headingFor", () => {
  it("maps each check to its state", () => {
    expect(stateFor({ state: "valid", purpose: "order_confirm" })).toBe("confirm");
    expect(stateFor({ state: "valid", purpose: "signin" })).toBe("signin");
    expect(stateFor({ state: "used" })).toBe("used");
    expect(stateFor({ state: "expired" })).toBe("expired");
    expect(stateFor({ state: "weird" })).toBe("invalid");
    expect(stateFor({ state: "valid", purpose: "unknown" })).toBe("invalid");
  });

  it("keeps the promise only while the link can be used", () => {
    expect(headingFor("confirm", "order_confirm").title).toBe("Confirm your email.");
    expect(headingFor("signin", "signin")).toMatchObject({ title: "Sign in to Feasibility.Earth.", documentTitle: "Sign in · Feasibility.Earth" });
    expect(headingFor("used", "signin")).toMatchObject({ title: "Your emailed link.", ledeHidden: true });
  });
});

describe("LinkPage", () => {
  it("without a token says the link is incomplete and calls nothing", async () => {
    const fetch = backend({});
    open("/link");
    render(<LinkPage support="info@feasibility.earth" />);
    await waitFor(() => visible("stateIncomplete"));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your emailed link.");
    expect(document.getElementById("pageLede")).not.toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("removes the token from the address and checks it without using it", async () => {
    const fetch = backend({ "/api/auth/link/check": () => json(200, { state: "valid", purpose: "signin", email_masked: "t***@example.com" }) });
    open("/link?t=secret");
    render(<LinkPage support="s@example.com" />);
    await waitFor(() => visible("stateSignin"));
    expect(window.location.search).toBe("");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ token: "secret" });
    expect(document.getElementById("signinEmail")).toHaveTextContent("t***@example.com");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sign in to Feasibility.Earth.");
    await waitFor(() => expect(document.querySelector("title")?.textContent).toBe("Sign in · Feasibility.Earth"));
  });

  it("confirms an order: shows the ref, redeems on the press only, hands the address over, goes on", async () => {
    const navigate = vi.fn();
    const fetch = backend({
      "/api/auth/link/check": () => json(200, { state: "valid", purpose: "order_confirm", ref: "FE-1234", email_masked: "t***@example.com", signed_in_as_other: true }),
      "/api/auth/link/redeem": () => json(200, { redirect: "/account/orders/FE-1234", email: "tester@example.com" }),
    });
    open("/link?t=tok");
    render(<LinkPage support="s@example.com" navigate={navigate} />);
    await waitFor(() => visible("stateConfirm"));
    expect(screen.getByText("FE-1234")).toHaveClass("link-ref");
    expect(screen.getByText(/You are signed in as another account/)).toHaveClass("fe-alert-warn");
    expect(fetch).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Confirm and continue" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/account/orders/FE-1234"));
    expect(sessionStorage.getItem("fe_login_email")).toBe("tester@example.com");
  });

  it("a used link offers the server's continue address when it has one", async () => {
    backend({ "/api/auth/link/check": () => json(200, { state: "used", continue_url: "/account" }) });
    open("/link?t=tok");
    render(<LinkPage support="s@example.com" />);
    await waitFor(() => visible("stateUsed"));
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/account");
  });

  it("an expired order link can ask for a new one", async () => {
    backend({
      "/api/auth/link/check": () => json(200, { state: "expired", purpose: "order_confirm", renewable: true }),
      "/api/auth/link/renew": () => json(200, { msg: "We have emailed a new link." }),
    });
    open("/link?t=tok");
    render(<LinkPage support="s@example.com" />);
    await waitFor(() => visible("stateExpired"));
    visible("expiredRenewText");
    await userEvent.click(screen.getByRole("button", { name: "Send me a new link" }));
    await waitFor(() => visible("stateRenewed"));
    expect(screen.getByText("We have emailed a new link.")).toBeVisible();
    await waitFor(() => expect(document.getElementById("stateRenewed")).toHaveFocus());
  });

  it("an expired sign-in link sends to the sign-in page instead", async () => {
    backend({ "/api/auth/link/check": () => json(200, { state: "expired", purpose: "signin" }) });
    open("/link?t=tok");
    render(<LinkPage support="s@example.com" />);
    await waitFor(() => visible("stateExpired"));
    expect(screen.queryByRole("button", { name: "Send me a new link" })).toBeNull();
    visible("expiredSigninText");
  });

  it("a staff account is sent to the password sign-in", async () => {
    backend({
      "/api/auth/link/check": () => json(200, { state: "valid", purpose: "signin" }),
      "/api/auth/link/redeem": () => json(403, { code: "STAFF_PASSWORD_ONLY" }),
    });
    open("/link?t=tok");
    render(<LinkPage support="s@example.com" />);
    await waitFor(() => visible("stateSignin"));
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => visible("stateStaff"));
    expect(screen.getAllByRole("link", { name: "Sign in" }).some((a) => a.getAttribute("href") === "/login?notice=staff")).toBe(true);
  });

  it("a link used up meanwhile (410) shows what it is now", async () => {
    backend({
      "/api/auth/link/check": () => json(200, { state: "valid", purpose: "signin" }),
      "/api/auth/link/redeem": () => json(410, { state: "used" }),
    });
    open("/link?t=tok");
    render(<LinkPage support="s@example.com" />);
    await waitFor(() => visible("stateSignin"));
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => visible("stateUsed"));
  });

  it("says too many attempts on 429, and network errors on the check", async () => {
    backend({ "/api/auth/link/check": () => json(429, {}) });
    open("/link?t=tok");
    const { unmount } = render(<LinkPage support="s@example.com" />);
    await waitFor(() => visible("stateInvalid"));
    expect(screen.getByRole("alert")).toHaveTextContent(LINK_MESSAGES.tooMany);
    unmount();

    backend({});
    open("/link?t=tok");
    render(<LinkPage support="s@example.com" />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(LINK_MESSAGES.networkOnCheck));
  });

  it("shows the backend's message when redeeming fails otherwise", async () => {
    backend({
      "/api/auth/link/check": () => json(200, { state: "valid", purpose: "signin" }),
      "/api/auth/link/redeem": () => json(500, { msg: "Try later." }),
    });
    open("/link?t=tok");
    render(<LinkPage support="s@example.com" />);
    await waitFor(() => visible("stateSignin"));
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Try later.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });
});
