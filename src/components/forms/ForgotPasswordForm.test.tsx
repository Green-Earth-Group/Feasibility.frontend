/**
 * The forgot-password form (ISO/IEC 27001:2022 A.8.5 secure authentication). The answer is the backend's own,
 * the same for every address, so the page reveals nothing about who has an account (GDPR Art. 5(1)(f)). The hidden
 * honeypot is sent as typed, empty for people.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HONEYPOT_FIELD } from "@/components/ui/Honeypot";
import { ForgotPasswordForm, FORGOT_MESSAGES } from "./ForgotPasswordForm";
import { MESSAGES } from "./LoginForm";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function mockFetch(response: () => Response) {
  const fn = vi.fn(async (...args: Parameters<typeof fetch>) => (void args, response()));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("ForgotPasswordForm", () => {
  it("asks for a valid address before sending anything", async () => {
    const fetch = mockFetch(() => json(202, { success: true, msg: "x" }));
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText("Email address"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Email me a reset link" }));
    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(MESSAGES.emailInvalid);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the address with the empty honeypot and shows the backend's answer", async () => {
    const fetch = mockFetch(() => json(202, { success: true, msg: "If an account uses that address, we sent a link." }));
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText("Email address"), "someone@example.org");
    await user.click(screen.getByRole("button", { name: "Email me a reset link" }));
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe("/api/auth/password-reset/request");
    expect(JSON.parse(String(init?.body))).toEqual({ email: "someone@example.org", turnstile: "", [HONEYPOT_FIELD]: "" });
    expect(await screen.findByText("If an account uses that address, we sent a link.")).toBeVisible();
    expect(document.getElementById("forgotForm")).not.toBeVisible();
  });

  it("hides the honeypot from people and from the keyboard", () => {
    render(<ForgotPasswordForm />);
    const trap = document.getElementById(HONEYPOT_FIELD) as HTMLInputElement;
    expect(trap.tabIndex).toBe(-1);
    expect(trap.closest("[aria-hidden='true']")).not.toBeNull();
    expect(trap.autocomplete).toBe("off");
  });

  it("shows the backend's refusal, or its own words", async () => {
    mockFetch(() => json(429, { success: false, msg: "Too many requests. Try again later." }));
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText("Email address"), "someone@example.org");
    await user.click(screen.getByRole("button", { name: "Email me a reset link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests. Try again later.");

    mockFetch(() => json(500, {}));
    await user.click(screen.getByRole("button", { name: "Email me a reset link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(FORGOT_MESSAGES.failed);
  });
});
