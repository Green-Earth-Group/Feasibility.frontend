/**
 * The land use / land cover results: the latest year's cover, the trend chart, the change table and the year picker,
 * from a small made-up document; and an empty or odd document renders without throwing.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LulcResults } from "./LulcResults";

const cls = (label: string, area_ha: number, pct: number) => ({ label, color: "#000000", area_ha, pct });

const Y1 = [cls("Trees", 60, 60), cls("Crops", 30, 30), cls("Water", 10, 10)];
const Y2 = [cls("Trees", 55.5, 55.5), cls("Crops", 34.5, 34.5), cls("Water", 10, 10)];
const Y3 = [cls("Trees", 50.25, 50.25), cls("Crops", 38.75, 38.75), cls("Water", 8, 8), cls("Mystery Land", 3, 3)];

const DOC = {
  type: "LULC",
  status: "Completed",
  result: {
    lulc_stats: { year: 2022, total_area_ha: 1234.4, classes: Y3, dominant_class: cls("Trees", 50.25, 50.25) },
    lulc_time_series: {
      years: [2020, 2021, 2022],
      series: { "2021": { year: 2021, classes: Y2 }, "2020": { year: 2020, classes: Y1 }, "2022": { year: 2022, classes: Y3 } },
      change: {
        Water: { start_ha: 10, end_ha: 8, change_ha: -2, change_pct: -20, direction: "loss" },
        Trees: { start_ha: 60, end_ha: 50.25, change_ha: -9.75, change_pct: -16.25, direction: "loss" },
        Crops: { start_ha: 30, end_ha: 38.75, change_ha: 8.75, change_pct: 1291.67, direction: "gain" },
      },
    },
  },
  lulc_report_md: "## Made-up narrative\n\nNot shown by this view.",
};

const section = (title: RegExp) => screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;

describe("LulcResults", () => {
  it("shows the sections in the old order with plain titles", () => {
    const { container } = render(<LulcResults doc={DOC} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      "Land cover in 2022",
      "How land cover has changed, 2020–2022",
      "Change in land cover, 2020 to 2022",
      "Land cover year by year",
    ]);
  });

  it("shows the latest year's figures and a bar per land-cover type", () => {
    render(<LulcResults doc={DOC} />);
    const cover = section(/Land cover in 2022/);
    expect(within(cover).getByText("Main land cover").nextElementSibling).toHaveTextContent("Trees");
    expect(within(cover).getByText("50.3% of the area")).toBeInTheDocument();
    expect(within(cover).getByText("1,234 ha")).toBeInTheDocument();
    expect(within(cover).getByText("Land-cover types").nextElementSibling).toHaveTextContent("4");
    const bars = within(cover).getAllByRole("listitem");
    expect(bars).toHaveLength(4);
    expect(bars[1]).toHaveTextContent("Crops");
    expect(bars[1]).toHaveTextContent("38.8%");
    expect(bars[1]).toHaveTextContent("39 ha");
    // Known types get their own colour; an unknown one borrows a shared tone.
    expect(bars[0].querySelector(".rs-fill")).toHaveClass("is-lulc-trees");
    expect(bars[3].querySelector(".rs-fill")).toHaveClass("is-teal");
  });

  it("draws the trend chart with one line per type", () => {
    render(<LulcResults doc={DOC} />);
    const trend = section(/How land cover has changed/);
    expect(within(trend).getByRole("img", { name: /each land-cover type, year by year/ })).toBeInTheDocument();
    expect(trend.querySelectorAll("path.rs-line")).toHaveLength(4);
    expect(within(trend).getByText("% of the area")).toBeInTheDocument();
  });

  it("lists the change, largest first, with signs and directions", () => {
    render(<LulcResults doc={DOC} />);
    const table = within(section(/Change in land cover/)).getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Land cover", "2020 (ha)", "2022 (ha)", "Change (ha)", "Change (%)", "Direction"]);
    const rows = within(table).getAllByRole("row").slice(1) as HTMLTableRowElement[];
    expect(rows.map((r) => r.cells[0].textContent)).toEqual(["Trees", "Crops", "Water"]);
    expect(rows[0]).toHaveTextContent("−9.8 ha");
    expect(rows[0]).toHaveTextContent("−16.3%");
    expect(rows[0]).toHaveTextContent("↓ Loss");
    expect(rows[1]).toHaveTextContent("+8.8 ha");
    expect(rows[1]).toHaveTextContent("+1,291.7%");
    expect(rows[1]).toHaveTextContent("↑ Gain");
  });

  it("shows the latest year's breakdown first and switches year", async () => {
    render(<LulcResults doc={DOC} />);
    const years = section(/Land cover year by year/);
    const latest = within(years).getByRole("button", { name: "2022" });
    expect(within(years).getAllByRole("button").map((b) => b.textContent)).toEqual(["2020", "2021", "2022"]);
    expect(latest).toHaveAttribute("aria-pressed", "true");
    expect(within(years).getByText("50.25%")).toBeInTheDocument();

    await userEvent.click(within(years).getByRole("button", { name: "2020" }));
    expect(within(years).getByRole("button", { name: "2020" })).toHaveAttribute("aria-pressed", "true");
    expect(latest).toHaveAttribute("aria-pressed", "false");
    expect(within(years).getByText("60.00%")).toBeInTheDocument();
    expect(within(years).queryByText("Mystery Land")).not.toBeInTheDocument();
  });

  it("renders an empty document without throwing", () => {
    const { container } = render(<LulcResults doc={{}} />);
    expect(container.firstElementChild).toHaveClass("rs-results");
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(["Land cover"]);
    expect(screen.getByText("No land-cover figures in this analysis.")).toBeInTheDocument();
    expect(screen.getByText("Total area").nextElementSibling).toHaveTextContent("—");
  });

  it("survives odd values", () => {
    const odd = {
      result: {
        lulc_stats: { year: "n/a", classes: [null, { label: "" }, { label: "Water", pct: "ten" }], dominant_class: "Trees" },
        lulc_time_series: { series: { "2021": null, "2020": { classes: "none" } }, change: { Water: { change_ha: null }, Bare: "x" } },
      },
    };
    render(<LulcResults doc={odd} />);
    expect(screen.getByRole("heading", { name: "Land cover" })).toBeInTheDocument();
    expect(screen.getByText("No figures for 2021.")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("has no narrative, nothing admin-only and no run or retry controls", () => {
    render(<LulcResults doc={DOC} />);
    expect(screen.queryByText(/Made-up narrative/)).not.toBeInTheDocument();
    expect(screen.queryByText(/admin|retry|run analysis|initiali[sz]e|start year|end year/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button").every((b) => /^\d{4}$/.test(b.textContent ?? ""))).toBe(true);
  });
});
