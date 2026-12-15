import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ForgotPasswordPage } from "@/components/pages/ForgotPasswordPage";
import { FORGOT_MESSAGES, ForgotPasswordForm } from "./ForgotPasswordForm";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("ForgotPasswordForm", () => {
  it("asks for an address with an @ before calling the API", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email address"), "no-at-sign");
    await userEvent.click(screen.getByRole("button", { name: "Email me a reset link" }));
    expect(document.getElementById("emailError")).toHaveTextContent(FORGOT_MESSAGES.emailInvalid);
    expect(screen.getByLabelText("Email address")).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the request and shows the backend's answer", async () => {
    const fetch = vi.fn(async () => json(200, { success: true, msg: "If an account uses that address, we have emailed it a link." }));
    vi.stubGlobal("fetch", fetch);
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email address"), " tester@example.com ");
    await userEvent.click(screen.getByRole("button", { name: "Email me a reset link" }));
    const heading = await screen.findByRole("heading", { name: "Check your email." });
    expect(heading).toBeVisible();
    expect(screen.getByText(/we have emailed it a link/)).toBeVisible();
    expect(document.getElementById("forgotForm")).not.toBeVisible();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/auth/password-reset/request");
    expect(JSON.parse(String(init.body))).toEqual({ email: "tester@example.com", turnstile: "" });
    await waitFor(() => expect(document.getElementById("sentPanel")).toHaveFocus());
  });

  it("treats 422 as a bad address", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(422, { success: false, code: "VALIDATION_ERROR" })));
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email address"), "a@b");
    await userEvent.click(screen.getByRole("button", { name: "Email me a reset link" }));
    // The message shows under the field; like forgot_password.html, the input carries no aria-invalid/-describedby.
    await waitFor(() => expect(document.getElementById("emailError")).not.toHaveAttribute("hidden"));
    expect(document.getElementById("emailError")!.textContent).not.toBe("");
    expect(screen.getByLabelText("Email address")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Email address")).not.toHaveAttribute("aria-describedby");
  });

  it("shows the backend's message, or its own, in a focused banner", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(429, { success: false, code: "RATE_LIMITED", msg: "Too many requests." })));
    const { unmount } = render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email address"), "tester@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Email me a reset link" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveFocus());
    expect(screen.getByRole("alert")).toHaveTextContent("Too many requests.");
    unmount();

    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email address"), "tester@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Email me a reset link" }));
    expect(await screen.findByText(FORGOT_MESSAGES.failed)).toBeInTheDocument();
  });

  it("says the server cannot be reached on a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("Email address"), "tester@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Email me a reset link" }));
    expect(await screen.findByText(FORGOT_MESSAGES.unreachable)).toBeInTheDocument();
  });
});

describe("ForgotPasswordPage", () => {
  it("has the original heading, lede, Sign in header and footnote", () => {
    render(<ForgotPasswordPage support="info@feasibility.earth" />);
    expect(screen.getByRole("heading", { level: 1, name: "Forgot your password?" })).toBeInTheDocument();
    expect(screen.getByText(/We email a link to choose a new one/)).toHaveClass("fe-lede");
    const signIn = screen.getByRole("link", { name: "Sign in" });
    expect(signIn).toHaveClass("fe-btn-nav");
    expect(signIn).not.toHaveClass("is-primary");
    expect(screen.getByRole("link", { name: "Skip to the form" })).toBeInTheDocument();
    expect(screen.getByText(/Questions\? Write to/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "sign-in page" })).toHaveAttribute("href", "/login");
  });
});
