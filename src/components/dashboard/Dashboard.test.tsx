import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DashboardPage } from "@/components/pages/DashboardPage";
import type { Identity } from "@/components/workspace/identity";
import { countryBars, eligibility, hectareText, readStats, topbarDate } from "./overview";

const admin: Identity = { name: "Test Admin", email: "admin@example.com", initials: "TA", role: "Admin", roleKey: "admin", canCreate: true, projectCount: "—" };
const STATS = {
  data: {
    counts: { projects: 2, analyses: 1, users: 3 },
    overview: {
      portfolio: { assessed_ha: 12000, eligible_ha: 6000, eligible_pct: 50, carbon_mtco2e: 1.5 },
      eligibility: { eligible: 1, not_eligible: 1, not_assessed: 0 },
      by_country: [{ country: "Kenya", count: 2 }, { country: "Peru", count: 1 }],
    },
    recent_projects: [{ _id: "p1", project_name: "Hill site", project_type: "Afforestation", country: "Kenya", total_hectares: 1200, status: "done" }],
  },
};
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("the Overview's figures", () => {
  it("reads the stats with the original's fallbacks", () => {
    expect(readStats({}).counts).toEqual({ projects: 0, analyses: 0, users: 0 });
    expect(readStats(STATS).recent).toHaveLength(1);
  });
  it("splits the donut and sizes the country bars", () => {
    const e = eligibility({ eligible: 1, not_eligible: 1, not_assessed: 2 });
    expect(e.pct).toBe("25%");
    expect(e.gradient).toBe("conic-gradient(var(--forest-sage) 0 25%, #c0392b 25% 50%, rgba(26,26,24,0.12) 50% 100%)");
    expect(eligibility().pct).toBe("0%");
    expect(countryBars([{ country: "A", count: 4 }, { country: "B", count: 1 }]).map((c) => c.width)).toEqual(["100%", "25%"]);
  });
  it("shows hectares, else the size given, and the month", () => {
    expect(hectareText({ total_hectares: 1200 })).toBe("1,200 ha");
    expect(hectareText({ project_size: "Less than 1,000 hectares" })).toBe("Less than 1,000 hectares");
    expect(hectareText({})).toBe("—");
    expect(topbarDate(new Date(2026, 11, 15))).toBe("Feasibility.Earth · December 2026");
  });
});

describe("DashboardPage", () => {
  it("fills the widgets and the recent projects", async () => {
    render(<DashboardPage identity={admin} override={null} fetcher={answer(STATS)} />);
    expect(await screen.findByText("Hill site")).toBeInTheDocument();
    expect(screen.getByText("2 total")).toBeInTheDocument();
    expect(document.getElementById("ovEligPct")).toHaveTextContent("50%");
    expect(document.getElementById("ovDonut")!.style.background).toContain("conic-gradient");
    expect(document.getElementById("ovCountryList")).toHaveTextContent("Peru");
    expect(await screen.findByText("3", { selector: "#statUsers" }, { timeout: 3000 })).toBeInTheDocument();
    expect(document.getElementById("sbProjectCount")).toHaveTextContent("2");
  });
  it("says when the projects cannot load", async () => {
    render(<DashboardPage identity={admin} override={null} fetcher={answer({}, 500)} />);
    expect(await screen.findByText(/Unable to load projects/)).toHaveClass("db-msg");
    expect(document.getElementById("statProjects")).toHaveTextContent("—");
  });
  it("opens New Project, or offers to order a study to an account that may not create", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<DashboardPage identity={admin} override={null} fetcher={answer(STATS)} />);
    await user.click(screen.getByRole("button", { name: "New Project" }));
    expect(document.getElementById("modalOverlay")).toHaveClass("open");
    unmount();
    render(<DashboardPage identity={{ ...admin, canCreate: false }} override={null} fetcher={answer(STATS)} />);
    expect(screen.getByRole("link", { name: "Order a study" })).toHaveAttribute("href", "/");
  });
});
