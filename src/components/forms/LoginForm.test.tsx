import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm, MESSAGES, linkErrorMessage } from "./LoginForm";

type Handler = (url: string, body: Record<string, unknown>) => Response;

function mockFetch(handler: Handler) {
  const fn = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
    handler(String(url), init?.body ? JSON.parse(String(init.body)) : {}),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const PASSWORD = "not-a-real-password";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(props: Partial<Parameters<typeof LoginForm>[0]> = {}) {
  const navigate = vi.fn();
  const user = userEvent.setup();
  render(<LoginForm linksOn={false} nextPath="/dashboard" navigate={navigate} {...props} />);
  return { user, navigate };
}

describe("LoginForm, links off (password only)", () => {
  it("shows only the password sign-in, with no mode toggle", () => {
    setup();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeVisible();
    expect(screen.queryByRole("button", { name: MESSAGES.toPassword })).toBeNull();
    expect(document.getElementById("linkPanel")).not.toBeVisible();
  });

  it("asks for the address first", async () => {
    const fetch = mockFetch(() => json(200, {}));
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByLabelText("Email address")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(MESSAGES.emailMissing);
    expect(screen.getByLabelText("Email address")).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a malformed address", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Email address"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(MESSAGES.emailInvalid);
  });

  it("asks for the password in the banner and focuses the password", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Email address"), "tester@example.com");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toHaveTextContent(MESSAGES.passwordMissing);
    expect(screen.getByLabelText("Password")).toHaveFocus();
  });

  it("Enter in the address moves on to an empty password", async () => {
    const fetch = mockFetch(() => json(200, {}));
    const { user } = setup();
    await user.type(screen.getByLabelText("Email address"), "tester@example.com{Enter}");
    expect(screen.getByLabelText("Password")).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("signs in, remembers identity in the chosen storage and goes on", async () => {
    const fetch = mockFetch((url) => {
      expect(url).toBe("/api/auth/login");
      return json(200, {
        success: true,
        data: { _id: "u1", firstName: "Test", lastName: "User", email: "tester@example.com", role: "admin" },
      });
    });
    const { user, navigate } = setup({ nextPath: "/project/1" });
    await user.type(screen.getByLabelText("Email address"), " tester@example.com ");
    await user.type(screen.getByLabelText("Password"), PASSWORD);
    await user.click(screen.getByRole("checkbox", { name: "Keep me signed in" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/project/1"));
    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
    expect(body).toEqual({ email: "tester@example.com", password: PASSWORD, role: "user", remember: true, app: "client", website_url: "" });
    expect(localStorage.getItem("user_role")).toBe("admin");
    expect(localStorage.getItem("user_name")).toBe("Test User");
    expect(sessionStorage.getItem("user_id")).toBeNull();
    expect(localStorage.getItem("access_token")).toBeNull();
  });

  it("keeps identity for the session only without Keep me signed in", async () => {
    mockFetch(() => json(200, { success: true, data: { _id: "u1", email: "tester@example.com" } }));
    const { user, navigate } = setup();
    await user.type(screen.getByLabelText("Email address"), "tester@example.com");
    await user.type(screen.getByLabelText("Password"), PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(sessionStorage.getItem("user_id")).toBe("u1");
    expect(localStorage.getItem("user_id")).toBeNull();
  });

  it("shows the backend's message on a failed sign-in and focuses it", async () => {
    mockFetch(() => json(401, { success: false, code: "INVALID_CREDENTIALS", msg: "Invalid email or password." }));
    const { user, navigate } = setup();
    await user.type(screen.getByLabelText("Email address"), "tester@example.com");
    await user.type(screen.getByLabelText("Password"), PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    const alert = await screen.findByText("Invalid email or password.");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("uses its own wording when the backend sends none", async () => {
    mockFetch(() => new Response("bad gateway", { status: 502 }));
    const { user } = setup();
    await user.type(screen.getByLabelText("Email address"), "tester@example.com");
    await user.type(screen.getByLabelText("Password"), PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText(MESSAGES.noMatch)).toBeInTheDocument();
  });

  it("says network error when the request cannot be made", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const { user } = setup();
    await user.type(screen.getByLabelText("Email address"), "tester@example.com");
    await user.type(screen.getByLabelText("Password"), PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText(/Network error/)).toBeInTheDocument();
  });

  it("shows an old link's error in its links-off wording", () => {
    setup({ linkError: "magic_link_invalid" });
    expect(screen.getByRole("alert")).toHaveTextContent("That link no longer works.");
  });
});

describe("LoginForm, links on", () => {
  it("offers the link first, and the password behind the toggle", async () => {
    const { user } = setup({ linksOn: true });
    expect(screen.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
    const toggle = screen.getByRole("button", { name: MESSAGES.toPassword });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeVisible();
    expect(screen.getByRole("button", { name: MESSAGES.toLink })).toHaveAttribute("aria-expanded", "true");
  });

  it("opens on the password for staff", () => {
    setup({ linksOn: true, notice: "staff" });
    expect(screen.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  it("sends a link and shows the answer, then lets another address be used", async () => {
    const fetch = mockFetch((url, body) => {
      expect(url).toBe("/api/auth/magic-link/request");
      expect(body).toMatchObject({ email: "tester@example.com", next: "/project/9" });
      return json(200, { success: true, msg: "If an account uses that address, we have emailed it a link." });
    });
    const { user } = setup({ linksOn: true, linkNext: "/project/9" });
    await user.type(screen.getByLabelText("Email address"), "tester@example.com");
    await user.click(screen.getByRole("button", { name: "Email me a sign-in link" }));
    expect(await screen.findByRole("heading", { name: "Check your email." })).toBeVisible();
    expect(screen.getByText(/we have emailed it a link/)).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Use another address" }));
    expect(screen.getByLabelText("Email address")).toBeVisible();
  });

  it("treats a 422 as a bad address", async () => {
    mockFetch(() => json(422, { success: false, code: "VALIDATION_ERROR", msg: "x" }));
    const { user } = setup({ linksOn: true });
    await user.type(screen.getByLabelText("Email address"), "tester@example.com");
    await user.click(screen.getByRole("button", { name: "Email me a sign-in link" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(MESSAGES.emailInvalid),
    );
  });

  it("falls back to its own wording when sending fails without a message", async () => {
    mockFetch(() => new Response("", { status: 503 }));
    const { user } = setup({ linksOn: true });
    await user.type(screen.getByLabelText("Email address"), "tester@example.com");
    await user.click(screen.getByRole("button", { name: "Email me a sign-in link" }));
    expect(await screen.findByText(MESSAGES.linkFailed)).toBeInTheDocument();
  });
});

describe("linkErrorMessage", () => {
  it("words each reason for links on and off, and ignores unknown ones", () => {
    expect(linkErrorMessage("link_invalid", true)).toMatch(/Ask for a new one below/);
    expect(linkErrorMessage("link_invalid", false)).toBe("That link no longer works.");
    expect(linkErrorMessage("report_link_invalid", false)).toMatch(/Sign in to download/);
    expect(linkErrorMessage("whatever", true)).toBeNull();
    expect(linkErrorMessage(null, true)).toBeNull();
  });
});

describe("handover from /link", () => {
  it("fills the address handed over, then forgets it", () => {
    sessionStorage.setItem("fe_login_email", "handed@example.com");
    setup();
    expect(screen.getByLabelText("Email address")).toHaveValue("handed@example.com");
    expect(sessionStorage.getItem("fe_login_email")).toBeNull();
  });

  it("removes tokens an old page left in storage", () => {
    localStorage.setItem("access_token", "old");
    sessionStorage.setItem("refresh_token", "old");
    setup();
    expect(localStorage.getItem("access_token")).toBeNull();
    expect(sessionStorage.getItem("refresh_token")).toBeNull();
  });
});
