/**
 * The carbon sequestration results on the project page: totals in tonnes CO₂e, the growth model's own rates or
 * species, the charts and the year-by-year table, read defensively. Synthetic fixtures only (no personal data).
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CarbonResults } from "./CarbonResults";

function records(years: number, perHa = 2, area = 100) {
  return Array.from({ length: years }, (_, i) => {
    const year = i + 1;
    return {
      year,
      low_tCO2_per_ha: perHa / 2,
      avg_tCO2_per_ha: perHa,
      high_tCO2_per_ha: perHa * 1.5,
      total_low: (perHa / 2) * area,
      total_avg: perHa * area,
      total_high: perHa * 1.5 * area,
      cum_low: (perHa / 2) * area * year,
      cum_avg: perHa * area * year,
      cum_high: perHa * 1.5 * area * year,
    };
  });
}

const TIER1 = {
  type: "CarbonSequestration",
  status: "Completed",
  task_id: "task-internal-123",
  carbon_seq_chart_path: "uploads/example/chart.png",
  carbon_seq_report_md: "## Internal report text",
  carbon_seq_stats: {
    growth_model: "ipcc_tier1",
    tier1_method: "age_classes",
    area_ha: 100,
    area_source: "eligibility_analysis",
    base_rate_tCO2e_ha: 6.721,
    rate_after_young_tCO2e_ha: 2.757,
    young_years: 20,
    projection_years: 40,
    tier1_source: "IPCC 2019 Refinement, Table 4.9",
    tier1_rows: {
      young: { rate_tCO2e_ha_yr: 6.721, rate_low_tCO2e_ha_yr: 0.672, rate_high_tCO2e_ha_yr: 12.77, rate_uncertainty_type: "IPCC default ±90%" },
      older: { rate_tCO2e_ha_yr: 2.757, rate_low_tCO2e_ha_yr: 0.276, rate_high_tCO2e_ha_yr: 5.239, rate_uncertainty_type: "IPCC default ±90%" },
    },
    ecosystem: {
      biome: "Example savanna biome",
      eco_name: "Example woodland ecoregion",
      realm: "Example realm",
      ipcc_ecological_zone: "Tropical dry forest",
    },
    cumulative: { low_MtCO2e: 0.0042, avg_MtCO2e: 0.0417, high_MtCO2e: 0.0793 },
    annual_records: records(40),
    net_screen: { method: "net_screen_v1", registry: { buffer_pct: { median: 15 } } },
    boundary_model: "envelope_v1",
  },
};

const SPECIES_OPT = {
  carbon_seq_stats: {
    growth_model: "species_optimized",
    area_ha: 150,
    area_source: "user_override",
    projection_years: 12,
    stand_inputs: { trees_per_ha: 400, stand_density_correction: 0.2 },
    species_selections: [
      { species: "Alpha exemplaris", rank: 1, area_ha: 100, standing_tC_ha: 250, ceiling_hit: true, b_max_tCO2e_ha: 916.7, k: 0.045, k_source: "growth_rate_inferred", shape: 1.5 },
      { species: "Beta testensis", rank: 3, area_ha: 50, standing_tC_ha: 80.5, b_max_tCO2e_ha: 295.2, k: 0.03, k_source: "default", shape: 2 },
    ],
    ecosystem: { biome: "Example biome", eco_name: "Example ecoregion", realm: "Example realm" },
    cumulative: { low_MtCO2e: 0.0123, avg_MtCO2e: 0.25, high_MtCO2e: 1.5 },
    annual_records: records(12, 3, 150),
  },
};

const USER_SPECIES = {
  carbon_seq_stats: {
    growth_model: "user_selected_species",
    area_ha: 20,
    projection_years: 5,
    user_species_selections: [
      { species: "Gamma sampleus", common_name: "Sample tree", family: "Exampleaceae", wood_density: 0.62, b_max_tC_ha: 120, b_max_tCO2e_ha: 440, k: 0.05, k_source: "catalogue", shape: 1.8, agb_model: "Chave 2014" },
    ],
    cumulative: { avg_MtCO2e: 0.001 },
    annual_records: records(5, 1, 20),
  },
};

describe("CarbonResults", () => {
  it("shows an IPCC Tier-1 study with totals in tonnes, rates, sources and charts", () => {
    const { container } = render(<CarbonResults doc={TIER1} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getByRole("heading", { name: "Carbon removed over 40 years" })).toBeInTheDocument();
    expect(screen.getByText("41,700 tCO₂e")).toBeInTheDocument();
    expect(screen.getByText("4,200 tCO₂e")).toBeInTheDocument();
    expect(screen.getByText("79,300 tCO₂e")).toBeInTheDocument();
    // Per-hectare rates as stored.
    expect(screen.getByText("6.721 → 2.757")).toBeInTheDocument();
    expect(screen.getByText("6.721 tCO₂e/ha/yr")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Growth rates used" })).toBeInTheDocument();
    expect(screen.getByText("12.77")).toBeInTheDocument();
    expect(screen.getByText("IPCC 2019 Refinement, Table 4.9")).toBeInTheDocument();
    expect(screen.getByText("Example woodland ecoregion")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Cumulative carbon removals/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Annual removals per hectare/ })).toBeInTheDocument();
    expect(container.querySelector(".rs-band")).not.toBeNull();
    // No species table for Tier-1.
    expect(screen.queryByRole("heading", { name: "Species used" })).toBeNull();
  });

  it("shows marked years first and every year on request", async () => {
    render(<CarbonResults doc={TIER1} />);
    const table = screen.getByRole("table", { name: "Carbon removals year by year" });
    const years = () => within(table).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(years()).toEqual(["1", "5", "10", "15", "20", "25", "30", "35", "40"]);
    // Year 40 cumulative expected: 2 t/ha × 100 ha × 40 years.
    expect(within(table).getByText("8,000 tCO₂e")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show every year" }));
    expect(years()).toHaveLength(40);
    expect(screen.getByRole("button", { name: "Show selected years" })).toHaveAttribute("aria-expanded", "true");
  });

  it("shows a species-optimised study's species table", () => {
    render(<CarbonResults doc={SPECIES_OPT} />);
    expect(screen.getByText("250,000 tCO₂e")).toBeInTheDocument();
    expect(screen.getByText("12,300 tCO₂e")).toBeInTheDocument();
    expect(screen.getByText("1,500,000 tCO₂e")).toBeInTheDocument();
    expect(screen.getByText("2 blended")).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Species and their growth parameters" });
    expect(within(table).getByText("Alpha exemplaris")).toBeInTheDocument();
    expect(within(table).getByText("Beta testensis")).toBeInTheDocument();
    expect(within(table).getByText("916.7")).toBeInTheDocument();
    expect(within(table).getByText("ceiling")).toBeInTheDocument();
    expect(within(table).getByText(/growth rate inferred/)).toBeInTheDocument();
    expect(screen.getByText(/400 trees per hectare/)).toBeInTheDocument();
    // Year 12 is the last year and is always marked.
    const years = within(screen.getByRole("table", { name: "Carbon removals year by year" }))
      .getAllByRole("row")
      .slice(1)
      .map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(years).toEqual(["1", "5", "10", "12"]);
    expect(screen.queryByRole("heading", { name: "Growth rates used" })).toBeNull();
  });

  it("shows a single user-selected species' parameters", () => {
    render(<CarbonResults doc={USER_SPECIES} />);
    expect(screen.getByText("1,000 tCO₂e")).toBeInTheDocument();
    expect(screen.getByText("Exampleaceae")).toBeInTheDocument();
    expect(screen.getByText("0.62 g/cm³")).toBeInTheDocument();
    expect(screen.getByText(/120 tC\/ha × 44\/12 = 440 tCO₂e\/ha/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Species used" })).toBeInTheDocument();
    // Five years: years 1 and 5 marked, the rest behind the toggle.
    expect(screen.getByRole("button", { name: "Show every year" })).toBeInTheDocument();
  });

  it("renders an empty document without crashing", () => {
    const { container } = render(<CarbonResults doc={{}} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getByText("No carbon projection has been recorded for this analysis yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("survives malformed fields", () => {
    const bad = { carbon_seq_stats: { growth_model: "species_optimized", species_selections: "x", annual_records: [null, 3, { year: "1" }], cumulative: [] } };
    expect(() => render(<CarbonResults doc={bad as never} />)).not.toThrow();
  });

  it("shows no internal or admin-only data and no run controls", () => {
    const { container } = render(<CarbonResults doc={TIER1} />);
    const text = container.textContent ?? "";
    for (const hidden of ["task-internal-123", "chart.png", "Internal report text", "net_screen", "envelope_v1", "age_classes", "buffer"]) {
      expect(text).not.toContain(hidden);
    }
    expect(container.querySelector("img, input, select, form, [style]")).toBeNull();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Show every year"]);
  });
});
