import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const created: { config: { data: { datasets: { data: unknown[]; label?: string }[] } } }[] = [];
vi.mock("chart.js", () => {
  class Chart {
    static register() {}
    config: unknown;
    constructor(_el: unknown, config: unknown) {
      this.config = config;
      created.push(this as never);
    }
    destroy() {}
  }
  return { Chart, registerables: [] };
});

import { EligibilityResults, parseEligibilityMd, waterfallSteps } from "./Eligibility";
import { LulcResults } from "./Lulc";
import { SoilResults } from "./Soil";

const eligDoc = {
  type: "Eligibility",
  result: {
    eligibility_stats: { eligible_area_ha: 600, eligible_pct: 60, non_eligible_area_ha: 400, non_eligible_pct: 40, total_area_ha: 1000 },
    forest_cover_stats: { percent: { forest: 25, non_forest: 75 } },
    wetland_stats: { permanent_water_ha: 12, seasonal_water_ha: 3, wetlands_ha: 8 },
    loss_per_year_stats: { "2014": { hectares: 1 }, "2020": { hectares: 2.5 } },
  },
  eligibility_report_md: "# Example\n\nSome **bold** text <script>alert(1)</script>",
};

describe("EligibilityResults", () => {
  it("renders figures, the report and toggles the loss chart", () => {
    created.length = 0;
    const { container } = render(<EligibilityResults d={eligDoc} />);
    expect(screen.getByText("600 ha")).toBeTruthy();
    expect(screen.getByText("60.0% of total")).toBeTruthy();
    expect(screen.getByText("25.0% — 250 ha")).toBeTruthy();
    expect(screen.getAllByText("excluded")).toHaveLength(2);
    expect(container.querySelector(".md-report h1.md-h1")?.textContent).toBe("Example");
    expect(container.querySelector("script")).toBeNull();
    const loss = () => created[created.length - 1].config.data.datasets[0];
    expect(loss().data).toEqual([1, 2.5]);
    act(() => { fireEvent.click(screen.getByText("Cumulative")); });
    expect(loss().data).toEqual([1, 3.5]);
    expect(loss().label).toBe("Cumulative loss (ha)");
    expect(container.querySelector("#tabCum")?.className).toContain("loss-tab--active");
    expect(container.querySelector("#tabAnn")?.className).not.toContain("loss-tab--active");
  });
});

describe("waterfallSteps", () => {
  it("uses stored exclusions", () => {
    const s = { total_area_ha: 1000, eligible_area_ha: 600, excluded_ha: { water_and_wetlands: 50, recent_loss: 100 }, recent_loss_window: { excluded: true, first_year: 2015, last_year: 2024 } };
    const steps = waterfallSteps(s, { hectares: { forest: 250 } });
    expect(steps.map((x) => x.label)).toEqual(["Total ROI", "− Forest cover", "− Water & wetlands", ["− Recent loss", "(2015–2024)"], "= Eligible"]);
    expect(steps.map((x) => x.base)).toEqual([0, 750, 700, 600, 0]);
  });
  it("deducts the non-eligible area when the forest is larger than everything not eligible", () => {
    const steps = waterfallSteps({ total_area_ha: 1000, eligible_area_ha: 600 }, { percent: { forest: 50 } });
    expect(steps).toEqual([
      { label: "Total ROI", value: 1000, base: 0, kind: "total" },
      { label: "− Non-eligible area", value: 400, base: 600, kind: "deduction" },
      { label: "= Eligible", value: 600, base: 0, kind: "eligible" },
    ]);
  });
});

describe("parseEligibilityMd", () => {
  it("escapes markup in the write-up", () => {
    const html = parseEligibilityMd("Text <script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
});

describe("LulcResults", () => {
  it("renders the dominant class, change table and switches years", () => {
    const d = {
      type: "LULC",
      result: {
        lulc_stats: { year: 2024, total_area_ha: 500, dominant_class: { label: "Grass", color: "#88b053", pct: 55.25 }, classes: [{ label: "Grass", color: "#88b053", pct: 55.25, area_ha: 276 }] },
        lulc_time_series: {
          change: { Trees: { start_ha: 100, end_ha: 80, change_ha: -20, change_pct: -20, direction: "loss" } },
          series: { "2020": { classes: [{ label: "Trees", color: "#397d49", pct: 20, area_ha: 100 }] }, "2024": { classes: [{ label: "Trees", color: "#397d49", pct: 16, area_ha: 80 }] } },
        },
      },
    };
    const { container } = render(<LulcResults d={d} />);
    expect(screen.getByText("55.3% of area")).toBeTruthy();
    expect(screen.getByText("Land Use Change (2020 → 2024)")).toBeTruthy();
    expect(screen.getByText("-20 ha")).toBeTruthy();
    expect(screen.getByText("↓ Loss")).toBeTruthy();
    expect(container.querySelector("#lulcYearBody")?.textContent).toContain("16.00%");
    act(() => { fireEvent.click(screen.getByText("2020", { selector: "button" })); });
    expect(container.querySelector("#lulcYearBody")?.textContent).toContain("20.00%");
    expect(container.querySelector("#lulcTab_2020")?.className).toContain("loss-tab--active");
  });
});

describe("SoilResults", () => {
  it("renders SOC and texture figures, and dashes for missing values", () => {
    const d = {
      type: "Soil",
      soil_carbon_stats: { mean_soc_g_kg: 14.2, median_soc_g_kg: 13, assumed_depth_m: 0.3, class_distribution: [{ label: "Low", min_ppm: 5, max_ppm: null, area_ha: 300, pct: 60 }] },
      soil_texture_stats: { total_area_ha: 500, classes: [{ label: "Loam", color: "#a0522d", pct: 70, area_ha: 350 }] },
    };
    render(<SoilResults d={d} />);
    expect(screen.getByText("14.2 g/kg")).toBeTruthy();
    expect(screen.getByText("5–∞ g/kg")).toBeTruthy();
    expect(screen.getByText("60.00%")).toBeTruthy();
    expect(screen.getByText("70.00%")).toBeTruthy();
    expect(screen.getByText("30 cm")).toBeTruthy();
    expect(screen.getByText("— g/cm³")).toBeTruthy();
  });
});
