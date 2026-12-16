/**
 * The topography results: height, steepness and direction, each as figures and a table. Every number below is made up.
 */
import { render, screen, within } from "@testing-library/react";
import { TopographyResults } from "./TopographyResults";

const DOC = {
  status: "Completed",
  type: "Topography",
  elevation_image_path: "uploads/synthetic/elevation.png",
  elevation_report_md: "## Synthetic elevation write-up",
  elevation_stats: {
    min_elevation_m: 1200,
    max_elevation_m: 1350,
    mean_elevation_m: 1264.6,
    std_dev_m: 22,
    classes: [
      { label: "Low (1200 - 1250 m)", area_ha: 120.4, pct: 60.2 },
      { label: "High (1250 - 1350 m)", area_ha: 79.6, pct: 39.8 },
    ],
    area_basis: { area_method: "synthetic_method_v9" },
  },
  slope_stats: {
    stats: { slope_min: 0, slope_mean: 4.25, slope_max: 21.87 },
    class_distribution: [
      { label: "Flat to gentle", range: "0-5", area_ha: 150, percent: 75 },
      { label: "Moderate", range: "5-15", area_ha: 50, percent: 25 },
    ],
    verdict: "Good",
  },
  aspect_stats: {
    classes: [
      { label: "North", color: "#123456", area_ha: 30, pct: 15 },
      { label: "South", color: "#654321", area_ha: 20, pct: 10 },
    ],
    dominant_direction: "North",
    dominant_pct: 15,
    north_facing_pct: 40.5,
    south_facing_pct: 30,
    west_facing_pct: 29.5,
    east_facing_pct: 30,
  },
};

function section(title: string) {
  return screen.getByRole("heading", { name: title, level: 3 }).closest("section")!;
}

describe("TopographyResults", () => {
  it("shows the sections in the old order with formatted figures", () => {
    const { container } = render(<TopographyResults doc={DOC} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Height above sea level",
      "How the land is spread by height",
      "How steep the land is",
      "How the land is spread by steepness",
      "Which way the slopes face",
      "How the land is spread by direction",
    ]);

    const height = within(section("Height above sea level"));
    expect(height.getByText("1,200 m")).toBeInTheDocument();
    expect(height.getByText("1,265 m")).toBeInTheDocument();
    expect(height.getByText("1,350 m")).toBeInTheDocument();
    expect(height.getByText("± 22 m")).toBeInTheDocument();

    const heightTable = within(section("How the land is spread by height"));
    expect(heightTable.getByRole("cell", { name: "Low (1200 - 1250 m)" })).toBeInTheDocument();
    expect(heightTable.getByRole("cell", { name: "120 ha" })).toBeInTheDocument();
    expect(heightTable.getByRole("cell", { name: "60.2%" })).toBeInTheDocument();

    const slope = within(section("How steep the land is"));
    expect(slope.getByText("0.0°")).toBeInTheDocument();
    expect(slope.getByText("4.3°")).toBeInTheDocument();
    expect(slope.getByText("21.9°")).toBeInTheDocument();
    expect(slope.getByText("Good")).toBeInTheDocument();

    const slopeTable = within(section("How the land is spread by steepness"));
    expect(slopeTable.getByRole("cell", { name: "5–15°" })).toBeInTheDocument();
    expect(slopeTable.getByRole("cell", { name: "75.0%" })).toBeInTheDocument();

    const aspect = within(section("Which way the slopes face"));
    expect(aspect.getByText("15.0% of the area")).toBeInTheDocument();
    expect(aspect.getByText("40.5%")).toBeInTheDocument();
    expect(aspect.getByText("29.5%")).toBeInTheDocument();

    const aspectTable = within(section("How the land is spread by direction"));
    expect(aspectTable.getAllByRole("row")).toHaveLength(3);
    expect(aspectTable.getByRole("cell", { name: "30 ha" })).toBeInTheDocument();
  });

  it("shows nothing the client should not see, and no inline styles", () => {
    const { container } = render(<TopographyResults doc={DOC} />);
    const text = container.textContent ?? "";
    for (const hidden of ["synthetic_method_v9", "uploads/synthetic", "Synthetic elevation write-up", "#123456"]) {
      expect(text).not.toContain(hidden);
    }
    expect(container.querySelector("[style], style, button, input, form")).toBeNull();
  });

  it("renders an empty or odd document without crashing", () => {
    const { container, unmount } = render(<TopographyResults doc={{}} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("No direction data in this result.")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(5);
    unmount();

    render(
      <TopographyResults
        doc={{ elevation_stats: { classes: [null, { label: 7 }] }, slope_stats: { stats: "x", class_distribution: "y" }, aspect_stats: { classes: [{}], dominant_pct: "lots" } }}
      />,
    );
    expect(screen.getAllByRole("table")).toHaveLength(2);
  });
});
