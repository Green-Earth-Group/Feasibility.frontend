import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ProjectData } from "../data";
import { CarbonResults } from "./Carbon";
import { CarbonCompare } from "./CarbonCompare";
import { CARBON_ENDPOINT, CarbonRunForm } from "./CarbonRunForm";

vi.mock("chart.js", () => {
  class Chart {
    static register() {}
    destroy() {}
    update() {}
  }
  return { Chart, registerables: [] };
});

const records = [1, 5, 10].map((year) => ({ year, cum_low: year * 1000, cum_avg: year * 1500.5, cum_high: year * 2000, total_avg: 1500, avg_tCO2_per_ha: 4.12345, low_tCO2_per_ha: 3, high_tCO2_per_ha: 5 }));
const doc = {
  type: "CarbonSequestration",
  carbon_seq_stats: {
    growth_model: "chapman_richards",
    projection_years: 30,
    area_ha: 165.4,
    cumulative: { low_MtCO2e: 0.01, avg_MtCO2e: 0.0456789, high_MtCO2e: 0.08 },
    chapman_richards: { b_max: 120, k: 0.05, shape: 1.5 },
    ecosystem: { biome: "Test biome", eco_name: "Test ecoregion", realm: "Afrotropic" },
    annual_records: records,
  },
};
const project: ProjectData = { _id: "p1", project_name: "Test site", intro_report_md: "# r" };

describe("CarbonResults", () => {
  it("shows the headline figures, model label and projection table", async () => {
    render(<CarbonResults d={doc} project={project} admin />);
    expect(screen.getByText("Cumulative Projection (30-year)")).toBeInTheDocument();
    expect(screen.getByText("0.0457 MtCO₂e")).toBeInTheDocument();
    expect(screen.getByText("0.0100 MtCO₂e")).toBeInTheDocument();
    expect(screen.getByText("Chapman-Richards model")).toBeInTheDocument();
    expect(screen.getByText("165 ha")).toBeInTheDocument();
    expect(screen.getByText("Chapman-Richards Parameters")).toBeInTheDocument();
    expect(screen.getAllByText("Year 10")).toHaveLength(2);
    expect(screen.getAllByText("15,005")[0]).toBeInTheDocument();
    expect(screen.getAllByText("4.1235 tCO₂/ha")).toHaveLength(3);
    expect(screen.getByText("Test ecoregion")).toHaveStyle({ fontStyle: "italic" });
    const body = document.getElementById("carbonRecordsBody")!;
    expect(body).toHaveStyle({ display: "none" });
    await userEvent.click(screen.getByText(/Full Annual Records — 3 years/));
    expect(body).toHaveStyle({ display: "block" });
    expect(screen.getByText("Hide ▴")).toBeInTheDocument();
  });
  it("labels the Tier-1 rates card", () => {
    render(<CarbonResults d={{ type: "CarbonSequestration", carbon_seq_stats: { base_rate_tCO2e_ha: 4, rate_after_young_tCO2e_ha: 2, tier1_method: "age" } }} />);
    expect(screen.getByText("4 → 2")).toBeInTheDocument();
    expect(screen.getByText("IPCC Tier-1 age-class model")).toBeInTheDocument();
  });
});

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const studies = [
  { id: "s0", study_label: "IPCC baseline", status: "Completed", is_baseline: true, is_selected: true, area_ha: 165, stats: { annual_records: [{ year: 40, cum_avg: 2e6 }] } },
  { id: "s1", study_label: "CR study", status: "Completed", area_ha: 165, stats: { annual_records: [{ year: 40, cum_avg: 3e6 }] } },
];

describe("CarbonCompare", () => {
  it("selects a study for the report, and reverts with a message when the backend refuses", async () => {
    const fetcher = vi.fn(async (url: string) => (url.startsWith("/api/analysis/carbon-studies") ? json(200, { data: { studies } }) : json(500, { detail: "no" })));
    render(<CarbonCompare project={project} studies={[]} admin onClose={() => {}} fetcher={fetcher as unknown as typeof fetch} />);
    expect(await screen.findByText("+50%")).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith("/api/analysis/carbon-studies?project_id=p1", { headers: {} });
    await userEvent.click(screen.getByRole("button", { name: "Use in report" }));
    const call = fetcher.mock.calls.find(([u]) => u === "/api/analysis/carbon-study/select") as unknown as [string, RequestInit];
    expect(call[1]).toMatchObject({ method: "POST", body: JSON.stringify({ project_id: "p1", study_id: "s1" }) });
    expect(await screen.findByText("Could not update the report selection")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use in report" })).toBeInTheDocument();
  });
  it("marks the report out of date after a successful selection", async () => {
    const fetcher = vi.fn(async (url: string) => (url.startsWith("/api/analysis/carbon-studies") ? json(200, { data: { studies } }) : json(200, { ok: true })));
    render(<CarbonCompare project={project} studies={[]} onClose={() => {}} fetcher={fetcher as unknown as typeof fetch} />);
    await userEvent.click(await screen.findByRole("button", { name: "Use in report" }));
    expect(await screen.findByText("“CR study” selected for the report")).toBeInTheDocument();
    expect(screen.getByText("Report is out of date")).toBeInTheDocument();
  });
  it("shows the load failure, never sample data", async () => {
    const fetcher = vi.fn(async () => json(500, {}));
    render(<CarbonCompare project={project} studies={[]} onClose={() => {}} fetcher={fetcher as unknown as typeof fetch} />);
    expect(await screen.findByText("Unable to load studies. Please try again.")).toBeInTheDocument();
  });
});

describe("CarbonRunForm", () => {
  const withSpecies: ProjectData = {
    _id: "p1",
    analysis: [
      { type: "Eligibility", status: "Completed", result: { eligibility_stats: { eligible_area_ha: 100 } } },
      { type: "Species", status: "Completed", species_vcs_short_list: [{ species: "Acacia test", carbon_rankable: true, rank: 1, b_max: 30, k: 0.1 }, { species: "Unsure sp", carbon_rankable: false }] },
    ],
  };
  it("builds the payloadFn body for each model", async () => {
    let build: () => Record<string, unknown> = () => ({});
    render(<CarbonRunForm project={withSpecies} onPayload={(b) => { build = b; }} />);
    expect(CARBON_ENDPOINT).toBe("/api/analysis/add-carbon-sequestration");
    expect(build()).toEqual({ project_id: "p1", projection_years: 40, growth_model: "ipcc_tier1" });

    fireEvent.change(document.getElementById("rf_planting_area")!, { target: { value: "150" } });
    expect(screen.getByText(/exceeds eligible area \(100.00 ha\)/)).toBeInTheDocument();
    fireEvent.change(document.getElementById("rf_growth_model")!, { target: { value: "chapman_richards" } });
    expect(build()).toEqual({ project_id: "p1", projection_years: 40, growth_model: "chapman_richards", planting_area_ha: 150, chapman_richards: { b_max: 150, k: 0.05, shape: 1.5, intercept: 0 } });

    fireEvent.change(document.getElementById("rf_growth_model")!, { target: { value: "species_optimized" } });
    await userEvent.click(document.getElementById("so_chk_1")!);
    fireEvent.change(document.getElementById("so_area_1")!, { target: { value: "40" } });
    expect(screen.getByText("Unsure sp")).toBeInTheDocument();
    expect(build()).toMatchObject({ growth_model: "species_optimized", trees_per_ha: 400, stand_density_correction: 0.2, species_selections: [{ rank: 1, area_ha: 40, species: "Acacia test" }] });
  });
  it("adds a catalogue species and shows a search failure", async () => {
    let build: () => Record<string, unknown> = () => ({});
    const fetcher = vi.fn(async (url: string) => (url.includes("q=fail") ? json(500, { detail: "Catalog unavailable" }) : json(200, { data: [{ species_name: "Tectona test", common_name: "Teak" }] })));
    render(<CarbonRunForm project={{ _id: "p1" }} onPayload={(b) => { build = b; }} fetcher={fetcher as unknown as typeof fetch} />);
    fireEvent.change(document.getElementById("rf_growth_model")!, { target: { value: "user_selected_species" } });
    fireEvent.change(document.getElementById("rf_us_search")!, { target: { value: "tect" } });
    fireEvent.mouseDown(await screen.findByText("Tectona test"));
    expect(build()).toMatchObject({ growth_model: "user_selected_species", selected_species_name: "Tectona test" });
    fireEvent.change(document.getElementById("rf_us_area_0")!, { target: { value: "12" } });
    expect(build()).toMatchObject({ user_species_selections: [{ species_name: "Tectona test", area_ha: 12 }] });
    fireEvent.change(document.getElementById("rf_us_search")!, { target: { value: "fail" } });
    expect(await screen.findByText("Catalog unavailable")).toBeInTheDocument();
    await act(async () => {});
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  });
});
