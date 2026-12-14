"use client";

import type { ChartConfiguration } from "chart.js";
import { useMemo } from "react";
import type { AnalysisDoc } from "../data";
import { list } from "../format";
import { ChartBox, GRID, TICK } from "./ChartBox";
import { Bar, Grid, Section, Stat, Table } from "./common";

/** Climatology results (static/js/project_detail_climatology_result.js). */
const SEASONS = ["DJF", "MAM", "JJA", "SON"] as const;
type Season = (typeof SEASONS)[number];
const LABELS: Record<Season, string> = { DJF: "Dec–Feb", MAM: "Mar–May", JJA: "Jun–Aug", SON: "Sep–Nov" };
const COLORS: Record<Season, { precip: string; temp: string }> = {
  DJF: { precip: "#419BDF", temp: "#4575b4" },
  MAM: { precip: "#5aab61", temp: "#74c476" },
  JJA: { precip: "#c9d9ef", temp: "#fdae61" },
  SON: { precip: "#f0a500", temp: "#d73027" },
};
type Row = { year: number | string; season: Season } & Record<string, number>;

export function seasonMeans(rows: Row[], field: string): Record<Season, number | null> {
  const buckets: Record<string, number[]> = { DJF: [], MAM: [], JJA: [], SON: [] };
  for (const r of rows) if (buckets[r.season]) buckets[r.season].push(r[field]);
  const out = {} as Record<Season, number | null>;
  for (const s of SEASONS) out[s] = buckets[s].length ? parseFloat((buckets[s].reduce((a, b) => a + b, 0) / buckets[s].length).toFixed(2)) : null;
  return out;
}

function lineConfig(rows: Row[], field: "precipitation" | "temperature"): ChartConfiguration | null {
  if (!rows.length) return null;
  const key = field === "precipitation" ? "precip" : "temp";
  const byYear: Record<string, Record<string, number>> = {};
  for (const r of rows) (byYear[r.year] ??= {})[r.season] = r[field];
  const years = Object.keys(byYear).sort();
  const unit = field === "precipitation" ? " mm" : "°C";
  const dp = field === "precipitation" ? 0 : 1;
  return {
    type: "line",
    data: {
      labels: years,
      datasets: SEASONS.map((s) => ({
        label: `${s} (${LABELS[s]})`,
        data: years.map((y) => byYear[y]?.[s] ?? null),
        borderColor: COLORS[s][key],
        backgroundColor: `${COLORS[s][key]}22`,
        borderWidth: 1.8,
        pointRadius: 2,
        pointHoverRadius: 4,
        tension: 0.3,
        spanGaps: true,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { color: TICK, font: { size: 10 }, boxWidth: 12, padding: 14 } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(dp)}${unit}` } },
      },
      scales: {
        x: { ticks: { color: TICK, font: { size: 9 }, maxRotation: 45, autoSkip: true, maxTicksLimit: 12 }, grid: { color: GRID } },
        y: { ticks: { color: TICK, font: { size: 10 }, callback: (v) => `${v}${unit}` }, grid: { color: GRID } },
      },
    },
  };
}

function SeasonRows({ means, max, kind }: { means: Record<Season, number | null>; max: number; kind: "precip" | "temp" }) {
  return (
    <>
      {SEASONS.map((s) => {
        const v = means[s];
        return (
          <tr key={s}>
            <td>
              <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: COLORS[s][kind], display: "inline-block", flexShrink: 0 }} />
                <strong>{s}</strong>
                <span style={{ color: "var(--text-muted)", fontSize: "0.76rem" }}>({LABELS[s]})</span>
              </span>
            </td>
            <td><strong>{v != null ? (kind === "precip" ? `${v.toFixed(0)} mm` : `${v.toFixed(1)}°C`) : "—"}</strong></td>
            <td style={{ width: 180 }}><Bar pct={v != null ? Math.round((v / max) * 100) : 0} color={COLORS[s][kind]} /></td>
          </tr>
        );
      })}
    </>
  );
}

export function ClimatologyResults({ d }: { d: AnalysisDoc }) {
  const precip = list<Row>(d.precipitation_stats?.stats);
  const temp = list<Row>(d.temperature_stats?.stats);
  const pm = seasonMeans(precip, "precipitation");
  const tm = seasonMeans(temp, "temperature");
  const maxOf = (m: Record<Season, number | null>) => Math.max(...Object.values(m).filter((v): v is number => v != null));
  const precipChart = useMemo(() => lineConfig(precip, "precipitation"), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const tempChart = useMemo(() => lineConfig(temp, "temperature"), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Section title="Long-term Seasonal Averages (2006–present)">
        <Grid>
          {SEASONS.map((s) => (
            <Stat key={s} label={`${s} (${LABELS[s]})`} value={pm[s] != null ? `${pm[s]!.toFixed(0)} mm` : "—"} valueStyle={{ color: "#419BDF" }} sub={tm[s] != null ? `${tm[s]!.toFixed(1)}°C avg temp` : ""} />
          ))}
        </Grid>
      </Section>
      <Section title="Seasonal Precipitation (mm) — Multi-year Average">
        <Table head={["Season", "Mean (mm)", "Pattern"]}><SeasonRows means={pm} max={maxOf(pm)} kind="precip" /></Table>
      </Section>
      <Section title="Precipitation Trend by Season (2006–present)">
        <ChartBox id="precipChart" config={precipChart} label="Line chart of precipitation by season over time" />
      </Section>
      <Section title="Seasonal Temperature (°C) — Multi-year Average">
        <Table head={["Season", "Mean (°C)", "Pattern"]}><SeasonRows means={tm} max={maxOf(tm)} kind="temp" /></Table>
      </Section>
      <Section title="Temperature Trend by Season (2006–present)">
        <ChartBox id="tempChart" config={tempChart} label="Line chart of temperature by season over time" />
      </Section>
    </>
  );
}
