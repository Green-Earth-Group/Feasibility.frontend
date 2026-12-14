import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { parse } from "node-html-parser";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CustomerOrderPage } from "@/components/pages/CustomerOrderPage";
import { OrderChoosePage } from "@/components/pages/OrderChoosePage";
import { OrderNoticePage } from "@/components/pages/OrderNoticePage";
import { StripeStubPage } from "@/components/pages/StripeStubPage";
import { CHOOSE_TEXT } from "./chooseForm";
import { METHOD_TEXT, type MethodCheckOptions, type MethodView } from "./methodCheck";
import { cleanHtml, readChoose, readCustomerOrder, readNotice, readStub, type ChooseView } from "./orderPages";

/* Fixtures: the backend's own pages, rendered over its in-memory test harness with fake orders (example.org). */
const root = (name: string) => parse(readFileSync(join(__dirname, "__fixtures__", name), "utf8"));
const plain = readChoose(root("order-choose-plain.html"))!;
const result = readChoose(root("order-choose-method-result.html"))!;
const checking = readChoose(root("order-choose-method-checking.html"))!;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** fetch answered per "METHOD path" (the first matching prefix); records every call. */
function backend(routes: Record<string, () => Response | Promise<Response>>) {
  const calls: { key: string; body: unknown }[] = [];
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const key = `${init?.method ?? "GET"} ${String(input)}`;
    calls.push({ key, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const hit = Object.keys(routes).find((k) => key.startsWith(k));
    if (!hit) throw new Error(`unexpected ${key}`);
    return routes[hit]();
  });
  return { calls, spy };
}

const noSocket = { subscribe: () => () => {}, navigate: vi.fn(), reload: vi.fn() };

afterEach(() => {
  vi.restoreAllMocks();
  document.title = "";
});

describe("reading the order pages", () => {
  it("reads step 2 without the method check", () => {
    expect(plain).toMatchObject({
      documentTitle: "Choose your study · Feasibility.Earth",
      skip: "Skip to the study choice",
      eyebrow: "Step 2 of 4",
      title: "Choose your study.",
      steps: ["Your project", "Your study", "Payment (Stripe)", "Confirm your email"],
      current: 2,
      cancelled: "Payment not completed. You have not been charged.",
      methodHtml: "",
      support: "info@feasibility.earth",
    });
    expect(plain.cta).toEqual({ href: "/login", text: "Already have an account?", label: "Sign in", primary: false });
    expect(plain.ref).toMatch(/^FE-/);
    expect(plain.form).toMatchObject({ method: false, lock: "", hidden: false, studyLock: null, termsUrl: expect.stringContaining("terms") });
    expect(plain.form!.tiers.map((t) => [t.key, t.price, t.recommended])).toEqual([
      ["eligibility", "$500", false],
      ["full_study", "$7,500", true],
    ]);
    expect(plain.form!.business).toBe("I am ordering on behalf of Test Org, a business or organisation, not as a private consumer.");
  });

  it("reads step 2 with the method check: the section, the locked study", () => {
    expect(result.title).toBe("Which method fits your project?");
    expect(result.methodHtml).toMatch(/^<section class="fe-card order-method" id="methodCheck"/);
    expect(result.form).toMatchObject({ method: true, lock: "Confirm the method first", studyDisabled: true, studyLock: { text: "Confirm the method above to choose your study.", hidden: false } });
    expect(checking.form!.lock).toBe("Waiting for the check…");
    expect(result.recapHtml).toContain("You chose: <strong>Reforestation</strong>");
  });

  it("reads one order of the account", () => {
    const v = readCustomerOrder(root("order-customer-order.html"))!;
    expect(v).toMatchObject({ projectName: "Test Estuary Mangroves", lede: "Eligibility Check · ordered 12 October 2026", stage: "order_received", stageTone: "green", stageLabel: "Order received", support: "info@feasibility.earth" });
    expect(v.rail.map((s) => s.state)).toEqual(["current", "upcoming", "upcoming", "upcoming"]);
    expect(v.side.map((c) => c.title)).toEqual(["Order", "Project", "Need help?"]);
    expect(v.side[0].facts.find((f) => f.term === "Ordered by")?.html).toBe("dee.customer@example.org");
    expect(v.refreshUrl).toMatch(/^\/account\/orders\//);
  });

  it("reads the notices and the stub", () => {
    expect(readNotice(root("order-notice-missing.html"))).toMatchObject({ kind: "missing", heading: "We could not open this order here.", resendId: "" });
    expect(readNotice(root("order-notice-account-missing.html"))!.actions).toEqual([{ href: "/account", className: "fe-btn fe-btn-primary", text: "Your orders" }]);
    expect(readStub(root("order-stub-open.html"))).toMatchObject({ status: "open", amount: "$500.00", sessionId: expect.stringMatching(/^cs_test_stub/) });
    expect(readChoose(root("order-notice-missing.html"))).toBeNull();
    expect(readCustomerOrder(root("order-notice-missing.html"))).toBeNull();
  });

  it("keeps no script, style or event attribute of a fragment", () => {
    const html = cleanHtml(parse('<div><p style="color:red" onclick="x()">a</p><script>x()</script><style>p{}</style></div>').querySelector("div"));
    expect(html).toBe("<p>a</p>");
  });
});

describe("CustomerOrderPage, StripeStubPage, OrderNoticePage", () => {
  it("renders the order with its rail and facts", () => {
    render(<CustomerOrderPage view={readCustomerOrder(root("order-customer-order.html"))!} />);
    expect(screen.getByRole("heading", { level: 1, name: "Test Estuary Mangroves" })).toBeInTheDocument();
    expect(document.querySelector(".order-back")).toHaveAttribute("href", "/account");
    expect(screen.getByRole("list", { name: "Progress of your order" }).children).toHaveLength(4);
    expect(screen.getByText("We are setting up your analysis.", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("About 1,234 ha, measured from your boundary")).toBeInTheDocument();
    expect(document.title).toMatch(/^Order FE-/);
  });

  it("renders the stub's three forms to the backend's stub", () => {
    const v = readStub(root("order-stub-open.html"))!;
    const { container } = render(<StripeStubPage view={v} />);
    expect(Array.from(container.querySelectorAll("form")).map((f) => f.getAttribute("action"))).toEqual([
      `/_stub/checkout/${v.sessionId}/complete`,
      `/_stub/checkout/${v.sessionId}/complete`,
      `/_stub/checkout/${v.sessionId}/expire`,
    ]);
    expect(screen.getByRole("button", { name: "Pay $500.00" })).toBeInTheDocument();
    expect(container.querySelector(".fe-header-cta")).toBeNull();
  });

  it("renders a closed stub session without its buttons", () => {
    render(<StripeStubPage view={{ ...readStub(root("order-stub-open.html"))!, status: "complete", closedText: "This session is complete." }} />);
    expect(screen.getByText("This session is complete.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("renders a notice, and asks for the link again on an already paid one", async () => {
    const { calls } = backend({ "POST /api/order/abc/resend": () => json(202, { msg: "If this order still needs it, a new link is on its way." }) });
    const v = { ...readNotice(root("order-notice-missing.html"))!, kind: "paid", resendId: "abc" };
    render(<OrderNoticePage view={v} />);
    expect(screen.getByRole("link", { name: "Start again" })).toHaveAttribute("href", "/");
    fireEvent.click(screen.getByRole("button", { name: "Send the link again" }));
    await waitFor(() => expect(document.getElementById("resendStatus")).toHaveTextContent("a new link is on its way."));
    expect(calls[0].key).toBe("POST /api/order/abc/resend");
  });
});

describe("OrderChoosePage: the study", () => {
  const show = (v: ChooseView = plain) => render(<OrderChoosePage view={v} deps={noSocket} />);

  it("renders the page and sets the button from the study chosen", () => {
    show();
    expect(screen.getByRole("alert", { hidden: true, name: "" })).toBeTruthy();
    expect(screen.getByText("Payment not completed. You have not been charged.")).toBeInTheDocument();
    expect(document.getElementById("payLabel")).toHaveTextContent("Continue to secure payment");
    fireEvent.click(screen.getByLabelText(/Full Feasibility Study/));
    expect(document.getElementById("payLabel")).toHaveTextContent("Continue to secure payment: $7,500");
    expect(screen.getByLabelText(/Full Feasibility Study/).closest("label")).toHaveClass("is-selected");
  });

  it("applies a code: POST quote, then the server's words", async () => {
    const { calls } = backend({ "POST /api/order/": () => json(200, { code_status: "valid", code: "TEST100", tier: "eligibility", total: 0 }) });
    show();
    fireEvent.click(screen.getByLabelText(/Eligibility Check/));
    fireEvent.change(screen.getByLabelText(/Have a code/), { target: { value: "test100" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(document.getElementById("codeStatus")).toHaveTextContent("Code TEST100 applied: Eligibility Check $0."));
    expect(calls[0].key).toBe(`POST /api/order/${plain.form!.order}/quote`);
    expect(calls[0].body).toEqual({ tier: "eligibility", code: "test100" });
    expect(document.getElementById("payLabel")).toHaveTextContent("Continue to Stripe: $0");
  });

  it("says a refused code, too many attempts and a network failure", async () => {
    const answers = [
      () => json(200, { code_status: "invalid", message: "This code has expired." }),
      () => json(429, {}),
      () => Promise.reject(new TypeError("offline")),
    ];
    let i = 0;
    backend({ "POST /api/order/": () => answers[i++]() });
    show();
    fireEvent.click(screen.getByLabelText(/Eligibility Check/));
    fireEvent.change(screen.getByLabelText(/Have a code/), { target: { value: "OLD" } });
    const status = document.getElementById("codeStatus")!;
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(status).toHaveTextContent("This code has expired."));
    expect(screen.getByLabelText(/Have a code/)).toHaveAttribute("aria-invalid", "true");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(status).toHaveTextContent(CHOOSE_TEXT.tooMany));
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(status).toHaveTextContent(CHOOSE_TEXT.network));
  });

  it("asks for the study and both boxes before the checkout", () => {
    const { spy } = backend({});
    show();
    fireEvent.submit(document.getElementById("chooseForm")!);
    expect(screen.getByText(CHOOSE_TEXT.chooseTier)).toBeVisible();
    fireEvent.click(screen.getByLabelText(/Eligibility Check/));
    fireEvent.submit(document.getElementById("chooseForm")!);
    expect(screen.getByText(CHOOSE_TEXT.business)).toBeVisible();
    expect(screen.getByText(CHOOSE_TEXT.terms)).toBeVisible();
    expect(spy).not.toHaveBeenCalled();
  });

  async function checkout(answer: () => Response | Promise<Response>) {
    const { calls } = backend({ "POST /api/order/": answer });
    show();
    fireEvent.click(screen.getByLabelText(/Eligibility Check/));
    fireEvent.click(screen.getByLabelText(/I am ordering on behalf/));
    fireEvent.click(screen.getByLabelText(/I accept the/));
    fireEvent.submit(document.getElementById("chooseForm")!);
    return calls;
  }

  it("goes on to Stripe with the server's checkout URL", async () => {
    const calls = await checkout(() => json(200, { checkout_url: "https://checkout.stripe.com/c/pay/cs_test_fake" }));
    await waitFor(() => expect(noSocket.navigate).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_test_fake"));
    expect(calls[0]).toEqual({ key: `POST /api/order/${plain.form!.order}/checkout`, body: { tier: "eligibility", code: null, business_confirmation: true, terms_accepted: true } });
  });

  it.each([
    ["an address that is not Stripe's", () => json(200, { checkout_url: "https://evil.example/pay" }), CHOOSE_TEXT.server],
    ["already paid", () => json(409, { code: "ORDER_COMPLETED", msg: "This order is already paid." }), "This order is already paid."],
    ["payments down", () => json(503, {}), CHOOSE_TEXT.unavailable],
    ["too many", () => json(429, {}), CHOOSE_TEXT.tooMany],
    ["the network", () => Promise.reject(new TypeError("offline")), CHOOSE_TEXT.network],
  ])("says a refused checkout (%s) above the button", async (_name, answer, words) => {
    noSocket.navigate.mockClear();
    await checkout(answer);
    await waitFor(() => expect(document.getElementById("chooseAlert")).toHaveTextContent(words));
    expect(document.getElementById("chooseAlert")).toBeVisible();
    expect(noSocket.navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Continue to secure payment/ })).not.toBeDisabled();
  });
});

describe("OrderChoosePage: the method check", () => {
  const checkId = /data-key="result\|(\w+)\|/.exec(result.methodHtml)![1];
  const view = (over: Partial<MethodView> = {}): MethodView => ({
    state: "done",
    required: true,
    check_id: checkId,
    current: true,
    verdict: "supported",
    steps: { answers: "done", site: "done", match: "done" },
    card: { verdict: "supported", headline: "Suggested method: ARR - Reforestation", chips: ["10% forest in 2000"] },
    options: [
      { key: "arr_reforestation", label: "ARR - Reforestation", suggested: true, covers: [], not_covered: [] },
      { key: "arr_agroforestry", label: "ARR - Agroforestry", warnings: [{ code: "CARBON_UPPER_BOUND", text: "Read the carbon figure as an upper bound." }] },
    ],
    confirmed: null,
    ...over,
  });

  it("reads the check on load, and confirms the method: the study opens", async () => {
    const { calls } = backend({
      "GET /api/order/": () => json(200, view()),
      "POST /api/order/": () => json(200, view({ confirmed: { key: "arr_reforestation", label: "ARR - Reforestation", acknowledged: [] } })),
    });
    render(<OrderChoosePage view={result} deps={noSocket} />);
    await waitFor(() => expect(calls[0]?.key).toMatch(/^GET \/api\/order\/\w+\/method-check$/));
    expect(document.getElementById("studyFieldset")).toBeDisabled();
    expect(document.getElementById("payLabel")).toHaveTextContent(METHOD_TEXT.lock_confirm);
    fireEvent.click(screen.getByRole("button", { name: METHOD_TEXT.confirm }));
    await waitFor(() => expect(document.getElementById("studyFieldset")).not.toBeDisabled());
    expect(calls.find((c) => c.key.endsWith("/method"))!.body).toEqual({ check_id: checkId, method_key: "arr_reforestation", acknowledged: [] });
    expect(document.getElementById("methodDone")).toBeVisible();
    expect(document.getElementById("payLabel")).toHaveTextContent("Continue to secure payment");
    expect(document.activeElement).toBe(document.getElementById("studyTitle"));
  });

  it("asks for every warning of the method chosen before it confirms", async () => {
    const { calls } = backend({ "GET /api/order/": () => json(200, view()) });
    render(<OrderChoosePage view={result} deps={noSocket} />);
    await waitFor(() => expect(calls).toHaveLength(1));
    fireEvent.click(screen.getByLabelText(/ARR - Agroforestry/));
    const confirm = screen.getByRole("button", { name: "Continue with ARR - Agroforestry" });
    fireEvent.click(confirm);
    expect(document.getElementById("methodAckError")).toHaveTextContent(METHOD_TEXT.ack_error);
    expect(calls).toHaveLength(1);
  });

  it.each([
    ["already paid", () => json(409, { code: "ORDER_COMPLETED" }), METHOD_TEXT.paid],
    ["too many", () => json(429, {}), METHOD_TEXT.too_many],
    ["gone", () => json(404, {}), METHOD_TEXT.closed],
    ["the network", () => Promise.reject(new TypeError("offline")), METHOD_TEXT.network],
  ])("says a refused confirmation (%s)", async (_name, answer, words) => {
    backend({ "GET /api/order/": () => json(200, view()), "POST /api/order/": answer });
    render(<OrderChoosePage view={result} deps={noSocket} />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: METHOD_TEXT.confirm }));
    await waitFor(() => expect(document.getElementById("methodAlert")).toHaveTextContent(words));
    expect(document.getElementById("studyFieldset")).toBeDisabled();
  });

  it("follows a running check on the order's topic, then builds the card it finishes with", async () => {
    let signal: ((why: "changed") => void) | null = null;
    const unsubscribe = vi.fn<() => void>();
    const subscribe: NonNullable<MethodCheckOptions["subscribe"]> = vi.fn((_topic, handler) => {
      signal = handler;
      return unsubscribe;
    });
    const answers = [view({ state: "running", current: true, verdict: undefined, steps: { answers: "done", site: "running" } }), view()];
    let i = 0;
    backend({ "GET /api/order/": () => json(200, answers[Math.min(i++, 1)]) });
    render(<OrderChoosePage view={checking} deps={{ ...noSocket, subscribe }} />);
    await waitFor(() => expect(subscribe).toHaveBeenCalledWith(expect.stringMatching(/^order:\w+$/), expect.any(Function), expect.any(Object)));
    expect(document.querySelector('[data-step="site"]')).toHaveClass("is-running");
    await act(async () => signal!("changed"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 3, name: "Suggested method: ARR - Reforestation" })).toBeInTheDocument());
    expect(unsubscribe).toHaveBeenCalled();
    expect(document.getElementById("methodSummary")).toHaveTextContent(METHOD_TEXT.checked);
    expect(document.getElementById("payLabel")).toHaveTextContent(METHOD_TEXT.lock_confirm);
  });

  it("says when the order can no longer be continued", async () => {
    backend({ "GET /api/order/": () => json(404, {}) });
    render(<OrderChoosePage view={checking} deps={noSocket} />);
    await waitFor(() => expect(document.getElementById("methodAlert")).toHaveTextContent(METHOD_TEXT.closed));
  });
});
