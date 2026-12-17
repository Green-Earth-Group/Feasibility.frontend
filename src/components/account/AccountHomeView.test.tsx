/**
 * /account, the customer's overview (ISO/IEC 27001:2022 A.5.15, A.8.28; GDPR Art. 5(1)(c)): the account's own orders
 * from the API, grouped by what needs the customer, what is being analysed, what is in expert review and what is
 * ready; each order in progress with its steps, latest step and due date; the released copy as the one download; a
 * session that ended sent to sign-in and back.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountHomeView } from "./AccountHomeView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const UNPAID = "ZyXwVuTsRqPoNmLkJiHgFe";
const ANALYSING = "AbCdEfGhIjKlMnOpQrStUv";
const REVIEW = "ReViEwReViEwReViEw1234";
const READY = "ReAdYrEaDyReAdYrEaDy12";

const card = (extra: Record<string, unknown>) => ({
  ref: "FE-0000",
  tier: "Full Feasibility Study",
  amount_label: "$7,500.00",
  placed_at: "2026-12-10",
  expected_by: null,
  released_at: null,
  stalled: false,
  latest: null,
  ...extra,
});

const ORDERS = [
  card({ public_id: UNPAID, ref: "FE-0043", project_name: "River Plot", stage: "awaiting_payment" }),
  card({
    public_id: ANALYSING,
    ref: "FE-0042",
    project_name: "Test Hills",
    stage: "analysing",
    expected_by: "2026-12-24",
    latest: { label: "Analysis started", at: "2026-12-17T10:19:00Z" },
  }),
  card({
    public_id: REVIEW,
    ref: "FE-0041",
    project_name: "Valley Farm",
    stage: "in_review",
    stalled: true,
    latest: { label: "Analysis finished: in expert review", at: "2026-12-16T09:00:00Z" },
  }),
  card({ public_id: READY, ref: "FE-0040", project_name: "Old Field", tier: "Eligibility Check", stage: "released", released_at: "2026-12-01" }),
  card({ public_id: "ReFuNdReFuNdReFuNd1234", project_name: "Gone", stage: "refunded" }),
];

function api(orders: () => Response) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: { name: "Jay Tester", initials: "JT", email: "jay@example.org", role: "Customer" } });
    if (path === "/api/account/orders") return orders();
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch;
}

const view = (fetcher: typeof fetch) =>
  render(<AccountHomeView role="customer" support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

afterEach(() => vi.unstubAllGlobals());

describe("AccountHomeView", () => {
  it("greets the account and sums up where its studies stand", async () => {
    view(api(() => json(200, ORDERS)));
    expect(await screen.findByRole("heading", { level: 1, name: "Welcome back, Jay" })).toBeInTheDocument();
    const band = (await screen.findByText("Needs you", { selector: "dt" })).closest("dl")!;
    expect(band).toHaveTextContent("Needs you1");
    expect(band).toHaveTextContent("Analysing1");
    expect(band).toHaveTextContent("In expert review1");
    expect(band).toHaveTextContent("Reports ready1");
    expect(screen.queryByText("Gone")).toBeNull();
    expect(screen.getByRole("link", { name: "See all your orders" })).toHaveAttribute("href", "/account/orders");
  });

  it("puts what needs the customer first, with its one next step", async () => {
    view(api(() => json(200, ORDERS)));
    const needs = await screen.findByRole("region", { name: "Needs you" });
    expect(needs).toHaveTextContent("River Plot");
    expect(within(needs).getByRole("link", { name: /Continue to payment/ })).toHaveAttribute("href", `/order/${UNPAID}`);
  });

  it("shows each order in progress with its steps, its latest step and when the report is due", async () => {
    view(api(() => json(200, ORDERS)));
    const hills = await screen.findByRole("article", { name: "Test Hills" });
    const steps = within(hills).getByRole("list", { name: "Progress for Test Hills" });
    expect(within(steps).getAllByRole("listitem").map((li) => li.className)).toEqual([
      "dash-step is-done",
      "dash-step is-current",
      "dash-step is-upcoming",
      "dash-step is-upcoming",
    ]);
    expect(within(steps).getByText("Analysing your site").closest("li")).toHaveAttribute("aria-current", "step");
    expect(hills).toHaveTextContent("Analysis started · 17 Dec 2026, 10:19 UTC");
    expect(hills).toHaveTextContent("Expected byThursday 24 December");
    expect(within(hills).getByRole("link", { name: /View order/ })).toHaveAttribute("href", `/account/orders/${ANALYSING}`);

    const valley = screen.getByRole("article", { name: "Valley Farm" });
    expect(within(valley).getByText("Expert review").closest("li")).toHaveAttribute("aria-current", "step");
    expect(valley).toHaveTextContent("This is taking longer than usual");
    expect(valley).not.toHaveTextContent("Expected by");
  });

  it("offers each released report's copy to download, and its history", async () => {
    view(api(() => json(200, ORDERS)));
    const ready = await screen.findByRole("region", { name: "Reports ready" });
    expect(ready).toHaveTextContent("Old Field");
    expect(ready).toHaveTextContent("Released 1 December 2026");
    expect(within(ready).getByRole("link", { name: "Download the report for Old Field (PDF)" })).toHaveAttribute("href", `/api/account/orders/${READY}/pdf`);
    expect(within(ready).getByRole("link", { name: "History of Old Field" })).toHaveAttribute("href", `/account/orders/${READY}`);
  });

  it("opens the released results when the release kept them, the PDF beside them", async () => {
    const withResults = ORDERS.map((o) => ((o as Record<string, unknown>).public_id === READY ? { ...o, results: true } : o));
    view(api(() => json(200, withResults)));
    const ready = await screen.findByRole("region", { name: "Reports ready" });
    expect(within(ready).getByRole("link", { name: "Results of Old Field" })).toHaveAttribute("href", `/account/orders/${READY}/results`);
    expect(within(ready).getByRole("link", { name: "Download the report for Old Field (PDF)" })).toHaveTextContent("PDF");
  });

  it("offers no results link for a release that kept none", async () => {
    view(api(() => json(200, ORDERS)));
    const ready = await screen.findByRole("region", { name: "Reports ready" });
    expect(within(ready).queryByRole("link", { name: /Results of/ })).toBeNull();
  });

  it("invites a first study when there are no orders", async () => {
    view(api(() => json(200, [])));
    expect(await screen.findByRole("heading", { name: "No studies yet" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Reports ready" })).toBeNull();
  });

  it("sends a session that ended to sign-in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api(() => json(401, { success: false })));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Faccount"));
  });

  it("offers to try again when the orders did not load", async () => {
    let calls = 0;
    view(api(() => (++calls === 1 ? json(500, {}) : json(200, ORDERS))));
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("article", { name: "Test Hills" })).toBeInTheDocument();
  });

  it("marks Overview as the current page in the customer's menu, and the account settings at their own page", async () => {
    view(api(() => json(200, ORDERS)));
    const side = await screen.findByRole("complementary", { name: "Menu" });
    expect(within(side).getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    expect(within(side).getByRole("link", { name: "Your orders" })).toHaveAttribute("href", "/account/orders");
    expect(within(side).getByRole("link", { name: "Your account" })).toHaveAttribute("href", "/account/settings");
  });
});

describe("AccountHomeView with released figures (FET-85)", () => {
  const FIG = {
    hectares: 56.2,
    eligible_ha: 40.1,
    not_eligible_ha: 16.1,
    eligible_pct: 71.4,
    eligible: true,
    carbon: { low: 4600, avg: 9200, high: 18400 },
    carbon_by_year: [
      { year: 1, low: 100, avg: 200, high: 400 },
      { year: 20, low: 4600, avg: 9200, high: 18400 },
    ],
  };
  const PDF_ONLY = "PdFoNlYpDfOnLyPdFoNl12";
  const WITH_DATA = [
    ...ORDERS.map((o) => ((o as Record<string, unknown>).public_id === READY ? { ...o, results: true, figures: FIG } : o)),
    card({ public_id: PDF_ONLY, ref: "FE-0039", project_name: "Older Plot", stage: "released", released_at: "2026-11-01" }),
  ];

  it("becomes a data dashboard: totals, each released study, the carbon outlook and the eligibility split", async () => {
    view(api(() => json(200, WITH_DATA)));
    const band = await screen.findByLabelText("Your released studies");
    expect(band).toHaveTextContent("Studies released1 of 6");
    expect(band).toHaveTextContent("Area studied56 ha");
    expect(band).toHaveTextContent("Eligible area40 ha");
    expect(band).toHaveTextContent("71.4% of studied");
    expect(band).toHaveTextContent("Expected carbon9.2k tCO₂e");
    expect(band).toHaveTextContent("Needs you1");
    const table = screen.getByRole("table");
    const row = within(table).getByRole("row", { name: /Old Field/ });
    expect(within(row).getByRole("link", { name: "Old Field" })).toHaveAttribute("href", `/account/orders/${READY}/results`);
    expect(row).toHaveTextContent("56 ha");
    expect(row).toHaveTextContent("71.4%");
    expect(row).toHaveTextContent("9.2k t");
    expect(within(row).getByRole("link", { name: "Download the report for Old Field (PDF)" })).toHaveAttribute("href", `/api/account/orders/${READY}/pdf`);
    expect(screen.getByRole("heading", { name: "Carbon outlook" })).toBeInTheDocument();
    expect(screen.getByText(/Cumulative removal across your released study, project year 1 to 20/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Eligibility" })).toBeInTheDocument();
    // The orders still in progress keep their cards; a PDF-only release is listed apart.
    expect(screen.getByRole("heading", { name: "In progress" })).toBeInTheDocument();
    const other = screen.getByRole("region", { name: "Other reports" });
    expect(other).toHaveTextContent("Older Plot");
    expect(other).not.toHaveTextContent("Old Field");
    expect(screen.queryByText("In expert review", { selector: ".dash-figure dt" })).toBeNull();
  });

  it("keeps the status board while no released study has figures", async () => {
    view(api(() => json(200, ORDERS)));
    expect(await screen.findByText("Analysing", { selector: "dt" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Your released studies")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Carbon outlook" })).toBeNull();
    expect(screen.getByRole("region", { name: "Reports ready" })).toHaveTextContent("Old Field");
  });

  it("says when the released studies hold no carbon estimate", async () => {
    const noCarbon = ORDERS.map((o) => ((o as Record<string, unknown>).public_id === READY ? { ...o, results: true, figures: { ...FIG, carbon: null, carbon_by_year: [] } } : o));
    view(api(() => json(200, noCarbon)));
    expect(await screen.findByText("No carbon estimate in your released studies yet.")).toBeInTheDocument();
    expect(screen.getByLabelText("Your released studies")).toHaveTextContent("Expected carbon—");
  });
});
