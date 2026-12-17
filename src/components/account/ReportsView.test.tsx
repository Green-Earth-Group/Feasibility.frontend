/**
 * /account/reports (ISO/IEC 27001:2022 A.5.15, A.8.28; GDPR Art. 5(1)(c)): the customer's released reports only,
 * newest first, with their figures when the release kept them (a dash, never a guess, when not), results, PDF and
 * history; studies still on the way counted with a link to the orders; a session that ended sent to sign-in and back.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReportsView } from "./ReportsView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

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

const FIG = {
  hectares: 56.2,
  eligible_ha: 40.1,
  not_eligible_ha: 16.1,
  eligible_pct: 71.4,
  eligible: true,
  carbon: { low: 4600, avg: 9200, high: 18400 },
  carbon_by_year: [{ year: 20, low: 4600, avg: 9200, high: 18400 }],
};
const WITH_FIGURES = "WiThFiGuReSwItHfIgUr12";
const PDF_ONLY = "PdFoNlYpDfOnLyPdFoNl12";

const ORDERS = [
  card({ public_id: "AnAlYsInGaNaLySiNg1234", ref: "FE-0042", project_name: "Test Hills", stage: "analysing" }),
  card({ public_id: "ReViEwReViEwReViEw1234", ref: "FE-0041", project_name: "Valley Farm", stage: "in_review" }),
  card({ public_id: PDF_ONLY, ref: "FE-0039", project_name: "Older Plot", tier: "Eligibility Check", stage: "released", released_at: "2026-11-01" }),
  card({ public_id: WITH_FIGURES, ref: "FE-0040", project_name: "Ridge Planting", stage: "released", released_at: "2026-12-01", results: true, figures: FIG }),
  card({ public_id: "UnPaIdUnPaIdUnPaIdUn12", project_name: "River Plot", stage: "awaiting_payment" }),
];

function api(orders: () => Response) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: { name: "Jay Tester", initials: "JT", email: "jay@example.org", role: "Customer" } });
    if (path === "/api/account/orders") return orders();
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch;
}

const view = (fetcher: typeof fetch) => render(<ReportsView support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

afterEach(() => vi.unstubAllGlobals());

describe("ReportsView", () => {
  it("lists only the released reports, newest first", async () => {
    view(api(() => json(200, ORDERS)));
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getByRole("rowheader").textContent)).toEqual([
      "Ridge PlantingFE-0040 · Full Feasibility Study",
      "Older PlotFE-0039 · Eligibility Check",
    ]);
    expect(screen.getByRole("heading", { level: 2, name: "2 reports" })).toBeInTheDocument();
    for (const name of ["Test Hills", "Valley Farm", "River Plot"]) expect(screen.queryByText(name)).toBeNull();
  });

  it("shows a release's figures and its results, PDF and history", async () => {
    view(api(() => json(200, ORDERS)));
    const row = (await screen.findByRole("rowheader", { name: /Ridge Planting/ })).closest("tr")!;
    expect(row).toHaveTextContent("56 ha");
    expect(row).toHaveTextContent("71.4%");
    expect(row).toHaveTextContent("9.2k t");
    expect(within(row).getByRole("link", { name: "Results of Ridge Planting" })).toHaveAttribute("href", `/account/orders/${WITH_FIGURES}/results`);
    expect(within(row).getByRole("link", { name: "Download the report for Ridge Planting (PDF)" })).toHaveAttribute("href", `/api/account/orders/${WITH_FIGURES}/pdf`);
    expect(within(row).getByRole("link", { name: "History of Ridge Planting" })).toHaveAttribute("href", `/account/orders/${WITH_FIGURES}`);
  });

  it("gives a PDF-only release dashes, never guessed figures, and the PDF as its one download", async () => {
    view(api(() => json(200, ORDERS)));
    const row = (await screen.findByRole("rowheader", { name: /Older Plot/ })).closest("tr")!;
    expect(within(row).getAllByText("—")).toHaveLength(3);
    expect(within(row).queryByRole("link", { name: /Results of/ })).toBeNull();
    expect(within(row).getByRole("link", { name: "Download the report for Older Plot (PDF)" })).toHaveClass("is-solid");
  });

  it("counts the studies still on the way, with the orders a click away", async () => {
    view(api(() => json(200, ORDERS)));
    const note = (await screen.findByRole("link", { name: "see your orders" })).closest("p")!;
    expect(note).toHaveTextContent("2 more studies are on the way");
    expect(screen.getByRole("link", { name: "see your orders" })).toHaveAttribute("href", "/account/orders");
  });

  it("says when nothing is released yet, and where the studies stand", async () => {
    view(api(() => json(200, ORDERS.filter((o) => (o as Record<string, unknown>).stage !== "released"))));
    expect(await screen.findByRole("heading", { name: "No reports yet" })).toBeInTheDocument();
    expect(screen.getByText(/2 studies are on the way/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See your orders" })).toHaveAttribute("href", "/account/orders");
  });

  it("offers a new study to an account with no orders", async () => {
    view(api(() => json(200, [])));
    expect(await screen.findByRole("heading", { name: "No reports yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start a study" })).toBeInTheDocument();
  });

  it("sends an ended session to sign in and back here", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api(() => json(401, { success: false })));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Faccount%2Freports"));
  });

  it("offers to try again when the orders do not load", async () => {
    let calls = 0;
    view(api(() => (++calls === 1 ? json(500, {}) : json(200, ORDERS))));
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("is in the customer's menu under Studies, marked as the current page", async () => {
    view(api(() => json(200, ORDERS)));
    const link = await screen.findByRole("link", { name: "Reports" });
    expect(link).toHaveAttribute("href", "/account/reports");
    expect(link).toHaveAttribute("aria-current", "page");
    const studies = screen.getByText("Studies").closest("div, section, nav, li")!;
    expect(within(studies as HTMLElement).getByRole("link", { name: "Reports" })).toBeInTheDocument();
  });
});
