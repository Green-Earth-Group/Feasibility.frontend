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
  counts: { projects: 2, analyses: 7, users: 14, reports_ready: 1 },
  recent_projects: [
    {
      _id: "p1", project_name: "Zambia Reforestation", project_type: "Reforestation", country: "Zambia", total_hectares: 274.67, status: "done",
      steps: { Eligibility: "done", LULC: "done", Topography: "done", Soil: "done", Climatology: "done", Species: "running", CarbonSequestration: "failed" },
      eligible_ha: 165.4, eligible_pct: 60.2, carbon_tco2e: 41700,
    },
    { _id: "p2", project_name: "Kenya Agroforestry", project_type: "Agroforestry", country: "Kenya", total_hectares: 12, status: "pending", steps: {}, eligible_ha: null, eligible_pct: null, carbon_tco2e: null },
  ],
  overview: {
    portfolio: { assessed_ha: 274.7, eligible_ha: 165.4, eligible_pct: 60.2, not_eligible_ha: 109.3, not_assessed_ha: 0, carbon_tco2e: { low: 4200, avg: 41700, high: 79300 } },
    by_country: [{ country: "Zambia", count: 1 }],
    steps: [
      { step: "Eligibility", done: 1, running: 0, failed: 0, not_started: 1 },
      { step: "CarbonSequestration", done: 0, running: 0, failed: 1, not_started: 1 },
    ],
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

const ok = () =>
  api({
    "/api/project/stats?recent_limit=8": () => json(200, { success: true, data: STATS }),
    "/api/auth/me": () => json(200, { success: true, data: ME }),
  });

const view = (fetcher: typeof fetch) =>
  render(<DashboardView support="info@feasibility.earth" privacyUrl="https://www.feasibility.earth/privacy" fetcher={fetcher} />);

afterEach(() => vi.unstubAllGlobals());

describe("DashboardView", () => {
  it("states each headline once: no greeting, no summary line, no repeated links", async () => {
    view(ok());
    await screen.findByText("Your projects");
    expect(screen.getByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
    expect(screen.queryByText(/welcome back/i)).toBeNull();
    expect(screen.queryByText(/ha screened/)).toBeNull();
    expect(screen.getAllByRole("link", { name: "New project" })).toHaveLength(1);
    expect(screen.getAllByText("Not started")).toHaveLength(1);
  });

  it("shows the headline figures in one band", async () => {
    view(ok());
    await screen.findByText("Your projects");
    const figure = (label: string) => screen.getByText(label, { selector: "dt" }).parentElement;
    expect(figure("Area screened")).toHaveTextContent("275 ha");
    expect(figure("Eligible area")).toHaveTextContent("165 ha");
    expect(figure("Eligible area")).toHaveTextContent("60.2% of screened");
    expect(figure("Expected carbon")).toHaveTextContent("41.7k tCO₂e");
    expect(figure("Expected carbon")).toHaveTextContent("252 t per eligible ha");
    expect(figure("Reports ready")).toHaveTextContent("1 of 2");
  });

  it("lists each project with its eligibility, carbon, study progress and report", async () => {
    view(ok());
    const zambia = (await screen.findByRole("link", { name: "Zambia Reforestation" })).closest("tr")!;
    expect(zambia).toHaveTextContent("60.2%");
    expect(zambia).toHaveTextContent("41.7k t");
    expect(zambia).toHaveTextContent("5/7");
    expect(zambia).toHaveTextContent("Report ready");
    expect(within(zambia).getByRole("img", { name: /Species: running; Carbon: failed/ })).toBeInTheDocument();
    const kenya = screen.getByRole("link", { name: "Kenya Agroforestry" }).closest("tr")!;
    expect(within(kenya).getAllByText("Pending")).toHaveLength(2);
    expect(kenya).toHaveTextContent("0/7");
    expect(screen.getByRole("link", { name: "Zambia Reforestation" })).toHaveAttribute("href", "/project/p1");
  });

  it("shows each analysis step's progress across the projects, and the eligibility split", async () => {
    view(ok());
    expect(await screen.findByRole("img", { name: "Eligibility: 1 done, 1 not started" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Carbon: 1 failed, 1 not started" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Land use: 2 not started" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Eligible: 165 ha; Not eligible: 109 ha; Not assessed yet: 0 ha" })).toBeInTheDocument();
  });

  it("gives the carbon outlook's key years in figures beside the curve", async () => {
    view(ok());
    expect(await screen.findByText("By year 10")).toBeInTheDocument();
    expect(screen.getByText("By year 40").parentElement).toHaveTextContent("40k tCO₂e");
    expect(screen.getByRole("img", { name: /40k tCO2e expected by year 40/ })).toBeInTheDocument();
  });

  it("never shows how many accounts the platform has", async () => {
    view(ok());
    await screen.findByText("Your projects");
    expect(screen.queryByText(/registered users/i)).toBeNull();
    expect(screen.queryByText("14")).toBeNull();
  });

  it("invites a first project when there are none", async () => {
    const empty = { ...STATS, counts: { projects: 0, analyses: 0 }, recent_projects: [] };
    view(api({ "/api/project/stats?recent_limit=8": () => json(200, { success: true, data: empty }), "/api/auth/me": () => json(200, { success: true, data: ME }) }));
    expect(await screen.findByRole("heading", { name: "No projects yet" })).toBeInTheDocument();
    expect(screen.queryByText("Your projects")).toBeNull();
  });

  it("offers to try again when the figures cannot be loaded", async () => {
    let calls = 0;
    const fetcher = api({
      "/api/project/stats?recent_limit=8": () => (++calls === 1 ? json(500, { success: false }) : json(200, { success: true, data: STATS })),
      "/api/auth/me": () => json(200, { success: true, data: ME }),
    });
    view(fetcher);
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load your overview just now.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Your projects")).toBeInTheDocument();
  });

  it("sends a session that ended to sign-in, then back here", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    view(api({ "/api/project/stats?recent_limit=8": () => json(401, { success: false, code: "UNAUTHORIZED" }), "/api/auth/me": () => json(401, { success: false }) }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login?next=%2Fdashboard"));
  });

  it("marks the current page in the menu and lets a small screen open it", async () => {
    view(ok());
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    const menu = screen.getByRole("button", { name: "Menu" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    await userEvent.setup().click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
  });
});

describe("the menu", () => {
  it("links this app's own pages for client-side navigation and the backend's as plain page loads", async () => {
    const { APP_ROUTES, NAV } = await import("./DashboardShell");
    view(ok());
    for (const item of NAV.flatMap((g) => g.items)) {
      const link = screen.getByRole("link", { name: item.label });
      expect(link).toHaveAttribute("href", item.href);
      expect(APP_ROUTES.includes(item.href)).toBe(["/dashboard", "/projects-list", "/reports", "/methodology", "/account/orders", "/account/activity"].includes(item.href));
    }
    expect(APP_ROUTES).toContain("/projects/new");
    expect(APP_ROUTES).toContain("/account");
    expect(APP_ROUTES).toContain("/account/settings");
    expect(screen.getByRole("link", { name: "Your account" })).toHaveAttribute("href", "/account/settings");
  });

  it("opens the new-project page from the top bar", async () => {
    view(ok());
    expect(screen.getByRole("link", { name: "New project" })).toHaveAttribute("href", "/projects/new");
  });
});
