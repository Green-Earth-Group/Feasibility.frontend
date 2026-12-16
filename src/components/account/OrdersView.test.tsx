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
  it("lists the account's orders, each with where it stands and its next step", async () => {
    view(api(() => json(200, ORDERS)));
    const list = await screen.findByRole("list", { name: "Orders" });
    const [first, second] = within(list).getAllByRole("listitem", { name: "" }).filter((li) => li.classList.contains("dash-order"));
    expect(first).toHaveTextContent("River Plot");
    expect(first).toHaveTextContent("Awaiting payment");
    expect(within(first).getByRole("link", { name: /Continue to payment/ })).toHaveAttribute("href", `/order/${UNPAID}`);
    expect(second).toHaveTextContent("Full Feasibility Study · ordered 12 October 2026 · €1,500 · FE-2026-0042");
    expect(within(second).getByRole("link", { name: /View order/ })).toHaveAttribute("href", `/account/orders/${PAID}`);
    expect(within(second).getByRole("list", { name: "Step 3 of 4" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("One order needs you.");
    expect(await screen.findByText("Signed in as jay@example.org")).toBeInTheDocument();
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
    expect(await screen.findByRole("list", { name: "Orders" })).toBeInTheDocument();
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
