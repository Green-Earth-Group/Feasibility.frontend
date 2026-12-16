/**
 * The soil results in the project page's detail panel. Synthetic fixture: made-up figures only.
 */
import { render, screen, within } from "@testing-library/react";
import { SoilResults } from "./SoilResults";

const DOC = {
  type: "Soil",
  status: "Completed",
  task_id: "task-internal-0001",
  soil_carbon_image_path: "uploads/internal/soc.png",
  soil_report_md: "## Internal report text",
  soil_carbon_stats: {
    data_source: "Example soil carbon map",
    mean_soc_g_kg: 12.34,
    median_soc_g_kg: 11,
    min_soc_g_kg: 5,
    max_soc_g_kg: 25,
    std_dev_g_kg: 3.21,
    p10_g_kg: 6,
    p25_g_kg: 8,
    p75_g_kg: 15,
    p90_g_kg: 20,
    assumed_bulk_density_g_cm3: 1.3,
    assumed_depth_m: 0.3,
    carbon_stock_mean_mg_ha: 48.12,
    co2e_mean_mg_ha: 176.6,
    class_distribution: [
      { label: "Low", min_ppm: 5, max_ppm: 10, area_ha: 1200.4, pct: 60.123 },
      { label: "Moderate", min_ppm: 10, max_ppm: null, area_ha: 800, pct: 39.877 },
    ],
    dominant_class: { label: "Low", pct: 60.123 },
    area_basis: { area_method: "internal_method_v9" },
  },
  soil_texture_stats: {
    total_area_ha: 2000.4,
    data_source: "Example texture map",
    classes: [
      { label: "Loam", color: "#123456", area_ha: 1500, pct: 75 },
      { label: "Clay", color: "#654321", area_ha: 500.4, pct: 25 },
    ],
    dominant_class: { label: "Loam", pct: 75 },
    class_legend: "internal_legend_catalogue",
  },
};

describe("SoilResults", () => {
  it("shows every section of the old modal, in order", () => {
    render(<SoilResults doc={DOC} />);
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "Soil organic carbon",
      "How soil carbon varies across the site",
      "Soil carbon classes",
      "Share of each soil carbon class",
      "Soil texture",
      "Share of each soil texture",
      "Where the data come from",
      "Assumptions behind the carbon stock",
    ]);
  });

  it("formats the carbon figures", () => {
    const { container } = render(<SoilResults doc={DOC} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getAllByText("12.3 g/kg").length).toBeGreaterThan(0);
    expect(screen.getByText("Median 11.0 g/kg")).toBeInTheDocument();
    expect(screen.getByText("48.1 t C/ha")).toBeInTheDocument();
    expect(screen.getByText("176.6 t CO₂e/ha")).toBeInTheDocument();
    expect(screen.getByText("5.0–25.0 g/kg")).toBeInTheDocument();
    expect(screen.getByText("± 3.2 g/kg")).toBeInTheDocument();
    expect(screen.getByText("60.1% of the area")).toBeInTheDocument();
    expect(screen.getByText("20.0 g/kg")).toBeInTheDocument();
    expect(screen.getByText("1.30 g/cm³")).toBeInTheDocument();
    expect(screen.getByText("30 cm")).toBeInTheDocument();
  });

  it("lists the carbon classes with ranges, areas and shares", () => {
    render(<SoilResults doc={DOC} />);
    const table = screen.getByRole("table", { name: "Soil carbon classes" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByText("Low")).toBeInTheDocument();
    expect(within(rows[1]).getByText("5–10 g/kg")).toBeInTheDocument();
    expect(within(rows[1]).getByText("1,200 ha")).toBeInTheDocument();
    expect(within(rows[1]).getByText("60.12%")).toBeInTheDocument();
    expect(within(rows[2]).getByText("10 g/kg and above")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Share of the site in each soil carbon class" })).toBeInTheDocument();
  });

  it("shows the texture classes and sources", () => {
    render(<SoilResults doc={DOC} />);
    expect(screen.getByText("75.00% · 1,500 ha")).toBeInTheDocument();
    expect(screen.getByText("2,000 ha")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Share of the site in each soil texture class" })).toBeInTheDocument();
    expect(screen.getByText("Example soil carbon map")).toBeInTheDocument();
    expect(screen.getByText("Example texture map")).toBeInTheDocument();
  });

  it("shows nothing internal and no inline styles", () => {
    const { container } = render(<SoilResults doc={DOC} />);
    const text = container.textContent ?? "";
    for (const internal of ["task-internal-0001", "uploads/internal", "Internal report text", "internal_method_v9", "internal_legend_catalogue", "#123456"]) {
      expect(text).not.toContain(internal);
    }
    expect(container.querySelector("[style]")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("renders an empty or odd document without crashing", () => {
    const { container } = render(<SoilResults doc={{}} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getAllByText("No soil carbon classes were recorded.").length).toBe(2);
    expect(screen.getByText("No data sources were recorded.")).toBeInTheDocument();

    const odd = {
      soil_carbon_stats: { mean_soc_g_kg: "n/a", class_distribution: [null, 4, { label: 7, pct: "x" }], dominant_class: "Low" },
      soil_texture_stats: { classes: "none", dominant_class: [] },
    };
    render(<SoilResults doc={odd} />);
    expect(screen.getAllByText("Unnamed class").length).toBeGreaterThan(0);
  });
});
