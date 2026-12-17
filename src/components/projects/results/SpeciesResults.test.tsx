/**
 * The species results in the project page's detail panel. Synthetic fixture: made-up figures and generic species
 * names ("Species alpha"…), no real project data.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpeciesResults } from "./SpeciesResults";

type Row = Record<string, unknown>;

function row(i: number, extra: Row = {}): Row {
  return {
    species: `Genus${i} species${i}`,
    rank: i,
    standing_tC_ha: 50 - i,
    b_max: 80 - i,
    agb_t_ha: 20,
    bgb_t_ha: 5,
    wood_density: 0.6 + i / 100,
    dbh_average_cm: 20 + i,
    dbh_conservative_cm: 15,
    dbh_optimistic_cm: 30,
    height_average_m: 12,
    height_conservative_m: 9,
    height_optimistic_m: 15,
    growth_rate_class: "medium",
    growth_rate_confidence: "inferred",
    k: 0.05,
    k_source: "wood_density_proxy",
    gbif_occurrences: 1000 + i,
    data_level: "full",
    dbh_source: "text_quote",
    carbon_rankable: true,
    candidate_origin: { review: "pending-internal", project_keys: ["registry:internal-key"] },
    ...extra,
  };
}

const LIST: Row[] = [
  row(1, { species: "Species alpha", standing_tC_ha: 42.25, b_max: 70.04, wood_density: 0.8123, gbif_occurrences: 12345, growth_rate_class: "fast", growth_rate_confidence: "explicit", screen: { category: "suitable", verify: [] } }),
  row(0, { species: "Species beta", rank: null, standing_tC_ha: null, b_max: null, carbon_rankable: false, data_level: "none", dbh_average_cm: null, screen: { category: "potentially_suitable", verify: ["dry_season"] } }),
  row(2, { species: "Species gamma", anomaly_flag: true, anomaly_note: "Diameter is large for the height", dbh_source: "feldpausch_fallback" }),
  row(3, { dbh_source: "llm_knowledge" }),
  ...[4, 5, 6, 7, 8, 9, 10, 11].map((i) => row(i)),
];

const DOC = {
  type: "Species",
  task_id: "task-internal-0002",
  species_report_md: "## Internal report text",
  species_candidates: { mode: "internal-seeded-mode" },
  species_vcs_short_list: LIST,
  species: [
    { species: "Pool species one", wood_density: 0.55, dbh_average_cm: 18.25, height_average_m: 11, gbif_occurrences: 2500 },
    { species: "Pool species two" },
  ],
  species_method: { screen: "suitability_v1" },
  site_climate: { rainfall_mm: 1234, dry_months: 4, mat_c: 22.46 },
  species_screened_out: [
    {
      species: "Species delta",
      criteria: [
        { criterion: "rainfall", status: "fail", site: { rainfall_mm: 1234 }, species: { min_mm: 1500 }, source: { kind: "limits" } },
        { criterion: "temperature", status: "pass" },
      ],
    },
  ],
};

describe("SpeciesResults", () => {
  it("shows every section of the old modal, in order", () => {
    render(<SpeciesResults doc={DOC} />);
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "Overview",
      "Check before relying on these figures",
      "Carbon each species could store",
      "Wood density",
      "Shortlisted species (12)",
      "Suitability check",
      "All species found in GBIF (2)",
    ]);
  });

  it("formats the overview from the species with a carbon rank", () => {
    const { container } = render(<SpeciesResults doc={DOC} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getByText("Rank 1 · 42.3 t C/ha")).toBeInTheDocument();
    // Average of the 11 rows with a carbon value: 42.25 and 48 down to 39.
    const avg = (42.25 + [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].reduce((a, i) => a + 50 - i, 0)) / 11;
    expect(screen.getByText(`${avg.toFixed(1)} t C/ha`)).toBeInTheDocument();
    expect(screen.getByText("Species, 11 with a carbon rank")).toBeInTheDocument();
    expect(screen.getByText("Diameter from height").parentElement).toHaveTextContent("1");
    expect(screen.getByText("Diameter estimated").parentElement).toHaveTextContent("1");
    expect(screen.getByText("Diameter is large for the height", { exact: false })).toBeInTheDocument();
  });

  it("draws both bar charts", () => {
    render(<SpeciesResults doc={DOC} />);
    const carbon = screen.getByRole("list", { name: "Standing carbon per shortlisted species" });
    expect(within(carbon).getByText("42.3 · max 70.0")).toBeInTheDocument();
    expect(within(carbon).getByText("no figure")).toBeInTheDocument();
    expect(screen.getAllByText("0.812").length).toBeGreaterThan(0);
  });

  it("shows the first 10 shortlisted species, then all on request", async () => {
    render(<SpeciesResults doc={DOC} />);
    const table = () => screen.getByRole("table", { name: "Shortlisted species" });
    expect(within(table()).getAllByRole("row")).toHaveLength(11);
    const first = within(table()).getAllByRole("row")[1];
    expect(within(first).getByText("Species alpha")).toBeInTheDocument();
    expect(within(first).getByText("42.3")).toBeInTheDocument();
    expect(within(first).getByText("12,345")).toBeInTheDocument();
    expect(within(first).getByText("Fast")).toBeInTheDocument();
    expect(within(first).getByText("Suitable")).toBeInTheDocument();
    const second = within(table()).getAllByRole("row")[2];
    expect(within(second).getByText("Needs checking")).toBeInTheDocument();
    expect(within(second).getByText("No data")).toBeInTheDocument();
    expect(within(second).getByText("Potentially suitable").parentElement).toHaveAttribute("title", "Potentially suitable: check dry season");

    await userEvent.click(screen.getByRole("button", { name: "Show all 12 species" }));
    expect(within(table()).getAllByRole("row")).toHaveLength(13);
    expect(screen.getByRole("button", { name: "Show the first 10 only" })).toHaveAttribute("aria-expanded", "true");
  });

  it("marks a species without climate data as not assessed, never as potentially suitable", () => {
    const doc = { ...DOC, species_vcs_short_list: [row(1, { species: "Species delta", screen: { category: "insufficient_data", verify: [] } })] };
    render(<SpeciesResults doc={doc} />);
    const table = screen.getByRole("table", { name: "Shortlisted species" });
    expect(within(table).getByText("Not assessed: no climate data")).toBeInTheDocument();
    expect(within(table).queryByText("Potentially suitable")).not.toBeInTheDocument();
  });

  it("explains what was ruled out and opens the full species list", async () => {
    render(<SpeciesResults doc={DOC} />);
    expect(screen.getByText("The site: rainfall 1,234 mm a year · 4 dry months · average temperature 22.5 °C.")).toBeInTheDocument();
    expect(screen.getByText("rainfall 1,234 mm is below its 1,500 mm minimum", { exact: false })).toBeInTheDocument();

    expect(screen.queryByRole("table", { name: "All species found in GBIF" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Show all 2 species" }));
    const pool = screen.getByRole("table", { name: "All species found in GBIF" });
    const rows = within(pool).getAllByRole("row");
    expect(within(rows[1]).getByText("Pool species one")).toBeInTheDocument();
    expect(within(rows[1]).getByText("18.3 cm")).toBeInTheDocument();
    expect(within(rows[1]).getByText("2,500")).toBeInTheDocument();
    expect(within(rows[2]).getAllByText("—").length).toBe(4);
  });

  it("shows nothing internal, no search or run controls and no inline styles", () => {
    const { container } = render(<SpeciesResults doc={DOC} />);
    const text = container.textContent ?? "";
    for (const internal of ["task-internal-0002", "Internal report text", "internal-seeded-mode", "pending-internal", "registry:internal-key"]) {
      expect(text).not.toContain(internal);
    }
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /run|retry|search/i })).toBeNull();
    expect(container.querySelector("[style]")).toBeNull();
  });

  it("renders an empty or odd document without crashing", () => {
    const { container } = render(<SpeciesResults doc={{}} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getByText("No species with a carbon rank")).toBeInTheDocument();
    expect(screen.queryByText("Suitability check")).toBeNull();
    expect(screen.getByText("No species were found.")).toBeInTheDocument();

    const odd = {
      species_vcs_short_list: [null, 3, { species: 5, standing_tC_ha: "7.5", screen: "x", criteria: {} }],
      species: "none",
      species_method: { screen: true },
      species_screened_out: [{ criteria: [{ criterion: "temperature", status: "fail" }] }],
      site_climate: null,
    };
    render(<SpeciesResults doc={odd} />);
    expect(screen.getByText("The site: climate not available.")).toBeInTheDocument();
    expect(screen.getAllByText("7.5").length).toBeGreaterThan(0);
  });
});
