/**
 * Choosing a new password (ISO/IEC 27001:2022 A.8.5 secure authentication, A.5.17 authentication information).
 * The token is taken from the fragment and the address cleaned at once, so it does not stay in the history or
 * leave as a Referer (GDPR Art. 32). The password is sent only on submit and is never stored in the browser.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RESET_MESSAGES, ResetPasswordForm, readResetToken } from "./ResetPasswordForm";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function mockFetch(response: () => Response) {
  const fn = vi.fn(async (...args: Parameters<typeof fetch>) => (void args, response()));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const GOOD = "a-good-new-password";

beforeEach(() => window.history.replaceState(null, "", "/reset-password#token=tok-123"));
afterEach(() => vi.unstubAllGlobals());

async function fill(first: string, second = first) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("New password"), first);
  await user.type(screen.getByLabelText("Repeat the new password"), second);
  await user.click(screen.getByRole("button", { name: "Change password" }));
  return user;
}

describe("readResetToken", () => {
  it("reads the fragment first, then an old ?token= link", () => {
    expect(readResetToken({ hash: "#token=abc", search: "?token=old" })).toBe("abc");
    expect(readResetToken({ hash: "", search: "?token=old" })).toBe("old");
    expect(readResetToken({ hash: "", search: "" })).toBe("");
  });
});

describe("ResetPasswordForm", () => {
  it("removes the token from the address as soon as the page opens, and sends nothing", async () => {
    const fetch = mockFetch(() => json(200, { success: true }));
    render(<ResetPasswordForm />);
    expect(await screen.findByLabelText("New password")).toBeVisible();
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/reset-password");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("without a token shows that the link does not work", async () => {
    window.history.replaceState(null, "", "/reset-password");
    render(<ResetPasswordForm />);
    expect(await screen.findByText("This link does not work.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Ask for a new link" })).toHaveAttribute("href", "/forgot-password");
  });

  it("checks length and that both passwords are the same before sending", async () => {
    const fetch = mockFetch(() => json(200, { success: true }));
    render(<ResetPasswordForm />);
    await fill("short");
    expect(await screen.findByText(RESET_MESSAGES.tooShort)).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses two different passwords", async () => {
    const fetch = mockFetch(() => json(200, { success: true }));
    render(<ResetPasswordForm />);
    await fill(GOOD, `${GOOD}x`);
    expect(await screen.findByText(RESET_MESSAGES.notSame)).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the token and the new password once, then says it is done and stores nothing", async () => {
    const fetch = mockFetch(() => json(200, { success: true, msg: "ok" }));
    render(<ResetPasswordForm />);
    await fill(GOOD);
    expect(await screen.findByText("Your password was changed.")).toBeVisible();
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe("/api/auth/password-reset/confirm");
    expect(JSON.parse(String(init?.body))).toEqual({ token: "tok-123", new_password: GOOD });
    expect(JSON.stringify({ ...localStorage })).not.toContain(GOOD);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(GOOD);
  });

  it("shows the password rules the backend gives", async () => {
    mockFetch(() => json(422, { success: false, code: "PASSWORD_POLICY", msg: "Pick one you have not used before." }));
    render(<ResetPasswordForm />);
    await fill(GOOD);
    expect(await screen.findByText("Pick one you have not used before.")).toBeVisible();
  });

  it("an expired or used link sends the visitor to ask for a new one", async () => {
    mockFetch(() => json(400, { success: false, code: "BAD_LINK", msg: "This link has expired." }));
    render(<ResetPasswordForm />);
    await fill(GOOD);
    expect(await screen.findByText("This link has expired.")).toBeVisible();
    expect(document.getElementById("resetForm")).not.toBeVisible();
  });
});
