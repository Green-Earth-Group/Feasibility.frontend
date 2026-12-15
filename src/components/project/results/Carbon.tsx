"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ChartConfiguration } from "chart.js";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { AnalysisDoc, ProjectData } from "../data";
import { fmtHa, list, obj } from "../format";
import { ChartBox, GRID, TICK } from "./ChartBox";
import { Grid, Section, Stat } from "./common";

/** Carbon sequestration results, baseline and study alike (static/js/project_detail_carbon_result.js buildHTML). */

export function fmtC(n: unknown, decimals = 2): string {
  if (n == null) return "—";
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: decimals });
}
export const fmtMt = (n: unknown) => (n == null ? "—" : `${Number(n).toFixed(4)} MtCO₂e`);

/* The existing canopy as measured (mean Hansen tree cover in 2000, share with loss); older studies stored an age class. */
export function existingCanopy(eco: Record<string, any>): string {
  if (eco.existing_canopy) return eco.existing_canopy;
  if (!eco.forest_status || eco.forest_status === "Unknown") return "";
  return eco.forest_status === "Primary"
    ? "primary-like (mean tree cover above 70% in 2000, no recorded loss)"
    : "not primary forest (mean tree cover in 2000 of 70% or less, or recorded forest loss)";
}

export function modelLabel(s: Record<string, any>): string {
  const model = s.growth_model || "ipcc_tier1";
  if (model === "user_selected_species") return "User-selected species model";
  if (model === "species_optimized") return "Species-optimized model";
  if (model === "chapman_richards") return "Chapman-Richards model";
  return s.tier1_method ? "IPCC Tier-1 age-class model" : "IPCC Tier-1 sigmoid model";
}

const KV_LABEL: CSSProperties = { fontSize: "0.67rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", fontWeight: 500, marginBottom: 2 };
const BOX: CSSProperties = { background: "#fff", border: "1px solid var(--line)", borderRadius: 10, padding: "1rem 1.25rem" };
const KV_GRID: CSSProperties = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem" };
const FORMULA: CSSProperties = { fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.75rem", background: "rgba(46,139,87,0.05)", borderRadius: 6, padding: "0.5rem 0.75rem" };
const TH: CSSProperties = { textAlign: "right", padding: "0.45rem 0.6rem", fontWeight: 600 };
const TH_L: CSSProperties = { textAlign: "left", padding: "0.45rem 0.6rem", fontWeight: 600, whiteSpace: "nowrap" };
const TD: CSSProperties = { textAlign: "right", padding: "0.45rem 0.6rem", fontVariantNumeric: "tabular-nums" };
const TD_SP: CSSProperties = { padding: "0.45rem 0.6rem", fontStyle: "italic", whiteSpace: "nowrap" };
const HEAD_TR: CSSProperties = { borderBottom: "2px solid var(--line)", background: "rgba(46,139,87,0.04)" };
const FOOT_TR: CSSProperties = { borderTop: "2px solid var(--line)", fontWeight: 600, background: "rgba(46,139,87,0.06)" };
const rowStyle = (i: number): CSSProperties => ({ borderBottom: "1px solid var(--line)", ...(i % 2 === 1 ? { background: "rgba(0,0,0,0.02)" } : {}) });
const TABLE: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" };
const BLENDED: CSSProperties = { fontSize: "0.72rem", fontWeight: 400, color: "var(--text-muted)", marginLeft: "0.5rem" };

function KV({ items, valueStyle }: { items: { label: string; val: ReactNode }[]; valueStyle: (label: string) => CSSProperties }) {
  return (
    <div style={KV_GRID}>
      {items.map((item) => (
        <div key={item.label}>
          <div style={KV_LABEL}>{item.label}</div>
          <div style={valueStyle(item.label)}>{item.val}</div>
        </div>
      ))}
    </div>
  );
}

const names = (rows: Record<string, any>[]) => `${rows.map((x) => x.species || "?").slice(0, 2).join(", ")}${rows.length > 2 ? "…" : ""}`;

function ModelStat({ s }: { s: Record<string, any> }) {
  const model = s.growth_model || "ipcc_tier1";
  if (model === "user_selected_species") {
    const usRows = list<Record<string, any>>(s.user_species_selections ?? (s.selected_species ? [s.selected_species] : []));
    if (usRows.length > 1) return <Stat label="Species" value={`${usRows.length} blended`} valueStyle={{ fontSize: "0.9rem" }} sub={names(usRows)} />;
    const usSp = usRows[0] || {};
    return <Stat label="Selected Species" value={usSp.species || "—"} valueStyle={{ fontSize: "0.82rem", fontStyle: "italic" }} sub={usSp.common_name || "user-selected"} />;
  }
  if (model === "species_optimized") {
    const sels = list<Record<string, any>>(s.species_selections);
    if (sels.length > 1) return <Stat label="Species" value={`${sels.length} blended`} valueStyle={{ fontSize: "0.9rem" }} sub={names(sels)} />;
    const sp = obj(s.top_species);
    return <Stat label="Top Species" value={sp.species || "—"} valueStyle={{ fontSize: "0.85rem", fontStyle: "italic" }} sub={`rank ${sp.rank ?? 1} by carbon potential`} />;
  }
  if (model === "chapman_richards") {
    const cr = obj(s.chapman_richards);
    return <Stat label="b_max" value={cr.b_max != null ? cr.b_max : "—"} valueStyle={{ fontSize: "1rem" }} sub="max carbon (tCO₂e/ha)" />;
  }
  if (s.rate_after_young_tCO2e_ha != null)
    return <Stat label="Tier-1 rates" value={`${String(s.base_rate_tCO2e_ha ?? "—")} → ${String(s.rate_after_young_tCO2e_ha)}`} valueStyle={{ fontSize: "1rem" }} sub={`tCO₂e/ha/yr, years 1–${String(s.young_years ?? 20)} → after`} />;
  return <Stat label="Base Rate" value={s.base_rate_tCO2e_ha ?? "—"} valueStyle={{ fontSize: "1rem" }} sub="tCO₂e/ha/yr (IPCC Tier-1)" />;
}

function UserSpeciesBlock({ s }: { s: Record<string, any> }) {
  const usRows = list<Record<string, any>>(s.user_species_selections ?? (s.selected_species ? [s.selected_species] : []));
  if (!usRows.length) return null;
  const multi = usRows.length > 1;
  const usSp = usRows[0] || {};
  return (
    <Section title={<>User-Selected Species Parameters{multi && <span style={BLENDED}>({usRows.length} species blended)</span>}</>}>
      {multi ? (
        <div style={{ overflowX: "auto" }}>
          <table style={TABLE}>
            <thead>
              <tr style={HEAD_TR}>
                <th style={TH_L}>Species</th><th style={TH}>Area (ha)</th><th style={TH}>b_max tCO₂e/ha</th><th style={TH}>k</th><th style={TH}>WD g/cm³</th>
              </tr>
            </thead>
            <tbody>
              {usRows.map((row, i) => (
                <tr key={i} style={rowStyle(i)}>
                  <td style={TD_SP}>
                    {row.species || "—"}
                    {row.common_name && <span style={{ fontStyle: "normal", fontSize: "0.68rem", color: "var(--text-muted)", display: "block" }}>{row.common_name}</span>}
                  </td>
                  <td style={TD}>{row.area_ha ?? "—"}</td>
                  <td style={TD}>{row.b_max_tCO2e_ha ?? "—"}</td>
                  <td style={TD}>{row.k ?? "—"} <span style={{ fontSize: "0.67rem", color: "var(--text-muted)" }}>({row.k_source || ""})</span></td>
                  <td style={TD}>{row.wood_density ?? "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={FOOT_TR}>
                <td style={{ padding: "0.45rem 0.6rem" }}>Total</td>
                <td style={TD}>{s.area_ha != null ? Number(s.area_ha).toFixed(2) : "—"} ha</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div style={BOX}>
          <KV
            valueStyle={() => ({ fontSize: "0.82rem", color: "var(--forest-deep)", fontVariantNumeric: "tabular-nums" })}
            items={[
              { label: "Species", val: usSp.species ? <em>{usSp.species}</em> : "—" },
              { label: "Common Name", val: usSp.common_name || "—" },
              { label: "Family", val: usSp.family || "—" },
              { label: "Wood Density", val: usSp.wood_density != null ? `${usSp.wood_density} g/cm³` : "—" },
              { label: "Height", val: usSp.height_m != null ? `${usSp.height_m} m` : "—" },
              { label: "DBH", val: usSp.dbh_cm != null ? `${usSp.dbh_cm} cm` : "—" },
              { label: "b_max (tC/ha)", val: usSp.b_max_tC_ha != null ? usSp.b_max_tC_ha : "—" },
              { label: "b_max (tCO₂e/ha)", val: usSp.b_max_tCO2e_ha != null ? usSp.b_max_tCO2e_ha : "—" },
              { label: "k", val: usSp.k != null ? `${usSp.k} (${usSp.k_source || ""})` : "—" },
              { label: "Shape", val: usSp.shape != null ? usSp.shape : "—" },
              { label: "AGB Model", val: usSp.agb_model || "—" },
              { label: "Area Source", val: s.area_source || "—" },
            ]}
          />
          <div style={FORMULA}>b_max converted: {usSp.b_max_tC_ha ?? "?"} tC/ha × 44/12 = {usSp.b_max_tCO2e_ha ?? "?"} tCO₂e/ha</div>
        </div>
      )}
    </Section>
  );
}

function SpeciesOptimizedBlock({ s }: { s: Record<string, any> }) {
  const sels = list<Record<string, any>>(s.species_selections ?? (s.top_species ? [s.top_species] : []));
  const multi = sels.length > 1;
  return (
    <Section title={<>Species-Derived Parameters{multi && <span style={BLENDED}>({sels.length} species blended)</span>}</>}>
      <div style={{ overflowX: "auto" }}>
        <table style={TABLE}>
          <thead>
            <tr style={HEAD_TR}>
              <th style={TH_L}>Species</th>
              {multi && <th style={TH}>Area (ha)</th>}
              <th style={TH}>tC/ha</th><th style={TH}>b_max tCO₂e/ha</th><th style={TH}>k</th><th style={TH}>Shape</th>
            </tr>
          </thead>
          <tbody>
            {sels.map((row, i) => (
              <tr key={i} style={rowStyle(i)}>
                <td style={TD_SP}>
                  {row.species || "—"}
                  {row.rank != null && <span style={{ fontStyle: "normal", fontSize: "0.68rem", color: "var(--text-muted)", marginLeft: 4 }}>#{row.rank}</span>}
                </td>
                {multi && <td style={TD}>{row.area_ha ?? "—"}</td>}
                <td style={TD}>
                  {row.standing_tC_ha ?? "—"}
                  {row.ceiling_hit && <span title="C_max capped at the 250 tC/ha ceiling: the ceiling's value, not the species'" style={{ fontSize: "0.68rem", color: "#b45309", marginLeft: 3 }}>(ceiling)</span>}
                </td>
                <td style={TD}>{row.b_max_tCO2e_ha ?? "—"}</td>
                <td style={TD}>{row.k ?? "—"} <span style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>({row.k_source || ""})</span></td>
                <td style={TD}>{row.shape ?? "—"}</td>
              </tr>
            ))}
          </tbody>
          {multi && (
            <tfoot>
              <tr style={FOOT_TR}>
                <td style={{ padding: "0.45rem 0.6rem" }}>Total</td>
                <td style={TD}>{s.area_ha != null ? Number(s.area_ha).toFixed(2) : "—"} ha</td>
                <td colSpan={4} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </Section>
  );
}

function ChapmanRichardsBlock({ cr }: { cr: Record<string, any> }) {
  return (
    <Section title="Chapman-Richards Parameters">
      <div style={BOX}>
        <KV
          valueStyle={() => ({ fontSize: "0.85rem", color: "var(--forest-deep)", fontVariantNumeric: "tabular-nums" })}
          items={[
            { label: "b_max", val: cr.b_max != null ? `${cr.b_max} tCO₂e/ha` : "—" },
            { label: "k", val: cr.k != null ? String(cr.k) : "—" },
            { label: "Shape", val: cr.shape != null ? String(cr.shape) : "—" },
            { label: "Intercept", val: cr.intercept != null ? `${cr.intercept} tCO₂e/ha` : "0 tCO₂e/ha" },
          ]}
        />
        <div style={FORMULA}>B(t) = b_max × (1 − e<sup>−k·t</sup>)<sup>shape</sup> + intercept</div>
      </div>
    </Section>
  );
}

function ecoRows(s: Record<string, any>): { label: string; val: unknown }[] {
  const eco = obj(s.ecosystem);
  const model = s.growth_model || "ipcc_tier1";
  if (model === "chapman_richards" || model === "species_optimized" || model === "user_selected_species")
    return [
      { label: "Biome", val: eco.biome },
      { label: "Ecoregion", val: eco.eco_name },
      { label: "Realm", val: eco.realm },
      ...(list(eco.feature_notes).length ? [{ label: "Site features", val: list(eco.feature_notes).join("; ") }] : []),
    ];
  return [
    { label: "Biome", val: eco.biome },
    { label: "Ecoregion", val: eco.eco_name },
    { label: "Existing canopy", val: existingCanopy(eco) },
    { label: "Realm", val: eco.realm },
    { label: "Continent", val: eco.continent },
    { label: "IPCC Eco Zone", val: eco.ipcc_ecological_zone },
    { label: "Zone basis", val: eco.ipcc_zone_basis },
    { label: "IPCC Source", val: s.tier1_source },
    { label: "Ecoregion share", val: eco.ecoregion_share_pct != null ? `${eco.ecoregion_share_pct}% of the site` : "" },
    { label: "Tier-1 notes", val: [s.tier1_unavailable, ...list(s.tier1_fallbacks)].filter(Boolean).join("; ") },
  ];
}

const LEGEND = { position: "bottom" as const, labels: { color: TICK, font: { size: 10 }, boxWidth: 12, padding: 14 } };
const X_AXIS = { ticks: { color: TICK, font: { size: 9 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 10 }, grid: { color: GRID } };

export function projectionChart(records: Record<string, any>[]): ChartConfiguration | null {
  if (!records.length) return null;
  return {
    type: "line",
    data: {
      labels: records.map((r) => `Yr ${r.year}`),
      datasets: [
        { label: "High", data: records.map((r) => r.cum_high), borderColor: "rgba(24,95,165,0.5)", backgroundColor: "rgba(24,95,165,0.06)", borderWidth: 1.5, borderDash: [4, 3], pointRadius: 0, tension: 0.4, fill: false },
        { label: "Average", data: records.map((r) => r.cum_avg), borderColor: "rgba(46,139,87,0.9)", backgroundColor: "rgba(46,139,87,0.08)", borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 4, tension: 0.4, fill: "+1" },
        { label: "Low", data: records.map((r) => r.cum_low), borderColor: "rgba(240,165,0,0.5)", backgroundColor: "rgba(240,165,0,0.06)", borderWidth: 1.5, borderDash: [4, 3], pointRadius: 0, tension: 0.4, fill: false },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: LEGEND, tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${fmtC(ctx.parsed.y, 0)} tCO₂e` } } },
      scales: {
        x: X_AXIS,
        y: {
          ticks: { color: TICK, font: { size: 10 }, callback: (v) => { const n = Number(v); return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(0)}k` : v; } },
          grid: { color: GRID },
        },
      },
    },
  };
}

export function annualChart(records: Record<string, any>[]): ChartConfiguration | null {
  if (!records.length) return null;
  return {
    type: "line",
    data: {
      labels: records.map((r) => `Yr ${r.year}`),
      datasets: [
        { label: "High", data: records.map((r) => r.high_tCO2_per_ha), borderColor: "rgba(24,95,165,0.45)", borderWidth: 1.2, borderDash: [4, 3], pointRadius: 0, tension: 0.4, fill: false },
        { label: "Average", data: records.map((r) => r.avg_tCO2_per_ha), borderColor: "rgba(46,139,87,0.85)", backgroundColor: "rgba(46,139,87,0.07)", borderWidth: 2, pointRadius: 0, tension: 0.4, fill: true },
        { label: "Low", data: records.map((r) => r.low_tCO2_per_ha), borderColor: "rgba(240,165,0,0.45)", borderWidth: 1.2, borderDash: [4, 3], pointRadius: 0, tension: 0.4, fill: false },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: LEGEND, tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(4)} tCO₂/ha/yr` } } },
      scales: { x: X_AXIS, y: { ticks: { color: TICK, font: { size: 10 }, callback: (v) => Number(v).toFixed(2) }, grid: { color: GRID } } },
    },
  };
}

/**
 * The carbon view for the baseline analysis or a study (both carry carbon_seq_stats). `project`, `admin` and
 * `fetcher` are accepted for the results-view contract; the original view makes no request of its own (study
 * selection lives in CarbonCompare).
 */
export function CarbonResults({ d }: { d: AnalysisDoc; project?: ProjectData; admin?: boolean; fetcher?: typeof fetch }) {
  const s = obj(d.carbon_seq_stats);
  const c = obj(s.cumulative);
  const records = list<Record<string, any>>(s.annual_records);
  const model = s.growth_model || "ipcc_tier1";
  const [open, setOpen] = useState(false);
  const projCfg = useMemo(() => projectionChart(records), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const annualCfg = useMemo(() => annualChart(records), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const milestones = records.filter((r) => r.year % 5 === 0 || r.year === 1);
  const muted = { color: "var(--text-muted)" };
  const small = { fontSize: "0.78rem", color: "var(--text-muted)" };
  return (
    <>
      <Section title={`Cumulative Projection (${s.projection_years || 40}-year)`}>
        <Grid>
          <Stat label="Low Estimate" value={fmtMt(c.low_MtCO2e)} valueStyle={{ fontSize: "1rem", color: "#c47f00" }} sub="Conservative scenario" />
          <Stat label="Average Estimate" value={fmtMt(c.avg_MtCO2e)} valueStyle={{ color: "var(--forest-sage)" }} sub="Baseline scenario" />
          <Stat label="High Estimate" value={fmtMt(c.high_MtCO2e)} valueStyle={{ fontSize: "1rem", color: "#185fa5" }} sub="Optimistic scenario" />
          <ModelStat s={s} />
          <Stat label="Eligible Area" value={fmtHa(s.area_ha)} valueStyle={{ fontSize: "1rem" }} sub="project boundary" />
          <Stat label="Projection Period" value={`${s.projection_years ?? "—"} yrs`} valueStyle={{ fontSize: "1rem" }} sub={modelLabel(s)} />
        </Grid>
      </Section>
      {model === "user_selected_species" && <UserSpeciesBlock s={s} />}
      {model === "species_optimized" && <SpeciesOptimizedBlock s={s} />}
      {model === "chapman_richards" && <ChapmanRichardsBlock cr={obj(s.chapman_richards)} />}
      <Section title="Cumulative Sequestration Trajectory (tCO₂e)">
        <ChartBox id="carbonProjChart" config={projCfg} height={260} label="Line chart of cumulative carbon sequestration over time" />
      </Section>
      <Section title="Annual Sequestration Rate (tCO₂/ha/yr)">
        <ChartBox id="carbonAnnualChart" config={annualCfg} height={200} label="Line chart of annual carbon sequestration rate per hectare" />
      </Section>
      <Section title="Key Milestones (cumulative tCO₂e)">
        <table className="modal-table">
          <thead><tr><th>Year</th><th>Low</th><th>Average</th><th>High</th><th>Rate (tCO₂/ha)</th></tr></thead>
          <tbody>
            {milestones.map((r) => (
              <tr key={r.year}>
                <td><strong>Year {r.year}</strong></td>
                <td style={muted}>{fmtC(r.cum_low)}</td>
                <td><strong style={{ color: "var(--forest-sage)" }}>{fmtC(r.cum_avg)}</strong></td>
                <td style={muted}>{fmtC(r.cum_high)}</td>
                <td style={small}>{r.avg_tCO2_per_ha != null ? `${r.avg_tCO2_per_ha.toFixed(4)} tCO₂/ha` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Ecosystem Context">
        <div style={BOX}>
          <KV
            valueStyle={(label) => ({ fontSize: "0.82rem", color: "var(--forest-deep)", fontStyle: label === "Ecoregion" ? "italic" : "normal" })}
            items={ecoRows(s).map((r) => ({ label: r.label, val: String(r.val || "—") }))}
          />
        </div>
      </Section>
      <div className="modal-section">
        <div className="modal-section-title" style={{ cursor: "pointer", userSelect: "none" }} onClick={() => setOpen((o) => !o)}>
          Full Annual Records — {records.length} years
          <span id="carbonRecordsToggle" style={{ float: "right", fontSize: "0.75rem", color: "var(--forest-sage)" }}>{open ? "Hide ▴" : "Show ▾"}</span>
        </div>
        <div id="carbonRecordsBody" style={{ display: open ? "block" : "none", marginTop: "0.75rem", overflowX: "auto" }}>
          <table className="modal-table">
            <thead><tr><th>Year</th><th>Cum. Low</th><th>Cum. Avg</th><th>Cum. High</th><th>Annual Avg</th><th>Rate/ha</th></tr></thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.year}>
                  <td>Year {r.year}</td>
                  <td style={muted}>{fmtC(r.cum_low)}</td>
                  <td><strong>{fmtC(r.cum_avg)}</strong></td>
                  <td style={muted}>{fmtC(r.cum_high)}</td>
                  <td style={muted}>{fmtC(r.total_avg)}</td>
                  <td style={small}>{r.avg_tCO2_per_ha != null ? r.avg_tCO2_per_ha.toFixed(4) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
