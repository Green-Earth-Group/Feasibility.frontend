import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("chart.js", () => {
  class Chart {
    static register = vi.fn();
    destroy = vi.fn();
    update = vi.fn();
  }
  return { Chart, registerables: [] };
});

import type { AnalysisDoc } from "../data";
import { ComparablesResults, safeUrl } from "./Comparables";
import { SpeciesResults } from "./Species";

const speciesDoc = {
  type: "Species",
  species_vcs_short_list: [
    { rank: 1, species: "Exempla alba var", standing_tC_ha: 120.44, b_max: 150, agb_t_ha: 200, bgb_t_ha: 40, wood_density: 0.65, dbh_average_cm: 30, dbh_source: "feldpausch_fallback", data_level: "full", growth_rate_class: "fast", growth_rate_confidence: "explicit", k: 0.1, k_source: "growth_rate_explicit", gbif_occurrences: 1234 },
    { rank: 2, species: "Exempla rubra", standing_tC_ha: 79.56, wood_density: 0.5, dbh_source: "llm_knowledge", anomaly_flag: true, anomaly_note: "Height looks too low" },
  ],
  species: [{ species: "Exempla alba" }, { species: "Exempla rubra" }, { species: "Exempla nigra" }],
};

const project = {
  _id: "p1",
  comparables_visible: true,
  comparables_client_visible: false,
  analysis: [] as AnalysisDoc[],
};

const cmpDoc = {
  type: "Comparables",
  status: "Completed",
  result: {
    outcome: "ok",
    computed_at: "2026-01-01T00:00:00Z",
    query: { site_country_iso3: "XYZ", categories: { primary: ["ARR"] }, thresholds: { min_similarity: 0.7, climate_only_min_similarity: 0.8 } },
    disclosure: { n_listed: 2, n_same_country: 1, n_same_realm: 2, n_in_aggregates: 2 },
    comparables: [
      { rank: 1, name: "Example Restoration One", public_url: "https://registry.verra.org/app/projectDetail/VCS/1", similarity: 0.725, distance_km: 12.4, nb_category: "ARR", country_iso3: "XYZ" },
      { rank: 2, name: "<b>Sample Forest</b>", public_url: "https://evil.example.com/x", similarity: 0.71, nb_category: "REDD", category_match: "related" },
    ],
    aggregates: { carbon: { state: "ok", pooled: 0.82, states: { compared: 3 }, delivery_ratio: { n: 3, median: 0.8, min: 0.5, max: 1.1 } } },
    site: { earth_engine: { eecu_s: 12.34 } },
    diagnostics: {},
  },
  comparables_view: { computed_for: "2026-01-01T00:00:00Z", shortlist: [{ species: "Exempla alba var", status: "found", text: "In 3 of 5 lists" }], also_planted: [{ species_name: "Exempla viridis", n_projects: 2, of: 5 }] },
};

describe("SpeciesResults", () => {
  it("shows the overview figures, anomalies and toggles the pool", () => {
    render(<SpeciesResults d={speciesDoc} admin={false} />);
    expect(screen.getAllByText("Exempla alba var").length).toBeGreaterThan(0);
    expect(screen.getByText("Rank #1 · 120.4 tC/ha")).toBeInTheDocument();
    expect(screen.getByText("100.0")).toBeInTheDocument(); // avg of 120.44 and 79.56
    expect(screen.getByText("Shortlist — 2 Species")).toBeInTheDocument();
    expect(screen.getByText(/1 species with anomalous DBH/)).toBeInTheDocument();
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.queryByText("In 3 of 5 lists")).toBeNull();
    const body = document.getElementById("speciesPoolBody")!;
    expect(body.style.display).toBe("none");
    fireEvent.click(screen.getByText(/Full GBIF Species Pool — 3 species/));
    expect(body.style.display).toBe("block");
    expect(screen.getByText("Hide ▴")).toBeInTheDocument();
  });

  it("shows the Similar Projects hooks only when comparables are visible", () => {
    render(<SpeciesResults d={speciesDoc} project={{ ...project, analysis: [cmpDoc] }} />);
    expect(screen.getByText("In 3 of 5 lists")).toHaveClass("cmp-badge--found");
    expect(screen.getByText("Exempla viridis")).toBeInTheDocument();
  });
});

describe("ComparablesResults", () => {
  it("renders key figures, escapes names and only links allowed registries", () => {
    render(<ComparablesResults d={cmpDoc} project={project} admin={false} />);
    expect(screen.getByText("Evidence found")).toBeInTheDocument();
    expect(screen.getByText("72%")).toBeInTheDocument(); // 0.725 → 72 (ties to even, as the report)
    expect(screen.getByText("12 km")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Example Restoration One/ })).toHaveAttribute("href", "https://registry.verra.org/app/projectDetail/VCS/1");
    expect(screen.getByText("<b>Sample Forest</b>")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Sample Forest/ })).toBeNull();
    expect(screen.getByText(/82% of projected credits issued, pooled/)).toBeInTheDocument();
    expect(screen.queryByText("Admin preview.")).toBeNull();
    expect(screen.queryByText("Admin diagnostics")).toBeNull();
  });

  it("shows the admin preview and diagnostics to admins, and toggles visibility via the API", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: {} }) });
    vi.spyOn(window, "prompt").mockReturnValue("A test note for the history");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ComparablesResults d={cmpDoc} project={{ ...project }} admin fetcher={fetcher as unknown as typeof fetch} />);
    expect(screen.getByText("Admin diagnostics")).toBeInTheDocument();
    expect(screen.getByText("Earth Engine: 12.3 EECU-s")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Show to this client/ }));
    await waitFor(() => expect(screen.getByText("Saved. The client's report PDF is being re-rendered.")).toBeInTheDocument());
    expect(fetcher).toHaveBeenCalledWith("/api/admin/comparables/visibility/projects/p1", expect.objectContaining({ method: "PUT" }));
    expect(screen.getByRole("button", { name: /Show to this client/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the server error on failure, without changing the state", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, json: async () => ({ detail: "Not allowed" }) });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ComparablesResults d={cmpDoc} project={{ ...project }} admin fetcher={fetcher as unknown as typeof fetch} />);
    fireEvent.click(screen.getByRole("button", { name: "Re-run analysis" }));
    await waitFor(() => expect(screen.getByText("Not allowed")).toBeInTheDocument());
    expect(fetcher).toHaveBeenCalledWith("/api/analysis/add-comparables", expect.objectContaining({ method: "POST" }));
  });

  it("safeUrl refuses other hosts, http and ports", () => {
    expect(safeUrl("http://registry.verra.org/x")).toBeNull();
    expect(safeUrl("https://registry.verra.org:444/x")).toBeNull();
    expect(safeUrl("https://example.com/")).toBeNull();
  });
});
