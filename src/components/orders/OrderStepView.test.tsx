/**
 * Step 2 of an order (ISO/IEC 27001:2022 A.8.28 secure coding, A.8.12 data leakage prevention; GDPR Art. 25): the
 * study stays locked until a method is confirmed; nothing goes to checkout until the study and both confirmations
 * are given; the browser goes on only to Stripe's checkout; the server's notices and errors are shown as text.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TEXT, method, stepBody } from "@/lib/orderStep.fixture";
import { OrderStepView } from "./OrderStepView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (init?: RequestInit) => Response;

function api(routes: Record<string, Handler | Handler[]>) {
  const queues: Record<string, Handler[]> = Object.fromEntries(Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]));
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).split("?")[0];
    const key = `${init?.method ?? "GET"} ${path}`;
    const queue = queues[key];
    if (!queue) throw new Error(`unexpected ${key}`);
    const handler = queue.length > 1 ? queue.shift()! : queue[0];
    return handler(init);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const PAGE = "GET /api/order/ord1/page";

function view(fetcher: typeof fetch, navigate = vi.fn()) {
  render(<OrderStepView publicId="ord1" search="" signedIn={false} support="info@example.org" privacyUrl="https://example.org/privacy" fetcher={fetcher} navigate={navigate} />);
  return navigate;
}

const sentBody = (fetcher: ReturnType<typeof api>, key: string) => {
  const call = fetcher.mock.calls.find(([p, i]) => `${(i as RequestInit | undefined)?.method ?? "GET"} ${String(p)}` === key);
  return call ? JSON.parse(String((call[1] as RequestInit).body)) : null;
};

describe("OrderStepView", () => {
  it("locks the study until the method is confirmed, then opens it", async () => {
    const confirmed = stepBody({ method: method({ phase: "confirmed", unlocked: true, lock: "", confirmed_label: "Test ARR" }) });
    const fetcher = api({
      [PAGE]: [() => json(200, stepBody()), () => json(200, confirmed)],
      "POST /api/order/ord1/method": () => json(200, { state: "done", required: true }),
    });
    view(fetcher);
    expect(await screen.findByRole("heading", { name: "Suggested method: Test ARR" })).toBeInTheDocument();
    expect(screen.getByText("Order FE-TEST")).toBeInTheDocument();
    expect(screen.getByLabelText("Eligibility Check", { exact: false })).toBeDisabled();
    expect(screen.getByRole("button", { name: TEXT.lock_confirm })).toBeDisabled();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: TEXT.confirm }));
    expect(sentBody(fetcher, "POST /api/order/ord1/method")).toEqual({ check_id: "chk1", method_key: "arr_reforestation", acknowledged: [] });
    await waitFor(() => expect(screen.getByLabelText("Eligibility Check", { exact: false })).toBeEnabled());
    expect(screen.getByText("Test ARR", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your study" })).toHaveFocus();
  });

  it("asks for every warning of another method to be ticked before confirming it", async () => {
    const fetcher = api({ [PAGE]: () => json(200, stepBody()) });
    view(fetcher);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Suggested method: Test ARR" });
    await user.click(screen.getByText(TEXT.different));
    await user.click(screen.getByLabelText("Test agroforestry"));
    await user.click(screen.getByRole("button", { name: "Continue with Test agroforestry" }));
    expect(screen.getByText(TEXT.ack_error)).toBeVisible();
    expect(screen.getByLabelText("Trees must stay.")).toHaveFocus();
    expect(fetcher.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === "POST")).toBe(false);
  });

  it("follows a running check, then shows its result", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const running = stepBody({ method: method({ phase: "checking", lock: TEXT.lock_waiting, rows: [{ key: "answers", label: "Your answers", detail: "", state: "running", status: "in progress" }] }) });
      const fetcher = api({ [PAGE]: [() => json(200, running), () => json(200, stepBody())] });
      view(fetcher);
      expect(await screen.findByText(TEXT.wait)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: TEXT.lock_waiting })).toBeDisabled();
      await vi.advanceTimersByTimeAsync(2100);
      expect(await screen.findByRole("heading", { name: "Suggested method: Test ARR" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends the study and both confirmations, then goes on to Stripe only", async () => {
    const open = stepBody({ method: method({ phase: "confirmed", unlocked: true, lock: "", confirmed_label: "Test ARR" }) });
    const fetcher = api({
      [PAGE]: () => json(200, open),
      "POST /api/order/ord1/checkout": [() => json(200, { checkout_url: "https://evil.example/pay" }), () => json(200, { checkout_url: "https://checkout.stripe.com/c/pay/cs_test_1" })],
    });
    const navigate = view(fetcher);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Continue to secure payment" }));
    expect(screen.getByText("Choose a study to continue.")).toBeVisible();
    await user.click(screen.getByLabelText("Full Feasibility Study", { exact: false }));
    expect(screen.getByRole("button", { name: "Continue to secure payment: $7,500" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Continue to secure payment: $7,500" }));
    expect(screen.getByText("Tick this box to order. Studies are sold to businesses and organisations only.")).toBeVisible();
    expect(fetcher.mock.calls.some(([p]) => String(p).endsWith("/checkout"))).toBe(false);

    await user.click(screen.getByLabelText(/I am ordering on behalf of Test Org/));
    await user.click(screen.getByLabelText(/I accept the/));
    await user.click(screen.getByRole("button", { name: "Continue to secure payment: $7,500" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side");
    expect(navigate).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Continue to secure payment: $7,500" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_test_1"));
    expect(sentBody(fetcher, "POST /api/order/ord1/checkout")).toEqual({ tier: "full_study", code: null, business_confirmation: true, terms_accepted: true });
  });

  it("applies a code and offers the study it is for", async () => {
    const open = stepBody({ method: method({ phase: "confirmed", unlocked: true, lock: "", confirmed_label: "Test ARR" }) });
    const fetcher = api({
      [PAGE]: () => json(200, open),
      "POST /api/order/ord1/quote": [() => json(200, { code_status: "wrong_tier", code_tier: "eligibility" }), () => json(200, { code_status: "valid", code: "TEST0", tier: "eligibility", total: 0 })],
    });
    view(fetcher);
    const user = userEvent.setup();
    await user.click(await screen.findByLabelText("Full Feasibility Study", { exact: false }));
    await user.type(screen.getByLabelText(/Have a code/), "test0");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("This code is for the Eligibility Check.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Switch to Eligibility Check" }));
    expect(await screen.findByText("Code TEST0 applied: Eligibility Check $0.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue to Stripe: $0" })).toBeInTheDocument();
  });

  it("shows the server's notice for an order this browser may not see", async () => {
    view(api({ [PAGE]: () => json(404, { ok: false, state: "missing", kind: "missing", heading: "We could not open this order here.", text: "Check the link.", support: "info@example.org" }) }));
    expect(await screen.findByRole("heading", { name: "We could not open this order here." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start again" })).toHaveAttribute("href", "/?study=");
  });

  it("sends the owner of a paid order to the order in the account", async () => {
    const navigate = view(api({ [PAGE]: () => json(200, { ok: false, state: "owner", to: "/account/orders/ord1" }) }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/account/orders/ord1"));
  });

  it("says when the order does not load", async () => {
    view(api({ [PAGE]: () => json(500, {}) }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This order did not load");
  });
});
