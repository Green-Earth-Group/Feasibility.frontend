/**
 * /account/orders/{id} (ISO/IEC 27001:2022 A.5.15, A.8.28; GDPR Art. 5(1)(c)): one order of the account from the API,
 * status only until release, the released copy as the one download, another account's order the same "can't find"
 * as none, a malformed id never sent to the API, and a session that ended sent to sign-in and back.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountOrderView } from "./AccountOrderView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ID = "AbCdEfGhIjKlMnOpQrStUv";

const ORDER = {
  ref: "FE-2026-0042",
  project_name: "Test Hills",
  country: "Kenya",
  project_type: "Reforestation",
  hectares: 1240.4,
  tier: "Eligibility Check",
  amount_label: "$500",
  organisation: "Acme Test Ltd",
  tax_registration: "NL 8123.45.678.B01",
  placed_at: "2026-10-12",
  stage: "analysing",
  expected_by: "2026-10-14",
  invoice_url: "https://invoice.stripe.com/i/acct_test/test_inv",
  released_at: null,
  stalled: false,
  upgrade: false,
};

function api(order: () => Response) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: { name: "Jay Client", initials: "JC", email: "jay@example.org", role: "Client" } });
    if (path === `/api/account/orders/${ID}`) return order();
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const view = (fetcher: typeof fetch, publicId = ID) =>
  render(<AccountOrderView publicId={publicId} role="customer" support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

afterEach(() => vi.unstubAllGlobals());

describe("AccountOrderView", () => {
  it("shows where the order stands, the steps, when the report is due, and the order's facts", async () => {
    view(api(() => json(200, ORDER)));
    expect(await screen.findByRole("heading", { level: 1, name: "Test Hills" })).toBeInTheDocument();
    expect(screen.getByText(/Eligibility Check · ordered 12 October 2026/)).toHaveTextContent("FE-2026-0042");
    const status = screen.getByRole("region", { name: "Status" });
    expect(within(status).getByText("Analysing your site", { selector: ".dash-chip" })).toBeInTheDocument();
    const rail = within(status).getByRole("list", { name: "Progress of your order" });
    expect(within(rail).getAllByRole("listitem").map((li) => li.className)).toEqual(["is-done", "is-current", "", ""]);
    expect(status).toHaveTextContent("Our automated analysis of about 1,240 ha in Kenya is running.");
    expect(status).toHaveTextContent("We aim to release your report by Wednesday 14 October.");
    expect(screen.queryByText(/taking longer than usual/)).toBeNull();
    expect(screen.queryByRole("link", { name: /Download report/ })).toBeNull();
    const facts = screen.getByRole("region", { name: "Order" });
    expect(facts).toHaveTextContent("Acme Test Ltd");
    expect(facts).toHaveTextContent("jay@example.org");
    expect(within(facts).getByRole("link", { name: /View invoice/ })).toHaveAttribute("href", ORDER.invoice_url);
    expect(within(facts).getByRole("link", { name: /View invoice/ })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("region", { name: "Project" })).toHaveTextContent("About 1,240 ha, measured from your boundary");
  });

  it("says when analysis runs late", async () => {
    view(api(() => json(200, { ...ORDER, stalled: true })));
    expect(await screen.findByText("This is taking longer than usual. Our team is on it.")).toBeInTheDocument();
  });

  it("offers the released copy as the one download, and the full study after an eligibility check", async () => {
    view(api(() => json(200, { ...ORDER, stage: "released", expected_by: null, released_at: "2026-10-15", upgrade: true })));
    expect(await screen.findByRole("link", { name: "Download report (PDF)" })).toHaveAttribute("href", `/api/account/orders/${ID}/pdf`);
    expect(screen.getByText("Released on 15 October 2026.")).toBeInTheDocument();
    expect(screen.getByText(/the Full Feasibility Study builds on this check/)).toBeInTheDocument();
    const rail = screen.getByRole("list", { name: "Progress of your order" });
    expect(within(rail).getAllByRole("listitem").every((li) => li.className === "is-done")).toBe(true);
    expect(screen.queryByText(/We aim to release/)).toBeNull();
  });

  it("opens the released results when the release kept them", async () => {
    view(api(() => json(200, { ...ORDER, stage: "released", expected_by: null, released_at: "2026-10-15", results: true })));
    expect(await screen.findByRole("link", { name: "View your results" })).toHaveAttribute("href", `/account/orders/${ID}/results`);
    expect(screen.getByRole("link", { name: "Download report (PDF)" })).toHaveAttribute("href", `/api/account/orders/${ID}/pdf`);
  });

  it("offers only the PDF for a release that kept no results", async () => {
    view(api(() => json(200, { ...ORDER, stage: "released", expected_by: null, released_at: "2026-10-15" })));
    expect(await screen.findByRole("link", { name: "Download report (PDF)" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View your results" })).toBeNull();
  });

  it("sends an unpaid order on to payment, without steps or an invoice line", async () => {
    view(api(() => json(200, { ...ORDER, stage: "awaiting_payment", invoice_url: null })));
    expect(await screen.findByRole("link", { name: "Continue to payment" })).toHaveAttribute("href", `/order/${ID}`);
    expect(screen.queryByRole("list", { name: "Progress of your order" })).toBeNull();
    expect(screen.queryByText("Invoice")).toBeNull();
  });

  it("asks to write in for an invoice Stripe has not given, and keeps only Stripe's invoice links", async () => {
    view(api(() => json(200, { ...ORDER, invoice_url: "https://evil.example.org/invoice" })));
    const facts = await screen.findByRole("region", { name: "Order" });
    expect(within(facts).queryByRole("link", { name: /View invoice/ })).toBeNull();
    expect(facts).toHaveTextContent("On request: write to info@feasibility.earth and quote FE-2026-0042.");
  });

  it("says the team will be in touch when action is needed", async () => {
    view(api(() => json(200, { ...ORDER, stage: "action_needed" })));
    expect(await screen.findByText(/We need to check something about your order/)).toBeInTheDocument();
  });

  it("answers another account's order as one that does not exist", async () => {
    view(api(() => json(404, { success: false, code: "ORDER_NOT_FOUND", msg: "Order not found." })));
    expect(await screen.findByRole("heading", { name: "We can't find this order" })).toBeInTheDocument();
    expect(screen.queryByText("Test Hills")).toBeNull();
  });

  it("never sends a malformed id to the API", async () => {
    const fetcher = api(() => json(200, ORDER));
    view(fetcher, "../../api/admin");
    expect(await screen.findByRole("heading", { name: "We can't find this order" })).toBeInTheDocument();
    expect(fetcher.mock.calls.map(([p]) => String(p))).toEqual(["/api/auth/me"]);
  });

  it("sends a session that ended to sign-in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api(() => json(401, { success: false, code: "UNAUTHORIZED" })));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(`/login?next=${encodeURIComponent(`/account/orders/${ID}`)}`));
  });

  it("offers to try again when the order did not load, and refreshes on request", async () => {
    let calls = 0;
    view(api(() => (++calls === 1 ? json(502, {}) : json(200, ORDER))));
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Test Hills" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Refresh status" }));
    await waitFor(() => expect(calls).toBe(3));
  });

  it("shows the order's history, newest first, with each step's time and nothing else", async () => {
    const timeline = [
      { label: "Payment received", at: "2026-10-12T09:15:00Z" },
      { label: "Analysis started", at: "2026-10-12T09:18:00Z" },
      { label: "Analysis finished: in expert review", at: "2026-10-13T12:00:00Z" },
      { label: "Report released", at: "2026-10-14T10:38:00Z", actor: "reviewer@example.org", note: "internal" },
    ];
    view(api(() => json(200, { ...ORDER, stage: "released", released_at: "2026-10-14", timeline })));
    const history = await screen.findByRole("region", { name: "History" });
    const steps = within(history).getAllByRole("listitem");
    expect(steps.map((li) => li.textContent)).toEqual([
      "Report released14 Oct 2026, 10:38 UTC",
      "Analysis finished: in expert review13 Oct 2026, 12:00 UTC",
      "Analysis started12 Oct 2026, 09:18 UTC",
      "Payment received12 Oct 2026, 09:15 UTC",
    ]);
    expect(within(steps[0]).getByText(/10:38 UTC/).closest("time")).toHaveAttribute("dateTime", "2026-10-14T10:38:00Z");
    expect(history).not.toHaveTextContent("reviewer@example.org");
    expect(history).not.toHaveTextContent("internal");
  });

  it("leaves the history out when there is none", async () => {
    view(api(() => json(200, ORDER)));
    expect(await screen.findByRole("heading", { level: 1, name: "Test Hills" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "History" })).toBeNull();
  });

  it("marks Your orders as the current page in the menu", async () => {
    view(api(() => json(200, ORDER)));
    const side = await screen.findByRole("complementary", { name: "Menu" });
    expect(within(side).getByRole("link", { name: "Your orders" })).toHaveAttribute("aria-current", "page");
  });
});
