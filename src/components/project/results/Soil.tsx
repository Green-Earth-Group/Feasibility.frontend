"use client";

import type { ChartConfiguration } from "chart.js";
import { useMemo, type CSSProperties } from "react";
import type { AnalysisDoc } from "../data";
import { fmtHa, list, obj } from "../format";
import { ChartBox } from "./ChartBox";
import { Bar, Grid, Section, Stat, Table } from "./common";

type Rec = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/* SOC class colours (consistent palette). */
const SOC_COLORS: Record<string, string> = { "Very Low": "#d4e6c3", Low: "#97c459", Moderate: "#2e8b57", High: "#1a5c35", "Very High": "#0d2e1a" };
const socColor = (label: string) => SOC_COLORS[label] || "#ccc";

const CARD: CSSProperties = { background: "#fff", border: "1px solid var(--line)", borderRadius: 10, padding: "1rem 1.25rem" };
const CAPTION: CSSProperties = { fontSize: "0.67rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", fontWeight: 500 };
const SMALL: CSSProperties = { fontSize: "1rem" };

function donutConfig(classes: Rec[], colors: string[]): ChartConfiguration | null {
  if (!classes.length) return null;
  const config: ChartConfiguration<"doughnut"> = {
    type: "doughnut",
    data: { labels: classes.map((c) => c.label), datasets: [{ data: classes.map((c) => c.pct), backgroundColor: colors, borderWidth: 2, borderColor: "#faf8f4" }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${ctx.parsed.toFixed(1)}%` } } },
    },
  };
  return config as unknown as ChartConfiguration;
}

function Donut({ id, label, config, rows }: { id: string; label: string; config: ChartConfiguration | null; rows: { label: string; color: string; pct: number }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "180px 1fr", gap: "1.5rem", alignItems: "center" }}>
      <ChartBox id={id} config={config} height={180} style={{ width: 180 }} label={label} />
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map((c, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.81rem" }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, flexShrink: 0, background: c.color }} />
            <span style={{ flex: 1 }}>{c.label}</span>
            <strong>{c.pct.toFixed(1)}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Soil results (static/js/project_detail_soil_result.js buildHTML + renderCharts). */
export function SoilResults({ d }: { d: AnalysisDoc }) {
  const sc = obj(d.soil_carbon_stats);
  const st = obj(d.soil_texture_stats);
  const socClasses = list<Rec>(sc.class_distribution);
  const texClasses = list<Rec>(st.classes);
  const socChart = useMemo(() => donutConfig(socClasses, socClasses.map((c) => socColor(c.label))), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const texChart = useMemo(() => donutConfig(texClasses, texClasses.map((c) => c.color)), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const pcts = [
    { label: "P10", val: sc.p10_g_kg },
    { label: "P25", val: sc.p25_g_kg },
    { label: "Median", val: sc.median_soc_g_kg },
    { label: "P75", val: sc.p75_g_kg },
    { label: "P90", val: sc.p90_g_kg },
  ];
  return (
    <>
      <Section title="Soil Organic Carbon (SOC)">
        <Grid>
          <Stat label="Mean SOC" value={`${sc.mean_soc_g_kg ?? "—"} g/kg`} sub={`Median: ${sc.median_soc_g_kg ?? "—"} g/kg`} />
          <Stat label="Carbon Stock" value={sc.carbon_stock_mean_mg_ha ?? "—"} valueStyle={{ color: "var(--forest-sage)" }} sub="Mg/ha (mean)" />
          <Stat label="CO₂e Stock" value={sc.co2e_mean_mg_ha ?? "—"} sub="Mg CO₂e/ha (mean)" />
          <Stat label="SOC Range" value={`${sc.min_soc_g_kg ?? "—"}–${sc.max_soc_g_kg ?? "—"}`} valueStyle={SMALL} sub="g/kg (min–max)" />
          <Stat label="Std Dev" value={`± ${sc.std_dev_g_kg ?? "—"}`} valueStyle={SMALL} sub="g/kg" />
          <Stat label="Dominant Class" value={sc.dominant_class?.label ?? "—"} valueStyle={SMALL} sub={`${sc.dominant_class?.pct?.toFixed(1) ?? "—"}% of area`} />
        </Grid>
      </Section>
      <Section title="SOC Distribution Percentiles">
        <div style={CARD}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: "0.5rem", textAlign: "center" }}>
            {pcts.map((p) => (
              <div key={p.label}>
                <div style={{ ...CAPTION, marginBottom: 4 }}>{p.label}</div>
                <div style={{ fontSize: "1rem", fontWeight: 500, color: "var(--forest-deep)" }}>{p.val ?? "—"}</div>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>g/kg</div>
              </div>
            ))}
          </div>
          <div
            style={{
              marginTop: "1rem",
              position: "relative",
              height: 6,
              background: `linear-gradient(to right, ${SOC_COLORS["Very Low"]}, ${SOC_COLORS.Low}, ${SOC_COLORS.Moderate}, ${SOC_COLORS.High}, ${SOC_COLORS["Very High"]})`,
              borderRadius: 3,
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.67rem", color: "var(--text-muted)", marginTop: 4 }}>
            <span>{sc.min_soc_g_kg ?? 0} g/kg</span>
            <span>{sc.max_soc_g_kg ?? "—"} g/kg</span>
          </div>
        </div>
      </Section>
      <Section title="SOC Class Distribution">
        <Table head={["Class", "Range", "Area", "Coverage", "Pattern"]}>
          {socClasses.map((c, i) => (
            <tr key={i}>
              <td>
                <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: socColor(c.label), display: "inline-block", flexShrink: 0 }} />
                  {c.label}
                </span>
              </td>
              <td style={{ color: "var(--text-muted)", fontSize: "0.78rem" }}>{`${c.min_ppm}–${c.max_ppm != null ? c.max_ppm : "∞"} g/kg`}</td>
              <td><strong>{fmtHa(c.area_ha)}</strong></td>
              <td><strong>{c.pct.toFixed(2)}%</strong></td>
              <td style={{ width: 140 }}><Bar pct={c.pct} color={socColor(c.label)} /></td>
            </tr>
          ))}
        </Table>
      </Section>
      <Section title="SOC Class Share">
        <Donut id="socDonutChart" label="SOC class donut chart" config={socChart} rows={socClasses.map((c) => ({ label: c.label, color: socColor(c.label), pct: c.pct }))} />
      </Section>
      <Section title="Soil Texture">
        <Grid style={{ marginBottom: "1rem" }}>
          <Stat label="Dominant Texture" value={st.dominant_class?.label ?? "—"} valueStyle={{ fontSize: "1rem", color: "var(--forest-sage)" }} sub={`${st.dominant_class?.pct?.toFixed(1) ?? "—"}% of area`} />
          <Stat label="Total Area" value={fmtHa(st.total_area_ha)} valueStyle={SMALL} />
          <Stat label="Texture Classes" value={texClasses.length} valueStyle={SMALL} />
        </Grid>
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          {texClasses.map((c, i) => (
            <div key={i}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.81rem", marginBottom: 3 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: c.color, display: "inline-block", flexShrink: 0 }} />
                  {c.label}
                </span>
                <span>
                  <strong>{c.pct.toFixed(2)}%</strong>{" "}
                  <span style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginLeft: 4 }}>{fmtHa(c.area_ha)}</span>
                </span>
              </div>
              <Bar pct={c.pct} color={c.color} />
            </div>
          ))}
        </div>
      </Section>
      <Section title="Texture Class Share">
        <Donut id="textureDonutChart" label="Texture class donut chart" config={texChart} rows={texClasses.map((c) => ({ label: c.label, color: c.color, pct: c.pct }))} />
      </Section>
      <Section title="Data Sources">
        <div style={{ ...CARD, display: "flex", flexDirection: "column", gap: 8 }}>
          {sc.data_source ? (
            <div>
              <div style={{ ...CAPTION, marginBottom: 2 }}>Soil Carbon</div>
              <div style={{ fontSize: "0.8rem", color: "var(--forest-deep)" }}>{sc.data_source}</div>
            </div>
          ) : null}
          {st.data_source ? (
            <div>
              <div style={{ ...CAPTION, marginBottom: 2 }}>Soil Texture</div>
              <div style={{ fontSize: "0.8rem", color: "var(--forest-deep)" }}>{st.data_source}</div>
            </div>
          ) : null}
        </div>
      </Section>
      <Section title="Calculation Assumptions">
        <div style={CARD}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
            <div>
              <div style={{ ...CAPTION, marginBottom: 2 }}>Bulk Density</div>
              <div style={{ fontSize: "0.9rem", fontWeight: 500, color: "var(--forest-deep)" }}>{`${sc.assumed_bulk_density_g_cm3 ?? "—"} g/cm³`}</div>
            </div>
            <div>
              <div style={{ ...CAPTION, marginBottom: 2 }}>Sample Depth</div>
              <div style={{ fontSize: "0.9rem", fontWeight: 500, color: "var(--forest-deep)" }}>{sc.assumed_depth_m != null ? `${sc.assumed_depth_m * 100} cm` : "—"}</div>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
