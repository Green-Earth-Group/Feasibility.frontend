/**
 * Back from Stripe (ISO/IEC 27001:2022 A.8.28 secure coding; GDPR Art. 5(1)(f), Art. 25): the page shows what the
 * server allows, promises an email only when one can go out, asks again on its own while the payment is being
 * confirmed, and writes the server's words as text.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrderCompleteView } from "./OrderCompleteView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const STEPS = ["Your project", "Your study", "Payment (Stripe)", "Confirm your email"];
const completed = (extra: Record<string, unknown> = {}) => ({
  state: "completed",
  public_id: "ord1",
  ref: "FE-TEST",
  email: "jane@example.org",
  signed_in_owner: false,
  study: "Eligibility Check",
  days: 3,
  support: "info@example.org",
  steps: STEPS,
  step_current: 4,
  method_line: null,
  confirmation_mail: true,
  release_mail: true,
  free: false,
  ...extra,
});

function fetcherOf(answers: Array<() => Response>, resend?: () => Response) {
  const queue = [...answers];
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if ((init?.method ?? "GET") === "POST" && path === "/api/order/ord1/resend" && resend) return resend();
    if ((init?.method ?? "GET") === "GET" && path.startsWith("/api/order/ord1/complete")) return (queue.length > 1 ? queue.shift()! : queue[0])();
    throw new Error(`unexpected ${init?.method ?? "GET"} ${path}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const view = (fetcher: typeof fetch, sessionId = "cs_test_abc") =>
  render(<OrderCompleteView publicId="ord1" sessionId={sessionId} signedIn={false} support="info@example.org" privacyUrl="https://example.org/privacy" fetcher={fetcher} />);

describe("OrderCompleteView", () => {
  afterEach(() => vi.useRealTimers());

  it("asks the server with the session id, and shows a received order with its steps and next steps", async () => {
    const fetcher = fetcherOf([() => json(200, completed())]);
    view(fetcher);
    expect(await screen.findByRole("heading", { level: 1, name: "Order FE-TEST received." })).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith("/api/order/ord1/complete?session_id=cs_test_abc", expect.objectContaining({ credentials: "same-origin", cache: "no-store" }));
    expect(screen.getByText("Step 4 of 4")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Steps" })).toHaveTextContent("Confirm your email");
    expect(screen.getByText(/We sent a confirmation link to/)).toHaveTextContent("jane@example.org");
    expect(screen.getByText("We email you when your report is released: we aim to release your Eligibility Check within 3 business days.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send the link again" })).toBeEnabled();
    expect(screen.getByText(/Wrong address\? Write to/)).toHaveTextContent("FE-TEST");
  });

  it("promises no email while none can go out, and offers no resend", async () => {
    view(fetcherOf([() => json(200, completed({ confirmation_mail: false, release_mail: false }))]));
    expect(await screen.findByText(/We have not emailed you about it yet/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send the link again" })).toBeNull();
    expect(screen.queryByText(/We email you when/)).toBeNull();
    expect(screen.getByText("We aim to release your Eligibility Check within 3 business days.")).toBeInTheDocument();
  });

  it("sends the signed-in owner to follow the order, without the steps", async () => {
    view(fetcherOf([() => json(200, completed({ signed_in_owner: true, method_line: { label: "Test ARR", when: "confirmed today" } }))]));
    expect(await screen.findByRole("link", { name: "Follow your order" })).toHaveAttribute("href", "/account/orders/ord1");
    expect(screen.getByText(/Your order is linked to your account/)).toBeInTheDocument();
    expect(screen.getByText("Test ARR", { selector: "strong" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Steps" })).toBeNull();
  });

  it("shows nothing about any order for a session the server cannot vouch for", async () => {
    view(fetcherOf([() => json(200, { state: "generic", support: "info@example.org", confirmation_mail: true, steps: [] })]));
    expect(await screen.findByRole("heading", { level: 1, name: "Thank you." })).toBeInTheDocument();
    expect(screen.getByText("Thank you. If your payment went through, we will email you about your order.")).toBeInTheDocument();
    expect(screen.queryByText(/FE-/)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("asks again on its own while Stripe has not confirmed the payment, then shows the order", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetcher = fetcherOf([() => json(200, { state: "open", ref: "FE-TEST", support: "info@example.org", steps: STEPS }), () => json(200, completed())]);
    view(fetcher);
    expect(await screen.findByRole("heading", { level: 1, name: "We are confirming your payment." })).toBeInTheDocument();
    expect(screen.getByText(/You do not need to pay again/)).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(await screen.findByRole("heading", { level: 1, name: "Order FE-TEST received." })).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("stops asking on its own after a few tries, and checks again when asked", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetcher = fetcherOf([() => json(200, { state: "open", ref: "FE-TEST", support: "info@example.org" })]);
    view(fetcher);
    await screen.findByRole("heading", { name: "We are confirming your payment." });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60_000);
    });
    const calls = fetcher.mock.calls.length;
    expect(calls).toBe(13); // the first load and 12 more
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60_000);
    });
    expect(fetcher.mock.calls.length).toBe(calls);
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: "Refresh status" }));
    await waitFor(() => expect(fetcher.mock.calls.length).toBe(calls + 1));
  });

  it("sends the link again and shows the server's words as text, then waits before allowing another", async () => {
    const fetcher = fetcherOf([() => json(200, completed())], () => json(202, { ok: true, msg: "<b>Sent</b> if it applies." }));
    view(fetcher);
    const button = await screen.findByRole("button", { name: "Send the link again" });
    await userEvent.click(button);
    expect(await screen.findByText("<b>Sent</b> if it applies.")).toBeInTheDocument();
    expect(button).toBeDisabled();
  });

  it("says when the status did not load, without inventing one", async () => {
    view(fetcherOf([() => new Response("<html>", { status: 502 })]));
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load your order's status.");
  });

  it("says when there were too many attempts", async () => {
    view(fetcherOf([() => json(429, { msg: "slow down" })]));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts from this network.");
  });
});
