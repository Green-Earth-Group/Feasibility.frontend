"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ChartConfiguration } from "chart.js";
import { useMemo, useState, type CSSProperties } from "react";
import type { AnalysisDoc, ProjectData } from "../data";
import { list, obj } from "../format";
import { ChartBox, GRID, TICK } from "./ChartBox";
import { AlsoPlanted, ShortlistBadge, annotationsView } from "./Comparables";
import { Grid, Section, Stat } from "./common";

/** Species results (static/js/project_detail_species_result.js buildHTML / renderCharts). */
const LEVEL_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  full: { bg: "rgba(26,150,83,0.1)", color: "#1a9653", label: "Full" },
  partial: { bg: "rgba(240,165,0,0.12)", color: "#c47f00", label: "Partial" },
  none: { bg: "rgba(180,0,0,0.08)", color: "#b00000", label: "No data" },
};
const DBH_SOURCE_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  species_catalog: { bg: "rgba(26,150,83,0.1)", color: "#1a9653", label: "Catalogue" },
  text_quote: { bg: "rgba(26,150,83,0.1)", color: "#1a9653", label: "Quoted" },
  llm_text: { bg: "rgba(26,150,83,0.1)", color: "#1a9653", label: "Text" },
  feldpausch_fallback: { bg: "rgba(59,130,246,0.1)", color: "#2563eb", label: "Feldpausch" },
  llm_knowledge: { bg: "rgba(240,165,0,0.12)", color: "#c47f00", label: "LLM est." },
};
const GROWTH_COLOR: Record<string, string> = { fast: "#1a9653", medium: "#c47f00", slow: "#6b7280" };
const SUITABILITY_STYLE: Record<string, { label: string; bg: string; color: string }> = {
  suitable: { label: "Suitable", bg: "rgba(26,150,83,0.1)", color: "#1a9653" },
  potentially_suitable: { label: "Potentially suitable", bg: "rgba(180,83,9,0.1)", color: "#b45309" },
};
const CRITERION_LABEL: Record<string, string> = {
  rainfall: "rainfall", dry_season: "dry season", temperature: "temperature", tidal_habitat: "tidal habitat", wet_habitat: "wet habitat", evidence: "evidence",
};
const K_SOURCE: Record<string, string> = { growth_rate_explicit: "explicit", growth_rate_inferred: "inferred", wood_density_proxy: "WD proxy", regional_default: "default" };
const kSourceLabel = (src: any) => K_SOURCE[src] || src || "?";

/** The shortlist rows with a carbon value (a row with carbon_rankable false has no standing carbon). */
export const carbonRows = (xs: any[]) => xs.filter((s) => s && s.standing_tC_ha != null && !("carbon_rankable" in s && !s.carbon_rankable));
function avgCarbon(xs: any[]) {
  const rows = carbonRows(xs);
  return rows.length ? (rows.reduce((a, s) => a + Number(s.standing_tC_ha), 0) / rows.length).toFixed(1) : null;
}

const PILL: CSSProperties = { display: "inline-flex", alignItems: "center", padding: "2px 6px", borderRadius: 20, fontSize: "0.62rem", fontWeight: 500 };
const MUTED_SM: CSSProperties = { color: "var(--text-muted)", fontSize: "0.7rem" };
const TH_SUB: CSSProperties = { fontWeight: 400, fontSize: "0.72rem" };
const f = (x: unknown, dp: number) => (x != null ? Number(x).toFixed(dp) : "—");
const short = (name: unknown) => String(name ?? "").split(" ").slice(0, 2).join(" ");

function DataBadge({ level }: { level: string }) {
  const s = LEVEL_STYLE[level] || LEVEL_STYLE.partial;
  return <span style={{ ...PILL, background: s.bg, color: s.color }}>{s.label}</span>;
}
function DbhSourceBadge({ src }: { src: string }) {
  const s = DBH_SOURCE_STYLE[src];
  if (!s) return null;
  return <span title={`DBH source: ${src}`} style={{ ...PILL, background: s.bg, color: s.color }}>{s.label}</span>;
}
function GrowthBadge({ cls, confidence }: { cls: string; confidence: string }) {
  if (!cls) return <span style={{ color: "var(--text-muted)" }}>—</span>;
  const color = GROWTH_COLOR[cls] || "inherit";
  const dot = confidence === "explicit" ? "●" : confidence === "inferred" ? "◐" : "○";
  return (
    <>
      <span style={{ color, fontSize: "0.82rem", fontWeight: 500 }}>{cls}</span>{" "}
      <span title={`Confidence: ${confidence || "—"}`} style={{ color, opacity: 0.65, fontSize: "0.75rem", marginLeft: 2 }}>{dot}</span>
    </>
  );
}
function SuitabilityBadge({ s }: { s: any }) {
  const screen = s && s.screen;
  const st = screen && SUITABILITY_STYLE[screen.category];
  if (!st) return null;
  const open = list<string>(screen.verify).map((c) => CRITERION_LABEL[c] || c);
  const conflicts = list<string>(screen.conflicts);
  const title = st.label + (open.length ? `: verify ${open.join(", ")}` : "") + (conflicts.length ? ` (conflict: ${conflicts.join("; ")})` : "");
  return <span title={title} style={{ ...PILL, alignItems: undefined, background: st.bg, color: st.color }}>{st.label}</span>;
}

function boundKind(c: any, side: string) {
  const src = (c && c.source) || {};
  const bound = src.bounds && src.bounds[side];
  return (bound && bound.kind) || src.kind;
}
export function screenedOutReason(row: any): string {
  return list<any>(row.criteria).filter((c) => c && c.status === "fail").map((c) => {
    const site = c.site || {};
    const sp = c.species || {};
    if (c.criterion === "rainfall") {
      return boundKind(c, "min") === "reported"
        ? `rainfall ${site.rainfall_mm} mm below ${sp.min_mm} mm, the low end of where its source reports it`
        : `rainfall ${site.rainfall_mm} mm below the ${sp.min_mm} mm minimum`;
    }
    if (c.criterion === "temperature") return `temperature ${site.mat_c} °C outside ${sp.min_c ?? ""}–${sp.max_c ?? ""} °C`;
    if (c.criterion === "dry_season") return `${site.dry_months} dry months, above the ${sp.max_months} its source gives`;
    if (c.criterion === "tidal_habitat") return "tidal habitats only, no mangroves at the site";
    return CRITERION_LABEL[c.criterion] || c.criterion;
  }).join("; ");
}

function ScreenSection({ d }: { d: AnalysisDoc }) {
  if (!(d.species_method && d.species_method.screen)) return null;
  const out = list<any>(d.species_screened_out);
  const site = obj(d.site_climate);
  const facts: string[] = [];
  if (site.rainfall_mm != null) facts.push(`rainfall ${Number(site.rainfall_mm).toLocaleString()} mm/yr`);
  if (site.dry_months != null) facts.push(`${site.dry_months} dry months`);
  if (site.mat_c != null) facts.push(`MAT ${Number(site.mat_c).toFixed(1)} °C`);
  return (
    <Section title={<>Suitability Screen <span style={{ fontWeight: 400, fontSize: "0.74rem", color: "var(--text-muted)", marginLeft: 6 }}>desk level, cited sources · not a field survey · soil, drainage and native status not assessed</span></>}>
      <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Site: {facts.join(" · ") || "climate not read"}</div>
      <div style={{ fontSize: "0.78rem", marginTop: "0.5rem" }}>
        <strong>Screened out ({out.length})</strong>{out.length ? "" : ": none"}
        {out.map((r, i) => (
          <div key={i} style={{ marginTop: 3, color: "var(--text-muted)" }}><em>{r.species || "—"}</em> — {screenedOutReason(r)}</div>
        ))}
      </div>
    </Section>
  );
}

function carbonConfig(xs: any[]): ChartConfiguration | null {
  if (!xs.length) return null;
  return {
    type: "bar",
    data: {
      labels: xs.map((s) => short(s.species)),
      datasets: [
        { label: "Standing C (tC/ha)", data: xs.map((s) => (s.standing_tC_ha != null ? parseFloat(s.standing_tC_ha.toFixed(1)) : null)), backgroundColor: "rgba(46,139,87,0.78)", borderRadius: 4, borderSkipped: false, order: 1 },
        { label: "B-max (tC/ha)", data: xs.map((s) => (s.b_max != null ? parseFloat(s.b_max.toFixed(1)) : null)), backgroundColor: "rgba(46,139,87,0.15)", borderRadius: 4, borderSkipped: false, order: 2 },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "top", labels: { font: { size: 10 }, color: TICK, boxWidth: 12 } },
        tooltip: {
          callbacks: {
            label: (ctx) => (ctx.datasetIndex === 0
              ? `Standing C: ${ctx.parsed.x != null ? ctx.parsed.x.toFixed(1) : "—"} tC/ha`
              : `B-max: ${ctx.parsed.x != null ? ctx.parsed.x.toFixed(1) : "—"} tC/ha`),
            afterLabel: (ctx) => {
              if (ctx.datasetIndex !== 0) return [];
              const s = xs[ctx.dataIndex];
              return [
                `Growth: ${s.growth_rate_class || "—"} (${s.growth_rate_confidence || "—"})`,
                `k = ${s.k != null ? s.k : "—"} · ${kSourceLabel(s.k_source)}`,
                `AGB ${s.agb_t_ha != null ? s.agb_t_ha.toFixed(1) : "—"} + BGB ${s.bgb_t_ha != null ? s.bgb_t_ha.toFixed(1) : "—"} t/ha`,
              ];
            },
          },
        },
      },
      scales: {
        x: { min: 0, ticks: { color: TICK, font: { size: 10 }, callback: (v) => `${v} tC/ha` }, grid: { color: GRID } },
        y: { ticks: { color: TICK, font: { size: 10, style: "italic" } }, grid: { display: false } },
      },
    },
  };
}

function densityConfig(xs: any[]): ChartConfiguration | null {
  if (!xs.length) return null;
  const density = xs.map((s) => (s.wood_density != null ? parseFloat(Number(s.wood_density).toFixed(3)) : null));
  return {
    type: "bar",
    data: {
      labels: xs.map((s) => short(s.species)),
      datasets: [{
        label: "Wood Density (g/cm³)",
        data: density,
        backgroundColor: density.map((v) => (v == null ? "rgba(13,33,24,0.08)" : v >= 0.8 ? "rgba(13,33,24,0.75)" : v >= 0.65 ? "rgba(46,139,87,0.75)" : "rgba(168,213,181,0.8)")),
        borderRadius: 4,
        borderSkipped: false,
      }],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => (ctx.parsed.x != null ? `Wood density: ${ctx.parsed.x.toFixed(3)} g/cm³` : "No data"),
            afterLabel: (ctx) => {
              const s = xs[ctx.dataIndex];
              return `DBH: ${s.dbh_average_cm != null ? `${s.dbh_average_cm.toFixed(1)} cm` : "—"} (${s.dbh_source || "—"})`;
            },
          },
        },
      },
      scales: {
        x: { min: 0, ticks: { color: TICK, font: { size: 10 }, callback: (v) => `${v} g/cm³` }, grid: { color: GRID } },
        y: { ticks: { color: TICK, font: { size: 10, style: "italic" } }, grid: { display: false } },
      },
    },
  };
}

/**
 * `project` (optional) feeds the Similar Projects hooks (badge per shortlist row, "Also planted" block), shown only
 * when the server made Comparables visible to this viewer. The view has no admin-only part; `admin` is accepted for
 * the common signature.
 */
export function SpeciesResults({ d, project }: { d: AnalysisDoc; admin?: boolean; project?: ProjectData | null }) {
  const [poolOpen, setPoolOpen] = useState(false);
  const sl = list<any>(d.species_vcs_short_list);
  const all = list<any>(d.species);
  const rows = carbonRows(sl);
  const top = rows[0] || {};
  const gated = sl.some((s) => s && "carbon_rankable" in s);
  const anomalies = sl.filter((s) => s.anomaly_flag);
  const feldpauschCount = sl.filter((s) => s.dbh_source === "feldpausch_fallback").length;
  const llmKnowledgeCount = sl.filter((s) => s.dbh_source === "llm_knowledge").length;
  const avg = avgCarbon(sl) ?? "—";
  const chartH = Math.max(200, sl.length * 30);
  const cview = annotationsView(project);
  const carbonChart = useMemo(() => carbonConfig(sl), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const densityChart = useMemo(() => densityConfig(sl), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const right: CSSProperties = { textAlign: "right" };
  const cell = (fs: string, align?: boolean): CSSProperties => ({ fontSize: fs, ...(align ? right : {}) });

  return (
    <>
      <Section title="Overview">
        <Grid>
          <Stat label="Top Species" value={top.species || "—"} valueStyle={{ fontSize: "0.9rem", fontStyle: "italic", color: "var(--forest-sage)" }}
            sub={top.species ? `Rank #${top.rank != null ? top.rank : 1} · ${Number(top.standing_tC_ha).toFixed(1)} tC/ha` : "no species with a carbon rank"} />
          <Stat label="Avg Standing Carbon" value={avg} sub={gated ? `tC/ha across the ${rows.length} species with a carbon rank` : "tC/ha across shortlist"} />
          <Stat label="Shortlist" value={sl.length} sub={gated ? `species, ${rows.length} with a carbon rank` : "ranked species"} />
          <Stat label="GBIF Pool" value={all.length} sub="total species found" />
          <Stat label="DBH — Feldpausch" value={feldpauschCount} valueStyle={{ color: "#2563eb" }} sub="equation-derived" />
          <Stat label="DBH — LLM Est." value={llmKnowledgeCount} valueStyle={{ color: "#c47f00" }} sub="parametric only" />
        </Grid>
      </Section>

      {anomalies.length > 0 && (
        <Section style={{ borderLeft: "3px solid #dc2626", paddingLeft: "1rem", background: "rgba(220,38,38,0.04)", borderRadius: "0 6px 6px 0" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#dc2626", marginBottom: "0.5rem" }}>⚠ {anomalies.length} species with anomalous DBH / height ratio</div>
          {anomalies.map((s, i) => (
            <div key={i} style={{ fontSize: "0.77rem", color: "var(--text-muted)", marginTop: 3 }}><em>{s.species}</em> — {s.anomaly_note}</div>
          ))}
          <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>Verify these measurements in the field before relying on the projections.</div>
        </Section>
      )}

      <Section title={<>Standing Carbon Potential — Shortlist <span style={{ fontWeight: 400, fontSize: "0.74rem", color: "var(--text-muted)", marginLeft: 6 }}>Chapman-Richards at projection horizon · Chave et al. 2014</span></>}>
        <ChartBox id="speciesCarbonChart" config={carbonChart} label="Standing carbon potential per species" height={chartH} />
      </Section>

      <Section title="Wood Density — Shortlist">
        <ChartBox id="speciesDensityChart" config={densityChart} label="Wood density per species" height={chartH} />
      </Section>

      <Section title={`Shortlist — ${sl.length} Species`}>
        <div style={{ overflowX: "auto" }}>
          <table className="modal-table" style={{ minWidth: 900 }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Species</th>
                <th style={right}>Standing C<br /><span style={TH_SUB}>(tC/ha) · b-max</span></th>
                <th style={right}>AGB (t/ha)<br /><span style={TH_SUB}>+ BGB</span></th>
                <th style={right}>Wood Density<br /><span style={TH_SUB}>(g/cm³)</span></th>
                <th>DBH avg (cm)<br /><span style={TH_SUB}>cons – opt · source</span></th>
                <th>Height avg (m)<br /><span style={TH_SUB}>cons – opt</span></th>
                <th>Growth Rate<br /><span style={TH_SUB}>k · source</span></th>
                <th style={right}>GBIF</th>
              </tr>
            </thead>
            <tbody>
              {sl.map((s, i) => (
                <tr key={i}>
                  <td>
                    <span style={{ display: "inline-flex", width: 22, height: 22, borderRadius: "50%", alignItems: "center", justifyContent: "center", fontSize: "0.68rem", fontWeight: 500, background: "rgba(46,139,87,0.1)", color: "var(--forest-sage)", flexShrink: 0 }}>
                      {s.rank != null ? s.rank : "—"}
                    </span>
                  </td>
                  <td style={{ minWidth: 140 }}>
                    <div style={{ fontStyle: "italic", fontSize: "0.82rem", fontWeight: 500, color: "var(--forest-deep)" }}>{s.species || "—"}</div>
                    <div style={{ marginTop: 3, display: "flex", flexWrap: "wrap", gap: 3 }}>
                      <DataBadge level={s.data_level} />
                      <SuitabilityBadge s={s} />
                      {"carbon_rankable" in s && !s.carbon_rankable && (
                        <span title="No carbon value from published sources: no carbon rank" style={{ ...PILL, alignItems: undefined, background: "rgba(180,83,9,0.1)", color: "#b45309" }}>Requires verification</span>
                      )}
                      {s.anomaly_flag && (
                        <span title={s.anomaly_note ?? ""} style={{ ...PILL, alignItems: undefined, background: "rgba(220,38,38,0.1)", color: "#dc2626" }}>⚠ Anomaly</span>
                      )}
                      <ShortlistBadge view={cview} name={s.species} />
                    </div>
                  </td>
                  <td style={right}>
                    <strong style={{ fontSize: "0.92rem", color: "var(--forest-deep)" }}>{f(s.standing_tC_ha, 1)}</strong>
                    <div style={{ ...MUTED_SM, marginTop: 1 }}>b-max {f(s.b_max, 1)}</div>
                  </td>
                  <td style={cell("0.81rem", true)}>
                    <div>{f(s.agb_t_ha, 1)}</div>
                    <div style={MUTED_SM}>+ {f(s.bgb_t_ha, 1)} BGB</div>
                  </td>
                  <td style={cell("0.82rem", true)}>{f(s.wood_density, 3)}</td>
                  <td style={cell("0.81rem")}>
                    {s.dbh_average_cm != null ? (
                      <>
                        <div><strong>{f(s.dbh_average_cm, 1)}</strong> cm</div>
                        <div style={MUTED_SM}>{f(s.dbh_conservative_cm, 1)} – {f(s.dbh_optimistic_cm, 1)}</div>
                        <div style={{ marginTop: 3 }}><DbhSourceBadge src={s.dbh_source} /></div>
                      </>
                    ) : "—"}
                  </td>
                  <td style={cell("0.81rem")}>
                    {s.height_average_m != null ? (
                      <>
                        <div><strong>{f(s.height_average_m, 1)}</strong> m</div>
                        <div style={MUTED_SM}>{f(s.height_conservative_m, 1)} – {f(s.height_optimistic_m, 1)} m</div>
                      </>
                    ) : "—"}
                  </td>
                  <td style={cell("0.81rem")}>
                    <div><GrowthBadge cls={s.growth_rate_class} confidence={s.growth_rate_confidence} /></div>
                    <div style={{ ...MUTED_SM, marginTop: 3 }}>k={s.k != null ? s.k : "—"} <span title={s.k_source || ""}>({kSourceLabel(s.k_source)})</span></div>
                  </td>
                  <td style={cell("0.82rem", true)}>{s.gbif_occurrences != null ? Number(s.gbif_occurrences).toLocaleString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: "0.75rem", display: "flex", flexWrap: "wrap", gap: 8, fontSize: "0.72rem", color: "var(--text-muted)" }}>
          <span style={{ fontWeight: 500, marginRight: 4 }}>DBH source:</span>
          <span style={{ padding: "2px 7px", borderRadius: 20, background: "rgba(26,150,83,0.1)", color: "#1a9653" }}>Text</span>
          extracted from ICRAF / Wikipedia
          <span style={{ padding: "2px 7px", borderRadius: 20, background: "rgba(59,130,246,0.1)", color: "#2563eb" }}>Feldpausch</span>
          inverted from height via Feldpausch et al. 2012
          <span style={{ padding: "2px 7px", borderRadius: 20, background: "rgba(240,165,0,0.12)", color: "#c47f00" }}>LLM est.</span>
          LLM parametric knowledge — not auditable
        </div>
        <div style={{ marginTop: "0.5rem", fontSize: "0.72rem", color: "var(--text-muted)" }}>
          <span style={{ fontWeight: 500, marginRight: 4 }}>Growth confidence:</span>{" "}
          ● explicit &nbsp; ◐ inferred &nbsp; ○ unknown
        </div>
      </Section>

      <ScreenSection d={d} />

      <AlsoPlanted view={cview} />

      <div className="modal-section">
        <div className="modal-section-title" style={{ cursor: "pointer", userSelect: "none" }} onClick={() => setPoolOpen((o) => !o)}>
          Full GBIF Species Pool — {all.length} species
          <span id="speciesPoolToggle" style={{ float: "right", fontSize: "0.75rem", color: "var(--forest-sage)" }}>{poolOpen ? "Hide ▴" : "Show ▾"}</span>
        </div>
        <div id="speciesPoolBody" style={{ display: poolOpen ? "block" : "none", overflowX: "auto", marginTop: "0.75rem" }}>
          <table className="modal-table" style={{ minWidth: 520 }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Species</th>
                <th style={right}>Wood Density</th>
                <th style={right}>DBH avg</th>
                <th style={right}>Height avg</th>
                <th style={right}>GBIF</th>
              </tr>
            </thead>
            <tbody>
              {all.map((s, i) => (
                <tr key={i}>
                  <td style={{ color: "var(--text-muted)", fontSize: "0.78rem" }}>{i + 1}</td>
                  <td style={{ fontStyle: "italic", fontSize: "0.81rem" }}>{s.species || "—"}</td>
                  <td style={cell("0.81rem", true)}>{f(s.wood_density, 3)}</td>
                  <td style={cell("0.81rem", true)}>{s.dbh_average_cm != null ? `${Number(s.dbh_average_cm).toFixed(1)} cm` : "—"}</td>
                  <td style={cell("0.81rem", true)}>{s.height_average_m != null ? `${Number(s.height_average_m).toFixed(1)} m` : "—"}</td>
                  <td style={cell("0.81rem", true)}>{s.gbif_occurrences != null ? Number(s.gbif_occurrences).toLocaleString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
