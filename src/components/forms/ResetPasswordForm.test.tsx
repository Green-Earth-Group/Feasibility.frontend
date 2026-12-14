import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResetPasswordPage } from "@/components/pages/ResetPasswordPage";
import { RESET_MESSAGES, ResetPasswordForm, readResetToken } from "./ResetPasswordForm";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const GOOD = "a-new-password-123";

function openAt(url: string) {
  window.history.replaceState(null, "", url);
}

afterEach(() => {
  vi.unstubAllGlobals();
  openAt("/");
});

describe("readResetToken", () => {
  it("prefers the fragment, then the query", () => {
    expect(readResetToken("#token=frag", "?token=query")).toBe("frag");
    expect(readResetToken("", "?token=query")).toBe("query");
    expect(readResetToken("#other=1", "")).toBe("");
  });
});

describe("ResetPasswordForm", () => {
  it("without a token says the link does not work, focused", async () => {
    openAt("/reset-password");
    render(<ResetPasswordForm />);
    const bad = await screen.findByRole("heading", { name: "This link does not work." });
    expect(bad).toBeVisible();
    expect(document.getElementById("badState")).toHaveFocus();
    expect(screen.getByRole("link", { name: "Ask for a new link" })).toHaveAttribute("href", "/forgot-password");
    expect(document.getElementById("resetForm")).not.toBeVisible();
  });

  it("with a token shows the form, focuses it and removes the token from the address", async () => {
    openAt("/reset-password#token=secret-token");
    render(<ResetPasswordForm />);
    await waitFor(() => expect(screen.getByLabelText("New password")).toHaveFocus());
    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/reset-password");
  });

  it("checks length, then that both match", async () => {
    openAt("/reset-password#token=t");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    await userEvent.type(screen.getByLabelText("New password"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(screen.getByText(RESET_MESSAGES.tooShort)).toBeVisible();
    expect(screen.getByLabelText("New password")).toHaveFocus();

    await userEvent.clear(screen.getByLabelText("New password"));
    await userEvent.type(screen.getByLabelText("New password"), GOOD);
    await userEvent.type(screen.getByLabelText("Repeat the new password"), `${GOOD}x`);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(screen.getByText(RESET_MESSAGES.notSame)).toBeVisible();
    expect(screen.getByLabelText("Repeat the new password")).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("changes the password with the token, clears the fields and says so", async () => {
    openAt("/reset-password#token=the-token");
    const fetch = vi.fn(async () => json(200, { success: true }));
    vi.stubGlobal("fetch", fetch);
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    await userEvent.type(screen.getByLabelText("New password"), GOOD);
    await userEvent.type(screen.getByLabelText("Repeat the new password"), GOOD);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("heading", { name: "Your password was changed." })).toBeVisible();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/auth/password-reset/confirm");
    expect(JSON.parse(String(init.body))).toEqual({ token: "the-token", new_password: GOOD });
    expect(screen.getByLabelText("New password", { selector: "input" })).toHaveValue("");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("shows the password policy's message on the field", async () => {
    openAt("/reset-password#token=t");
    vi.stubGlobal("fetch", vi.fn(async () => json(422, { success: false, code: "PASSWORD_POLICY", msg: "Not the one you have now." })));
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    await userEvent.type(screen.getByLabelText("New password"), GOOD);
    await userEvent.type(screen.getByLabelText("Repeat the new password"), GOOD);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("Not the one you have now.")).toHaveClass("fe-field-error");
  });

  it("turns a 400 into the bad-link state with the backend's words", async () => {
    openAt("/reset-password#token=t");
    vi.stubGlobal("fetch", vi.fn(async () => json(400, { success: false, code: "TOKEN_INVALID", msg: "This link was used already." })));
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    await userEvent.type(screen.getByLabelText("New password"), GOOD);
    await userEvent.type(screen.getByLabelText("Repeat the new password"), GOOD);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("This link was used already.")).toBeVisible();
  });

  it("falls back to its own words and to the unreachable message", async () => {
    openAt("/reset-password#token=t");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const { unmount } = render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    await userEvent.type(screen.getByLabelText("New password"), GOOD);
    await userEvent.type(screen.getByLabelText("Repeat the new password"), GOOD);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText(RESET_MESSAGES.failed)).toBeInTheDocument();
    unmount();

    openAt("/reset-password#token=t");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    await userEvent.type(screen.getByLabelText("New password"), GOOD);
    await userEvent.type(screen.getByLabelText("Repeat the new password"), GOOD);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText(RESET_MESSAGES.unreachable)).toBeInTheDocument();
  });
});

describe("ResetPasswordPage", () => {
  it("has the focusable title, lede, no header button and the footnote", () => {
    openAt("/reset-password");
    render(<ResetPasswordPage support="info@feasibility.earth" />);
    expect(screen.getByRole("heading", { level: 1, name: "Choose a new password." })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByText(/At least 12 characters/)).toHaveClass("fe-lede");
    expect(document.querySelector(".fe-header-cta")).toBeNull();
    expect(document.querySelector(".fe-card.auth-card")).toHaveAttribute("aria-live", "polite");
  });
});
