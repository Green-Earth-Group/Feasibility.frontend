/**
 * The eligibility results: the figures, the waterfall, the forest loss chart and its switch, water and wetlands, and
 * the written report as plain elements. Every number below is made up.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EligibilityResults, waterfallSteps } from "./EligibilityResults";

const DOC = {
  status: "Completed",
  type: "Eligibility",
  eligibility_image_path: "uploads/synthetic/eligibility.png",
  result: {
    eligibility_stats: {
      total_area_ha: 1000,
      eligible_area_ha: 600,
      non_eligible_area_ha: 400,
      eligible_pct: 60,
      non_eligible_pct: 40,
      wetland_excluded: true,
      recent_loss_window: { first_year: 2019, last_year: 2023, excluded: true },
      excluded_ha: { water_and_wetlands: 50, recent_loss: 20, built_area: 25, steep_slope: 5 },
      slope_limit_deg: 30,
      built_source: "SYNTHETIC/BUILT/SOURCE",
      area_basis: { area_method: "synthetic_method_v9" },
      registry_overlap: { status: "unavailable", projects: [] },
    },
    forest_cover_stats: { hectares: { forest: 300, non_forest: 700 }, percent: { forest: 30, non_forest: 70 } },
    loss_per_year_stats: {
      "2018": { hectares: 4, percent: 0.4 },
      "2019": { hectares: 6, percent: 0.6 },
      "2020": { hectares: 0, percent: 0 },
    },
    wetland_stats: { permanent_water_ha: 12.5, seasonal_water_ha: 30, wetlands_ha: 40 },
    unit_stats: { method: "synthetic_units_v9" },
  },
  eligibility_report_md: [
    "## 1. Land Eligibility",
    "",
    "### 1.1 Overview",
    "",
    "The site covers **1,000 hectares**, of which *most*",
    "is eligible.",
    "",
    "---",
    "",
    "![Waterfall](data:image/png;base64,AAAA)",
    "",
    "*Figure: a caption for the picture that is not shown.*",
    "",
    "| Step | Area (ha) |",
    "|:-----|----------:|",
    "| Whole site | 1,000 |",
    "| Eligible | 600 |",
    "",
    "- first point",
    "- second **point**",
    "",
    "1. one",
    "2. two",
    "",
    "<script>alert(1)</script>",
  ].join("\n"),
};

function section(title: string) {
  return screen.getByRole("heading", { name: title, level: 3 }).closest("section")!;
}

describe("EligibilityResults", () => {
  it("shows the sections in the old order with formatted figures", () => {
    const { container } = render(<EligibilityResults doc={DOC} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "How much land is eligible",
      "Forest cover in 2000",
      "How the eligible land is worked out",
      "Forest lost each year (2018–2020)",
      "Water and wetlands",
      "Eligibility report",
    ]);

    const summary = within(section("How much land is eligible"));
    expect(summary.getByText("600 ha")).toBeInTheDocument();
    expect(summary.getByText("60.0% of the site")).toBeInTheDocument();
    expect(summary.getByText("400 ha")).toBeInTheDocument();
    expect(summary.getByText("1,000 ha")).toBeInTheDocument();

    expect(within(section("Forest cover in 2000")).getByText("30.0% · 300 ha")).toBeInTheDocument();

    const water = within(section("Water and wetlands"));
    expect(water.getByText("13 ha")).toBeInTheDocument();
    expect(water.getAllByText("Taken out of the eligible land")).toHaveLength(2);
    expect(water.getByText("Shown for information, not taken out")).toBeInTheDocument();
  });

  it("draws the waterfall from the whole site down to the eligible land", () => {
    render(<EligibilityResults doc={DOC} />);
    const list = within(screen.getByRole("list", { name: "From the whole site to the eligible land" }));
    const rows = list.getAllByRole("listitem").map((li) => li.textContent);
    expect(rows).toEqual([
      "Whole site1,000 ha",
      "Forest in 2000− 300 ha",
      "Water and wetlands− 50 ha",
      "Recent forest loss (2019–2023)− 20 ha",
      "Built-up land− 25 ha",
      "Slopes over 30°− 5 ha",
      "Eligible land600 ha",
    ]);
  });

  it("steps a result without stored exclusions through what lies outside the forest", () => {
    const steps = waterfallSteps({ total_area_ha: 100, eligible_area_ha: 60 }, { percent: { forest: 10 } });
    expect(steps.map((s) => [s.label, s.value, s.base])).toEqual([
      ["Whole site", 100, 0],
      ["Forest in 2000", 10, 90],
      ["Other land taken out", 30, 60],
      ["Eligible land", 60, 0],
    ]);
  });

  it("takes out land turned to crops and the trees already standing, last", () => {
    const steps = waterfallSteps(
      {
        total_area_ha: 100,
        eligible_area_ha: 55,
        excluded_ha: { water_and_wetlands: 0, native_conversion: 5, existing_trees: 12.5 },
        conversion_window: { first_year: 2017, last_year: 2023 },
        tree_cover: { first_year: 2017, last_year: 2024 },
      },
      { hectares: { forest: 27.5 } },
    );
    expect(steps.map((s) => [s.label, s.value, s.base])).toEqual([
      ["Whole site", 100, 0],
      ["Forest in 2000", 27.5, 72.5],
      ["Water and wetlands", 0, 72.5],
      ["Natural land turned to crops or bare ground (2017–2023)", 5, 67.5],
      ["Trees already standing (2017–2024)", 12.5, 55],
      ["Eligible land", 55, 0],
    ]);
  });

  it("has no standing-trees step for a result computed before it", () => {
    const steps = waterfallSteps({ total_area_ha: 10, eligible_area_ha: 9, excluded_ha: { water_and_wetlands: 1 } }, { hectares: { forest: 0 } });
    expect(steps.map((s) => s.label)).not.toContain("Trees already standing");
    expect(steps.some((s) => s.label.startsWith("Trees"))).toBe(false);
  });

  it("switches the loss chart between each year and the running total", async () => {
    render(<EligibilityResults doc={DOC} />);
    const loss = within(section("Forest lost each year (2018–2020)"));
    expect(loss.getByRole("img", { name: "Forest lost each year, in hectares" })).toBeInTheDocument();
    expect(loss.getByText("Recent-loss window (2019–2023)")).toBeInTheDocument();
    await userEvent.click(loss.getByRole("button", { name: "Running total" }));
    expect(loss.getByRole("button", { name: "Running total" })).toHaveAttribute("aria-pressed", "true");
    expect(loss.getByRole("img", { name: "Forest lost in total up to each year, in hectares" })).toBeInTheDocument();
  });

  it("renders the report as plain elements, without pictures, their captions or raw HTML", () => {
    const { container } = render(<EligibilityResults doc={DOC} />);
    const report = section("Eligibility report");
    expect(within(report).getByRole("heading", { name: "1. Land Eligibility", level: 4 })).toBeInTheDocument();
    expect(within(report).getByRole("heading", { name: "1.1 Overview", level: 5 })).toBeInTheDocument();
    expect(within(report).getByText("1,000 hectares").tagName).toBe("STRONG");
    expect(within(report).getByText("most").tagName).toBe("EM");
    expect(within(report).getByRole("columnheader", { name: "Area (ha)" })).toHaveClass("is-num");
    expect(within(report).getByRole("cell", { name: "600" })).toBeInTheDocument();
    expect(within(report).getAllByRole("listitem")).toHaveLength(4);
    expect(container.querySelector("img, script")).toBeNull();
    expect(report.textContent).not.toContain("a caption for the picture");
    expect(report.textContent).toContain("<script>alert(1)</script>");
  });

  it("shows nothing the client should not see", () => {
    const { container } = render(<EligibilityResults doc={DOC} />);
    const text = container.textContent ?? "";
    for (const hidden of ["synthetic_method_v9", "synthetic_units_v9", "SYNTHETIC/BUILT/SOURCE", "uploads/synthetic", "unavailable"]) {
      expect(text).not.toContain(hidden);
    }
    expect(screen.queryByRole("button", { name: /\b(run|retry|start)\b/i })).toBeNull();
    expect(container.querySelector("[style], style, input, form")).toBeNull();
  });

  it("renders an empty or odd document without crashing", () => {
    const { container, unmount } = render(<EligibilityResults doc={{}} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getByText("This result does not give the site's total area.")).toBeInTheDocument();
    expect(screen.getByText("This result has no year-by-year forest loss.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Eligibility report" })).toBeNull();
    unmount();

    const odd = {
      result: { eligibility_stats: { total_area_ha: "lots", excluded_ha: [1, 2], recent_loss_window: null }, loss_per_year_stats: { "2020": null }, forest_cover_stats: 5 },
      eligibility_report_md: 42,
    };
    render(<EligibilityResults doc={odd} />);
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });
});
