"use client";

import type { ChartConfiguration } from "chart.js";
import { useMemo, useState } from "react";
import type { AnalysisDoc } from "../data";
import { fmtHa, list, obj } from "../format";
import { ChartBox, GRID, TICK } from "./ChartBox";
import { Bar, Grid, Section, Stat, Table } from "./common";

type Rec = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const swatch = (color: string, size: number) => ({ width: size, height: size, borderRadius: 2, background: color, display: "inline-block", flexShrink: 0 });

function ClassBar({ c, dp, small }: { c: Rec; dp: number; small?: boolean }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: small ? "0.81rem" : "0.82rem", marginBottom: small ? 3 : 4 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <span style={swatch(c.color, small ? 9 : 10)} />
          {c.label}
        </span>
        <span>
          <strong>{(c.pct || 0).toFixed(dp)}%</strong>{" "}
          <span style={{ color: "var(--text-muted)", fontSize: small ? "0.75rem" : "0.76rem", marginLeft: 4 }}>{fmtHa(c.area_ha)}</span>
        </span>
      </div>
      <Bar pct={c.pct || 0} color={c.color} />
    </div>
  );
}

function YearBreakdown({ yearData }: { yearData?: Rec }) {
  if (!yearData) return <p style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>No data</p>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {list<Rec>(yearData.classes).map((c, i) => <ClassBar key={i} c={c} dp={2} small />)}
    </div>
  );
}

function trendConfig(series: Rec): ChartConfiguration | null {
  const years = Object.keys(series).sort();
  if (!years.length) return null;
  const classMap: Record<string, string> = {};
  years.forEach((yr) => list<Rec>(series[yr]?.classes).forEach((c) => { if (!classMap[c.label]) classMap[c.label] = c.color; }));
  const datasets = Object.entries(classMap).map(([label, color]) => ({
    label,
    data: years.map((yr) => {
      const cls = list<Rec>(series[yr]?.classes).find((c) => c.label === label);
      return cls ? parseFloat(cls.pct.toFixed(2)) : 0;
    }),
    borderColor: color,
    backgroundColor: `${color}33`,
    borderWidth: 2,
    pointRadius: 3,
    pointHoverRadius: 5,
    tension: 0.3,
    fill: false,
  }));
  return {
    type: "line",
    data: { labels: years, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { color: TICK, font: { size: 10 }, boxWidth: 12, padding: 12 } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(1)}%` } },
      },
      scales: {
        x: { ticks: { color: TICK, font: { size: 10 } }, grid: { color: GRID } },
        y: { min: 0, max: 100, ticks: { color: TICK, font: { size: 10 }, callback: (v) => `${v}%` }, grid: { color: GRID } },
      },
    },
  };
}

/** Land use / land cover results (static/js/project_detail_lulc_result.js buildHTML + renderCharts). */
export function LulcResults({ d }: { d: AnalysisDoc }) {
  const r = obj(d.result);
  const stats = obj(r.lulc_stats);
  const classes = list<Rec>(stats.classes);
  const ts = obj(r.lulc_time_series);
  const change = obj(ts.change);
  const series = obj(ts.series);
  const seriesYears = Object.keys(series).sort();
  const latestYear = seriesYears[seriesYears.length - 1];
  const firstYear = seriesYears[0];
  const [year, setYear] = useState<string | undefined>(undefined);
  const shown = year ?? latestYear;
  const trend = useMemo(() => trendConfig(series), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const dom = stats.dominant_class;
  const tone = (c: Rec) => (c.direction === "gain" ? "#1a9653" : "#c0392b");
  return (
    <>
      <Section title={`Land Cover ${stats.year || ""}`}>
        <Grid style={{ marginBottom: "1rem" }}>
          <Stat label="Dominant Class" value={dom?.label || "—"} valueStyle={{ color: dom?.color || "inherit" }} sub={`${dom?.pct?.toFixed(1) || "—"}% of area`} />
          <Stat label="Total Area" value={fmtHa(stats.total_area_ha)} />
          <Stat label="Classes" value={classes.length} sub="land cover types" />
        </Grid>
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          {classes.map((c, i) => <ClassBar key={i} c={c} dp={1} />)}
        </div>
      </Section>
      {seriesYears.length > 1 && (
        <Section title={`Land Cover Trend ${firstYear}–${latestYear}`}>
          <ChartBox id="lulcTrendChart" config={trend} height={240} label="Stacked area chart of land cover change over time" />
        </Section>
      )}
      {Object.keys(change).length > 0 && (
        <Section title={`Land Use Change (${firstYear} → ${latestYear})`}>
          <Table head={["Class", "Start (ha)", "End (ha)", "Change (ha)", "Change (%)", "Direction"]}>
            {Object.entries(change)
              .sort((a, b) => Math.abs(b[1].change_ha) - Math.abs(a[1].change_ha))
              .map(([label, c]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{fmtHa(c.start_ha)}</td>
                  <td>{fmtHa(c.end_ha)}</td>
                  <td><strong style={{ color: tone(c) }}>{`${c.change_ha > 0 ? "+" : ""}${c.change_ha.toLocaleString(undefined, { maximumFractionDigits: 0 })} ha`}</strong></td>
                  <td><span style={{ color: tone(c), fontWeight: 500 }}>{`${c.change_pct > 0 ? "+" : ""}${c.change_pct.toFixed(1)}%`}</span></td>
                  <td><span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: tone(c), fontWeight: 500 }}>{c.direction === "gain" ? "↑ Gain" : "↓ Loss"}</span></td>
                </tr>
              ))}
          </Table>
        </Section>
      )}
      {seriesYears.length > 0 && (
        <Section title="Year-by-Year Breakdown">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }} id="lulcYearTabs">
            {seriesYears.map((yr) => (
              <button type="button" key={yr} className={`loss-tab${yr === shown ? " loss-tab--active" : ""}`} onClick={() => setYear(yr)} data-yr={yr} id={`lulcTab_${yr}`}>{yr}</button>
            ))}
          </div>
          <div id="lulcYearBody">
            <YearBreakdown key={shown} yearData={series[shown]} />
          </div>
        </Section>
      )}
    </>
  );
}
