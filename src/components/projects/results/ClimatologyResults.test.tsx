/**
 * The climatology results: seasonal averages, the rainfall and temperature bars and the year-by-year charts, from a
 * small made-up document; and an empty or odd document renders without throwing.
 */
import { render, screen, within } from "@testing-library/react";
import { ClimatologyResults } from "./ClimatologyResults";

const rain = (year: number, season: string, precipitation: number) => ({ year, season, season_label: `${year}_${season}`, precipitation, std_dev: 0 });
const heat = (year: number, season: string, temperature: number) => ({ year, season, season_label: `${year}_${season}`, temperature, std_dev: 0.5 });

const DOC = {
  type: "Climatology",
  status: "Completed",
  precipitation_stats: {
    stats: [rain(2010, "DJF", 300), rain(2011, "DJF", 400), rain(2010, "MAM", 120.4), rain(2011, "MAM", 80), rain(2010, "JJA", 2), rain(2011, "JJA", 4), rain(2010, "SON", 50), rain(2011, "SON", 70)],
  },
  temperature_stats: {
    stats: [heat(2010, "DJF", 24), heat(2011, "DJF", 25), heat(2010, "MAM", 22.5), heat(2011, "MAM", 23.5), heat(2010, "JJA", 18.04), heat(2011, "JJA", 18.04), heat(2010, "SON", 30), heat(2011, "SON", 31)],
  },
  temperature_report_md: "## Made-up narrative\n\nNot shown by this view.",
};

const section = (title: RegExp) => screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;

describe("ClimatologyResults", () => {
  it("shows the seasonal averages with plain season names and formatted values", () => {
    const { container } = render(<ClimatologyResults doc={DOC} />);
    expect(container.firstElementChild).toHaveClass("rs-results");

    const averages = section(/Average for each season \(2010–2011\)/);
    const terms = within(averages).getAllByRole("term").map((t) => t.textContent);
    expect(terms).toEqual(["Dec–Feb", "Mar–May", "Jun–Aug", "Sep–Nov"]);
    expect(within(averages).getByText("350 mm")).toBeInTheDocument();
    expect(within(averages).getByText("24.5°C average temperature")).toBeInTheDocument();
    expect(within(averages).getByText("100 mm")).toBeInTheDocument();
    expect(within(averages).getByText("3 mm")).toBeInTheDocument();
    expect(within(averages).getByText("18.0°C average temperature")).toBeInTheDocument();
    expect(within(averages).queryByText(/DJF|MAM|JJA|SON/)).not.toBeInTheDocument();
  });

  it("shows the rainfall and temperature bars and both year-by-year charts, in the old order", () => {
    render(<ClimatologyResults doc={DOC} />);
    const titles = screen.getAllByRole("heading").map((h) => h.textContent);
    expect(titles).toEqual([
      "Average for each season (2010–2011)",
      "Average rainfall by season",
      "Rainfall by season, year by year (2010–2011)",
      "Average temperature by season",
      "Temperature by season, year by year (2010–2011)",
    ]);

    const rainBars = section(/Average rainfall by season/);
    expect(within(rainBars).getByText("Sep–Nov")).toBeInTheDocument();
    expect(within(rainBars).getByText("60 mm")).toBeInTheDocument();
    const tempBars = section(/Average temperature by season/);
    expect(within(tempBars).getByText("30.5°C")).toBeInTheDocument();

    expect(screen.getByRole("img", { name: "Rainfall in each season, year by year" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Average temperature in each season, year by year" })).toBeInTheDocument();
    expect(within(section(/Rainfall by season, year by year/)).getByText("mm per season")).toBeInTheDocument();
  });

  it("does not render the markdown narrative the old pop-up never showed", () => {
    render(<ClimatologyResults doc={DOC} />);
    expect(screen.queryByText(/Made-up narrative/)).not.toBeInTheDocument();
  });

  it("renders an empty document without throwing", () => {
    const { container } = render(<ClimatologyResults doc={{}} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getByRole("heading", { name: "Average for each season" })).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText("No yearly rainfall figures in this analysis.")).toBeInTheDocument();
    expect(screen.getByText("No yearly temperature figures in this analysis.")).toBeInTheDocument();
  });

  it("skips odd rows and survives wrong types", () => {
    const odd = {
      precipitation_stats: { stats: [null, "x", { year: 2012, season: "XYZ", precipitation: 5 }, { year: 2012, season: "DJF", precipitation: "lots" }, { season: "DJF", precipitation: 9 }, rain(2012, "DJF", 210)] },
      temperature_stats: "not an object",
    };
    render(<ClimatologyResults doc={odd} />);
    const averages = section(/Average for each season \(2012\)/);
    expect(within(averages).getByText("210 mm")).toBeInTheDocument();
    expect(screen.getByText("No yearly temperature figures in this analysis.")).toBeInTheDocument();
  });

  it("has nothing admin-only and no run or retry controls", () => {
    render(<ClimatologyResults doc={DOC} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/admin|retry|run analysis|initiali[sz]e/i)).not.toBeInTheDocument();
  });
});
