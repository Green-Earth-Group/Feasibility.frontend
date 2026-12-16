/**
 * The client overview (ISO/IEC 27001:2022 A.5.15 access control, A.8.28 secure coding). It shows the account's own
 * portfolio from the API, sends a session that ended to sign-in, and never shows the platform's account count.
 * GDPR Art. 5(1)(c): only the signed-in account's display name and role are shown.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DashboardView } from "./DashboardView";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const STATS = {
  counts: { projects: 1, analyses: 7, users: 14 },
  recent_projects: [
    { _id: "p1", project_name: "Zambia Reforestation", project_type: "Reforestation", country: "Zambia", total_hectares: 274.67, status: "done" },
  ],
  overview: {
    portfolio: { assessed_ha: 274.7, eligible_ha: 165.4, eligible_pct: 60.2, not_eligible_ha: 109.3, not_assessed_ha: 0, carbon_tco2e: { low: 4200, avg: 41700, high: 79300 } },
    by_country: [{ country: "Zambia", count: 1 }],
    carbon_by_year: Array.from({ length: 40 }, (_, i) => ({ year: i + 1, low: (i + 1) * 100, avg: (i + 1) * 1000, high: (i + 1) * 2000 })),
  },
};
const ME = { name: "Jay Ndungu", initials: "JN", email: "jay@example.org", role: "Client", role_key: "client" };

function api(routes: Record<string, () => Response>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    const route = routes[path];
    if (!route) throw new Error(`unexpected ${path}`);
    return route();
  }) as unknown as typeof fetch;
}

const view = (fetcher: typeof fetch) =>
  render(<DashboardView support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

afterEach(() => vi.unstubAllGlobals());

describe("DashboardView", () => {
  it("shows the headline figures, the charts and the recent projects", async () => {
    view(api({ "/api/project/stats": () => json(200, { success: true, data: STATS }), "/api/auth/me": () => json(200, { success: true, data: ME }) }));
    const kpis = await screen.findByRole("list", { name: "Headline figures" });
    expect(within(kpis).getByText("Area assessed").parentElement).toHaveTextContent("275 ha");
    expect(within(kpis).getByText("Eligible area").parentElement).toHaveTextContent("165 ha");
    expect(within(kpis).getByText("Carbon potential").parentElement).toHaveTextContent("41.7k tCO₂e");
    expect(screen.getByRole("img", { name: "60.2% of the assessed area is eligible" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Zambia: 1 project" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Zambia Reforestation" })).toHaveAttribute("href", "/project/p1");
    expect(screen.getByText("Report ready")).toBeInTheDocument();
    expect(await screen.findAllByText("Jay Ndungu")).not.toHaveLength(0);
  });

  it("never shows how many accounts the platform has", async () => {
    view(api({ "/api/project/stats": () => json(200, { success: true, data: STATS }), "/api/auth/me": () => json(200, { success: true, data: ME }) }));
    await screen.findByRole("list", { name: "Headline figures" });
    expect(screen.queryByText(/registered users/i)).toBeNull();
    expect(screen.queryByText("14")).toBeNull();
  });

  it("lists the carbon figures in a table as well as the chart", async () => {
    view(api({ "/api/project/stats": () => json(200, { success: true, data: STATS }), "/api/auth/me": () => json(200, { success: true, data: ME }) }));
    const table = await screen.findByRole("table", { name: /cumulative carbon removal by project year/i });
    expect(within(table).getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Project year", "10", "20", "30", "40"]);
    expect(table).toHaveTextContent("40k");
  });

  it("invites a first project when there are none", async () => {
    const empty = { ...STATS, counts: { projects: 0, analyses: 0 }, recent_projects: [] };
    view(api({ "/api/project/stats": () => json(200, { success: true, data: empty }), "/api/auth/me": () => json(200, { success: true, data: ME }) }));
    expect(await screen.findByRole("heading", { name: "No projects yet" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Headline figures" })).toBeNull();
  });

  it("offers to try again when the figures cannot be loaded", async () => {
    let calls = 0;
    const fetcher = api({
      "/api/project/stats": () => (++calls === 1 ? json(500, { success: false }) : json(200, { success: true, data: STATS })),
      "/api/auth/me": () => json(200, { success: true, data: ME }),
    });
    view(fetcher);
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load your overview just now.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("list", { name: "Headline figures" })).toBeInTheDocument();
  });

  it("sends a session that ended to sign-in, then back here", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api({ "/api/project/stats": () => json(401, { success: false, code: "UNAUTHORIZED" }), "/api/auth/me": () => json(401, { success: false }) }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Fdashboard"));
  });

  it("marks the current page in the menu and lets a small screen open it", async () => {
    view(api({ "/api/project/stats": () => json(200, { success: true, data: STATS }), "/api/auth/me": () => json(200, { success: true, data: ME }) }));
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    const menu = screen.getByRole("button", { name: "Menu" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    await userEvent.setup().click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
  });
});
