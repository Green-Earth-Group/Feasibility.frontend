/**
 * /account/orders (ISO/IEC 27001:2022 A.5.15, A.8.28; GDPR Art. 5(1)(c)): the account's own orders from the API, each with
 * one next step, a session that ended sent to sign-in and back, and a customer shown only the menu that is theirs.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrdersView } from "./OrdersView";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const PAID = "AbCdEfGhIjKlMnOpQrStUv";
const UNPAID = "ZyXwVuTsRqPoNmLkJiHgFe";

const ORDERS = [
  { public_id: UNPAID, ref: "FE-2026-0043", project_name: "River Plot", tier: "Eligibility Check", amount_label: "€250", placed_at: "2026-11-02", stage: "awaiting_payment" },
  { public_id: PAID, ref: "FE-2026-0042", project_name: "Test Hills", tier: "Full Feasibility Study", amount_label: "€1,500", placed_at: "2026-10-12", stage: "in_review" },
];

function api(orders: () => Response) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path === "/api/auth/me") return json(200, { success: true, data: { name: "Jay Client", initials: "JC", email: "jay@example.org", role: "Client" } });
    if (path === "/api/account/orders") return orders();
    throw new Error(`unexpected ${path}`);
  }) as unknown as typeof fetch;
}

const view = (fetcher: typeof fetch, role: "client" | "customer" = "client") =>
  render(<OrdersView role={role} support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

afterEach(() => vi.unstubAllGlobals());

describe("OrdersView", () => {
  it("sums up the orders, then lists each with where it stands and its next step", async () => {
    view(api(() => json(200, ORDERS)));
    const table = await screen.findByRole("table");
    const band = screen.getByText("Needs you", { selector: "dt" }).closest("dl")!;
    expect(band).toHaveTextContent("Needs you1");
    expect(band).toHaveTextContent("In progress1");
    expect(band).toHaveTextContent("Reports ready0");
    const [river, hills] = within(table).getAllByRole("row").slice(1);
    expect(river).toHaveTextContent("River Plot");
    expect(river).toHaveTextContent("Awaiting payment");
    expect(river).toHaveClass("is-attention");
    expect(within(river).getByRole("link", { name: /Continue to payment/ })).toHaveAttribute("href", `/order/${UNPAID}`);
    expect(hills).toHaveTextContent("Test HillsFE-2026-0042");
    expect(hills).toHaveTextContent("Full Feasibility Study");
    expect(hills).toHaveTextContent("12 Oct 2026");
    expect(hills).toHaveTextContent("€1,500");
    expect(hills).toHaveTextContent("Expert review");
    expect(hills).toHaveTextContent("Step 3 of 4");
    expect(within(hills).getByRole("link", { name: /View order/ })).toHaveAttribute("href", `/account/orders/${PAID}`);
    expect(await screen.findByText("Signed in as jay@example.org")).toBeInTheDocument();
  });

  it("filters the orders by group, and offers Refunded only when there are some", async () => {
    view(api(() => json(200, [...ORDERS, { public_id: "ReadyReadyReady12345", ref: "FE-2026-0040", project_name: "Old Field", tier: "Eligibility Check", amount_label: "€250", placed_at: "2026-09-01", stage: "released" }])));
    const user = userEvent.setup();
    await screen.findByRole("table");
    expect(screen.queryByRole("button", { name: /Refunded/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Reports ready/ }));
    expect(screen.getByRole("button", { name: /Reports ready/ })).toHaveAttribute("aria-pressed", "true");
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByRole("link", { name: /Get the report/ })).toHaveAttribute("href", "/account/orders/ReadyReadyReady12345");
    await user.click(screen.getByRole("button", { name: /^All/ }));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(4);
  });

  it("offers a first study when there are no orders", async () => {
    view(api(() => json(200, [])));
    expect(await screen.findByRole("heading", { name: "No orders yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start a study" })).toHaveAttribute("href", "/?study=");
  });

  it("sends a session that ended to sign-in and back", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api(() => json(401, { success: false, code: "NOT_AUTHENTICATED" })));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Faccount%2Forders"));
  });

  it("says so when the orders cannot load, and tries again", async () => {
    let calls = 0;
    view(api(() => (++calls === 1 ? json(500, {}) : json(200, ORDERS))));
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("gives a customer the orders menu, not the client workspace", async () => {
    view(api(() => json(200, ORDERS)), "customer");
    const menu = await screen.findByRole("navigation", { name: "Main" });
    expect(within(menu).getByRole("link", { name: "Your orders" })).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByRole("link", { name: "Start a new study" })).toHaveAttribute("href", "/?study=");
    expect(within(menu).queryByRole("link", { name: "All projects" })).toBeNull();
  });

  it("keeps the client workspace's menu for a client", async () => {
    view(api(() => json(200, ORDERS)));
    const menu = await screen.findByRole("navigation", { name: "Main" });
    expect(within(menu).getByRole("link", { name: "All projects" })).toBeInTheDocument();
  });
});
