/**
 * /account (ISO/IEC 27001:2022 A.5.15, A.5.17, A.8.5; GDPR Art. 16, Art. 32): the holder renames themselves and changes
 * their password with the current one; the email is shown, never editable; a session that ended goes to sign-in and
 * back; the page sends passwords only to the change endpoint and clears them after.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountSettingsView, passwordErrors } from "./AccountSettingsView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ME = { name: "Jay Client", first_name: "Jay", last_name: "Client", initials: "JC", email: "jay@example.org", role: "Client", role_key: "client" };
const OLD = "old-password-for-tests";
const NEW = "a-new-password-for-tests";

type Handler = (init: RequestInit) => Response;

function api(routes: Partial<Record<string, Handler>> = {}) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = String(input);
    const method = init.method ?? "GET";
    calls.push({ path, method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const handler = routes[`${method} ${path}`];
    if (handler) return handler(init);
    if (method === "GET" && path === "/api/auth/me") return json(200, { success: true, data: ME });
    throw new Error(`unexpected ${method} ${path}`);
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

const view = (fetcher: typeof fetch, role: "client" | "customer" = "client") =>
  render(<AccountSettingsView role={role} support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

afterEach(() => vi.unstubAllGlobals());

describe("AccountSettingsView: details", () => {
  it("shows the name to edit and the email as read-only text", async () => {
    view(api().fetcher);
    expect(await screen.findByLabelText("First name")).toHaveValue("Jay");
    expect(screen.getByLabelText(/Last name/)).toHaveValue("Client");
    expect(screen.getByText("jay@example.org").tagName).toBe("DD");
    expect(screen.queryByDisplayValue("jay@example.org")).toBeNull();
    expect(screen.getByRole("link", { name: "info@feasibility.earth" })).toHaveAttribute("href", "mailto:info@feasibility.earth");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("saves a new name and the sidebar shows it", async () => {
    const { fetcher, calls } = api({
      "PATCH /api/auth/me": () => json(200, { success: true, data: { ...ME, name: "Jamie Client", first_name: "Jamie" } }),
    });
    view(fetcher);
    const first = await screen.findByLabelText("First name");
    await userEvent.clear(first);
    await userEvent.type(first, "Jamie");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Your name was saved.")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ first_name: "Jamie", last_name: "Client" });
    const side = screen.getByRole("complementary", { name: "Menu" });
    expect(within(side).getByText("Jamie Client")).toBeInTheDocument();
  });

  it("asks for a first name before sending anything", async () => {
    const { fetcher, calls } = api();
    view(fetcher);
    await userEvent.clear(await screen.findByLabelText("First name"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter your first name.")).toBeVisible();
    expect(screen.getByLabelText("First name")).toHaveAttribute("aria-invalid", "true");
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });
});

describe("AccountSettingsView: password", () => {
  const VERIFIED = { "POST /api/auth/verify-password": () => json(200, { success: true }) };

  async function enterCurrent(current = OLD) {
    await userEvent.type(await screen.findByLabelText("Current password"), current);
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  }
  async function enterNew(next: string, confirm = next) {
    await userEvent.type(await screen.findByLabelText("New password"), next);
    await userEvent.type(screen.getByLabelText("New password, again"), confirm);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
  }

  it("starts with the current password only", async () => {
    view(api().fetcher);
    expect(await screen.findByLabelText("Current password")).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("checks the current password with the server, then hides it and asks for the new one", async () => {
    const { fetcher, calls } = api(VERIFIED);
    view(fetcher);
    await enterCurrent();
    expect(await screen.findByLabelText("New password")).toHaveFocus();
    expect(screen.queryByLabelText("Current password")).toBeNull();
    expect(calls.find((c) => c.path === "/api/auth/verify-password")?.body).toEqual({ current_password: OLD });
  });

  it("keeps a wrong current password on the first step", async () => {
    const { fetcher } = api({
      "POST /api/auth/verify-password": () => json(400, { success: false, code: "CURRENT_PASSWORD_WRONG", msg: "Your current password is not right." }),
    });
    view(fetcher);
    await enterCurrent("not-the-password");
    expect(await screen.findByText("Your current password is not right.")).toBeVisible();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("asks for nothing from the server without a current password", async () => {
    const { fetcher, calls } = api();
    view(fetcher);
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(screen.getByText("Enter your current password.")).toBeVisible();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("changes the password, sending the verified current one again, then starts over with nothing kept", async () => {
    const { fetcher, calls } = api({ ...VERIFIED, "POST /api/auth/change-password": () => json(200, { success: true }) });
    view(fetcher);
    await enterCurrent();
    await enterNew(NEW);
    expect(await screen.findByText(/Your password was changed/)).toBeInTheDocument();
    expect(calls.find((c) => c.path === "/api/auth/change-password")?.body).toEqual({ current_password: OLD, new_password: NEW });
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("checks the new password's rules in the browser before sending", async () => {
    const { fetcher, calls } = api(VERIFIED);
    view(fetcher);
    await enterCurrent();
    await enterNew("short", "shorter");
    expect(screen.getByText("Use at least 12 characters.")).toBeVisible();
    expect(screen.getByText("The two new passwords are not the same.")).toBeVisible();
    expect(calls.some((c) => c.path === "/api/auth/change-password")).toBe(false);
  });

  it("shows the server's policy answer on the new password", async () => {
    const msg = "The password cannot be your email address.";
    const { fetcher } = api({ ...VERIFIED, "POST /api/auth/change-password": () => json(422, { success: false, code: "PASSWORD_POLICY", msg }) });
    view(fetcher);
    await enterCurrent();
    await enterNew(NEW);
    expect(await screen.findByText(msg)).toBeVisible();
    expect(screen.getByLabelText("New password")).toHaveAttribute("aria-invalid", "true");
  });

  it("cancel goes back to the first step and forgets the current password", async () => {
    view(api(VERIFIED).fetcher);
    await enterCurrent();
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("shows the throttle's answer and goes back to the first step", async () => {
    const msg = "Too many attempts. Try again in 15 minutes.";
    const { fetcher } = api({ "POST /api/auth/verify-password": () => json(429, { success: false, code: "SIGNIN_THROTTLED", msg }) });
    view(fetcher);
    await enterCurrent();
    expect(await screen.findByRole("alert")).toHaveTextContent(msg);
    expect(screen.getByLabelText("Current password")).toBeInTheDocument();
  });

  it("points an account without a password to setting one", async () => {
    const { fetcher } = api({ "POST /api/auth/verify-password": () => json(409, { success: false, code: "NO_PASSWORD_SET", msg: "x" }) });
    view(fetcher);
    await enterCurrent("anything");
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByRole("link", { name: "Set a password" })).toHaveAttribute("href", "/forgot-password");
  });

  it("shows and hides what was typed with the eye button", async () => {
    view(api().fetcher);
    const box = await screen.findByLabelText("Current password");
    expect(box).toHaveAttribute("type", "password");
    const eye = screen.getByRole("button", { name: "Show password" });
    await userEvent.click(eye);
    expect(box).toHaveAttribute("type", "text");
    expect(eye).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(eye);
    expect(box).toHaveAttribute("type", "password");
  });

  it("sends a session that ended to sign-in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api({ "POST /api/auth/verify-password": () => json(401, { success: false, code: "UNAUTHORIZED" }) }).fetcher);
    await enterCurrent();
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Faccount%2Fsettings"));
  });
});

describe("AccountSettingsView: page", () => {
  it("sends a visitor whose session ended to sign-in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api({ "GET /api/auth/me": () => json(401, { success: false, code: "UNAUTHORIZED" }) }).fetcher);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Faccount%2Fsettings"));
  });

  it("marks Your account as the current page in the sidebar, for a customer too", async () => {
    view(api().fetcher, "customer");
    const side = await screen.findByRole("complementary", { name: "Menu" });
    expect(within(side).getByRole("link", { name: "Your account" })).toHaveAttribute("aria-current", "page");
    expect(within(side).getByRole("link", { name: "Your orders" })).toHaveAttribute("href", "/account/orders");
  });
});

describe("passwordErrors", () => {
  it("allows a good change and refuses the same password, a long one and a mismatch", () => {
    expect(passwordErrors(OLD, NEW, NEW)).toEqual({});
    expect(passwordErrors(OLD, OLD, OLD).next).toMatch(/not used before/);
    expect(passwordErrors(OLD, "é".repeat(40), "é".repeat(40)).next).toMatch(/at most 72 bytes/);
    expect(passwordErrors("", NEW, "other-password-here")).toEqual({ current: "Enter your current password.", confirm: "The two new passwords are not the same." });
  });
});
