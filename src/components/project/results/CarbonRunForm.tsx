"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ChartConfiguration } from "chart.js";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { ProjectData } from "../data";
import { list } from "../format";
import { ChartBox, GRID, TICK } from "./ChartBox";

/** The carbon run form (static/js/project_detail_carbon_result.js config.formFn / payloadFn / endpoint). */
export const CARBON_ENDPOINT = "/api/analysis/add-carbon-sequestration";

/* Why a shortlisted species has no carbon rank (species_provenance.verification_reasons), in a few words. */
export function soReasons(sp: Record<string, any>): string {
  const words = list<Record<string, any>>(sp.requires_verification).map((r) => {
    const field = r.field === "height" ? "height" : "DBH";
    if (r.reason === "ceiling") return "stand biomass above the ceiling";
    if (r.reason === "allometry") return `${r.group || "not a tree"}: tree models do not apply`;
    if (r.reason === "source") {
      if (r.source_type === "llm_knowledge") return `${field} is a language-model estimate`;
      if (r.legacy && r.source_type === "llm_text") return `${field} read by a language model, never checked`;
      return `${field} has no published source`;
    }
    if (r.reason === "growth_class") return "growth class a language model may have assigned";
    return "no DBH or height";
  });
  const unique = [...new Set(words)];
  return unique.length ? ` (${unique.join("; ")})` : "";
}

/** The shortlist split as the form splits it: rankable species by rank, and those needing verification. */
export function shortlist(project: ProjectData) {
  const analyses = list<Record<string, any>>(project.analysis);
  const sp = analyses.find((a) => a.type === "Species" && a.status === "Completed");
  const short = list<Record<string, any>>(sp?.species_vcs_short_list);
  const gated = short.some((s) => s && "carbon_rankable" in s);
  const legacy: Record<string, any>[] = gated ? [] : [...short].sort((a, b) => (b.standing_tC_ha || 0) - (a.standing_tC_ha || 0)).map((s, i) => ({ ...s, rank: i + 1 }));
  const top = gated ? short.filter((s) => s.carbon_rankable && s.rank != null).sort((a, b) => a.rank - b.rank) : legacy.filter((s) => s.study_selectable !== false);
  const unranked = gated ? short.filter((s) => !s.carbon_rankable) : legacy.filter((s) => s.study_selectable === false);
  return { gated, top, unranked };
}

const eligibleHa = (project: ProjectData) =>
  list<Record<string, any>>(project.analysis).find((a) => a.type === "Eligibility" && a.status === "Completed")?.result?.eligibility_stats?.eligible_area_ha;

function Slider({ id, label, min, max, def, step, unit, value, onChange }: { id: string; label: string; min: number; max: number; def: number; step: number; unit?: string; value: string; onChange: (v: string) => void }) {
  const val = parseFloat(value);
  const pct = (val - min) / (max - min);
  const corr = 8 - pct * 16;
  return (
    <div style={{ marginBottom: "1.35rem" }}>
      <div style={{ textAlign: "center", fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: 22, lineHeight: 1.4 }}>
        Configure the <span style={{ color: "var(--forest-sage)", fontWeight: 500 }}>{label}</span>
        {unit && <> <span style={{ opacity: 0.65, fontWeight: 400 }}>({unit})</span></>}
      </div>
      <div style={{ position: "relative", paddingTop: 26 }}>
        <div id={`bbl_${id}`} style={{ position: "absolute", top: 0, left: `calc(${pct * 100}% + ${corr.toFixed(2)}px)`, transform: "translateX(-50%)", background: "var(--forest-sage)", color: "#fff", padding: "2px 9px", borderRadius: 5, fontSize: "0.73rem", fontWeight: 500, whiteSpace: "nowrap", pointerEvents: "none", lineHeight: 1.6 }}>
          {val}
        </div>
        <input type="range" id={id} min={min} max={max} value={value} step={step} style={{ width: "100%", accentColor: "var(--forest-sage)", cursor: "pointer", height: 5, borderRadius: 4 }} onChange={(e) => onChange(e.target.value)} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", color: "var(--text-muted)", marginTop: 5 }}>
        <span>{min}</span>
        <span style={{ color: "var(--forest-sage)", fontWeight: 500 }}>Default: {def}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

/** The live Chapman-Richards preview: per-ha cumulative sequestration as carbon_seq.py _compute_chapman_richards. */
export function previewSeries(bMax: number, k: number, shape: number, intercept: number, years: number) {
  const labels: number[] = [];
  const data: number[] = [];
  let prev = intercept;
  let cum = 0;
  for (let t = 1; t <= years; t++) {
    const biomass = bMax * Math.pow(1 - Math.exp(-k * t), shape) + intercept;
    cum += Math.max(biomass - prev, 0);
    prev = biomass;
    labels.push(t);
    data.push(parseFloat(cum.toFixed(3)));
  }
  return { labels, data };
}

function previewConfig(v: Record<string, string>): ChartConfiguration {
  const { labels, data } = previewSeries(parseFloat(v.rf_b_max) || 150, parseFloat(v.rf_k) || 0.05, parseFloat(v.rf_shape) || 1.5, parseFloat(v.rf_intercept) || 0, parseInt(v.rf_projection_years) || 40);
  return {
    type: "line",
    data: { labels, datasets: [{ label: "Cumulative CO₂e/ha", data, borderColor: "rgba(46,139,87,0.9)", backgroundColor: "rgba(46,139,87,0.08)", borderWidth: 2, pointRadius: 2, pointHoverRadius: 4, tension: 0.35, fill: true }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 0 },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => `${ctx.parsed.y?.toFixed(2)} tCO₂e/ha (cumulative)` } } },
      scales: {
        x: { title: { display: true, text: "Years", font: { size: 10 }, color: TICK }, ticks: { color: TICK, font: { size: 9 }, maxTicksLimit: 12 }, grid: { color: GRID } },
        y: { title: { display: true, text: "Cumulative Carbon (tCO₂e/ha)", font: { size: 10 }, color: TICK }, ticks: { color: TICK, font: { size: 10 } }, grid: { color: GRID }, beginAtZero: true },
      },
    },
  };
}

const SUBHEAD: CSSProperties = { fontSize: "0.67rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--forest-sage)", fontWeight: 500, padding: "0.65rem 0", borderTop: "1px solid var(--line)" };
const WARN_BOX: CSSProperties = { background: "#fff3cd", border: "1px solid #ffc107", borderRadius: 8, padding: "0.75rem 1rem", fontSize: "0.8rem", color: "#856404" };
const TOTALS: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.81rem", color: "var(--forest-deep)", padding: "0.45rem 0.25rem", borderTop: "1px solid var(--line)" };

const DEFAULTS: Record<string, string> = {
  rf_growth_model: "ipcc_tier1",
  rf_projection_years: "40",
  rf_planting_area: "",
  rf_b_max: "150",
  rf_k: "0.05",
  rf_shape: "1.5",
  rf_intercept: "0",
  rf_so_trees_per_ha: "400",
  rf_so_stand_density: "0.20",
  rf_us_trees_per_ha: "400",
  rf_us_stand_density: "0.20",
};

type UsEntry = { name: string; commonName: string; id: string; area: string };

export function CarbonRunForm({ project, onPayload, fetcher = fetch }: { project: ProjectData; onPayload: (build: () => Record<string, unknown>) => void; fetcher?: typeof fetch }) {
  const { gated, top, unranked } = useMemo(() => shortlist(project), [project]);
  const hasSpecies = top.length > 0;
  const eligHa = eligibleHa(project);
  const [v, setV] = useState<Record<string, string>>(DEFAULTS);
  const set = (k: string) => (val: string) => setV((o) => ({ ...o, [k]: val }));
  const [so, setSo] = useState<Record<number, { on: boolean; area: string }>>({});
  const [us, setUs] = useState<UsEntry[]>([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ items: any[]; error?: string } | null>(null);
  const model = v.rf_growth_model;

  // The payload is read from the form's current values, as payloadFn reads the DOM at submit time.
  const state = useRef({ v, so, us, top });
  state.current = { v, so, us, top };
  useEffect(() => {
    onPayload(() => buildPayload(project._id, state.current.v, state.current.top, state.current.so, state.current.us));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Option 4 search, debounced 280 ms.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults(null); return; }
    const t = setTimeout(async () => {
      try {
        const res = await fetcher(`/api/analysis/species-catalog/search?q=${encodeURIComponent(term)}&limit=10`, { headers: {} });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.detail || json?.message || `Search failed (${res.status})`);
        setResults({ items: json.data || [] });
      } catch (e) {
        setResults({ items: [], error: (e as Error).message || "Search failed" });
      }
    }, 280);
    return () => clearTimeout(t);
  }, [q, fetcher]);

  const preview = useMemo(() => (model === "chapman_richards" ? previewConfig(v) : null), [model, v]);

  const changeModel = (m: string) => {
    set("rf_growth_model")(m);
    if (m !== "user_selected_species") setUs([]);
  };

  const areaIn = parseFloat(v.rf_planting_area || "");
  const eligNum = eligHa != null ? parseFloat(eligHa || 0) : null;
  const showWarn = !isNaN(areaIn) && eligNum != null && areaIn > eligNum;

  const soCount = Object.values(so).filter((x) => x.on).length;
  const soTotal = Object.values(so).reduce((t, x) => { const n = parseFloat(x.area || "0"); return x.on && !isNaN(n) ? t + n : t; }, 0);
  const usTotal = us.reduce((t, e) => { const n = parseFloat(e.area || "0"); return isNaN(n) ? t : t + n; }, 0);

  const pick = (sp: any) => {
    setQ("");
    setResults(null);
    const name = sp.species_name || "";
    setUs((l) => (l.some((e) => e.name === name) ? l : [...l, { name, commonName: sp.common_name || "", id: sp._id || "", area: "" }]));
  };

  return (
    <>
      <div className="fg">
        <label>Growth Model</label>
        <select id="rf_growth_model" value={model} onChange={(e) => changeModel(e.target.value)}>
          <option value="ipcc_tier1">Option 1 — IPCC Tier-1 (secondary-forest rates, ≤20 yr then &gt;20 yr)</option>
          <option value="chapman_richards">Option 2 — Chapman-Richards (manual params)</option>
          <option value="species_optimized" disabled={!hasSpecies} title={hasSpecies ? undefined : unranked.length ? "No shortlisted species has a carbon value from published sources" : "Run Species Selection analysis first"}>
            Option 3 — Species-Optimized{hasSpecies ? "" : unranked.length ? " (no species with sourced values yet)" : " (requires Species analysis)"}
          </option>
          <option value="user_selected_species">Option 4 — User-Selected Species (from catalog)</option>
        </select>
        <div className="fg-hint">
          Tier-1 uses IPCC lookup tables. Chapman-Richards lets you set parameters manually. Species-Optimized derives parameters from your completed species selection analysis. User-Selected lets you pick any species from the catalog.
        </div>
      </div>

      <Slider id="rf_projection_years" label="projection years" min={1} max={100} def={40} step={1} value={v.rf_projection_years} onChange={set("rf_projection_years")} />

      <div className="fg" style={{ marginTop: "0.5rem" }}>
        <label style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          Planting Area Override (ha)
          <span style={{ fontSize: "0.68rem", fontWeight: 400, color: "var(--text-muted)", background: "rgba(0,0,0,0.06)", borderRadius: 4, padding: "1px 6px" }}>optional</span>
        </label>
        <input type="number" id="rf_planting_area" min="0.1" step="1" placeholder="Leave blank to use system-resolved area" style={{ width: "100%", boxSizing: "border-box" }} value={v.rf_planting_area} onChange={(e) => set("rf_planting_area")(e.target.value)} />
        <div className="fg-hint">
          {eligHa != null ? (
            <>System will use eligible area: <strong>{Number(eligHa).toFixed(2)} ha</strong> from eligibility analysis. Enter a value to override.</>
          ) : (
            "No eligibility analysis found — system will use full AOI area. Enter a value to override."
          )}
        </div>
        <div id="rf_area_warning" style={{ display: showWarn ? "block" : "none", marginTop: "0.4rem", background: "#fff3cd", border: "1px solid #ffc107", borderRadius: 7, padding: "0.5rem 0.75rem", fontSize: "0.78rem", color: "#856404" }}>
          {showWarn && `⚠ Specified area (${areaIn.toFixed(2)} ha) exceeds eligible area (${eligNum!.toFixed(2)} ha). Carbon projections may overstate potential.`}
        </div>
      </div>

      <div id="rf_cr_fields" style={{ display: model === "chapman_richards" ? "block" : "none", marginTop: "0.25rem" }}>
        <div style={{ ...SUBHEAD, marginBottom: "0.25rem" }}>Chapman-Richards Parameters</div>
        <Slider id="rf_b_max" label="maximum achievable biomass" min={1} max={400} def={150} step={1} unit="tCO₂e/ha" value={v.rf_b_max} onChange={set("rf_b_max")} />
        <Slider id="rf_k" label="growth rate (k)" min={0.001} max={0.2} def={0.05} step={0.001} value={v.rf_k} onChange={set("rf_k")} />
        <Slider id="rf_shape" label="shape" min={0.1} max={3.0} def={1.5} step={0.1} value={v.rf_shape} onChange={set("rf_shape")} />
        <Slider id="rf_intercept" label="intercept" min={0} max={50} def={0} step={0.5} unit="tCO₂e/ha" value={v.rf_intercept} onChange={set("rf_intercept")} />
        <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.25rem", background: "rgba(46,139,87,0.05)", borderRadius: 7, padding: "0.55rem 0.75rem" }}>
          B(t) = b_max × (1 − e<sup>−k·t</sup>)<sup>shape</sup> + intercept
        </div>
        <div style={{ marginTop: "1rem", border: "1px solid var(--line)", borderRadius: 10, padding: "0.5rem", background: "#fff", boxSizing: "border-box" }}>
          <ChartBox id="rf_cr_preview_chart" config={preview} height={220 - 16} label="Live Chapman-Richards growth curve preview" />
        </div>
      </div>

      <div id="rf_so_fields" style={{ display: model === "species_optimized" ? "block" : "none", marginTop: "0.25rem" }}>
        <div style={{ ...SUBHEAD, marginBottom: "0.5rem" }}>Select Species &amp; Planting Area</div>
        {hasSpecies ? (
          <>
            <div className="fg-hint" style={{ marginBottom: "0.75rem" }}>
              Check species to include them in the projection. Enter each species&apos; planting area (ha). Parameters are derived from your species analysis.
            </div>
            <div id="rf_so_species_list">
              {top.map((sp) => {
                const rank = sp.rank;
                const row = so[rank] ?? { on: false, area: "" };
                const bMaxTco2 = sp.b_max != null ? ((sp.b_max * 44) / 12).toFixed(1) : "—";
                return (
                  <div key={rank} className="so-sp-row" id={`so_row_${rank}`} data-species={sp.species || ""} style={{ border: "1px solid var(--line)", borderRadius: 9, padding: "0.7rem 0.9rem", marginBottom: "0.45rem", background: row.on ? "rgba(46,139,87,0.05)" : "#fff", transition: "background 0.15s" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
                      <input type="checkbox" id={`so_chk_${rank}`} checked={row.on} onChange={(e) => setSo((o) => ({ ...o, [rank]: { ...row, on: e.target.checked } }))} style={{ width: 15, height: 15, accentColor: "var(--forest-sage)", cursor: "pointer", flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontStyle: "italic", fontWeight: 500, fontSize: "0.87rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {rank}. {sp.species || "Unknown"}
                        </div>
                        <div style={{ fontSize: "0.71rem", color: "var(--text-muted)", marginTop: 2 }}>
                          tC/ha: <strong>{sp.standing_tC_ha ?? "?"}</strong> &nbsp;·&nbsp; b_max→tCO₂e: <strong>{bMaxTco2}</strong> &nbsp;·&nbsp; k: <strong>{sp.k ?? "?"}</strong>
                          {sp.k_source && <> <span style={{ opacity: 0.7 }}>({sp.k_source})</span></>}
                        </div>
                      </div>
                      <div style={{ flexShrink: 0 }}>
                        <input type="number" id={`so_area_${rank}`} min="0.1" step="1" placeholder="ha" disabled={!row.on} value={row.area} onChange={(e) => setSo((o) => ({ ...o, [rank]: { ...row, area: e.target.value } }))} style={{ width: 90, textAlign: "right", padding: "5px 8px", border: "1px solid var(--line)", borderRadius: 6, fontSize: "0.83rem", opacity: row.on ? 1 : 0.35, transition: "opacity 0.15s", background: "var(--bg)" }} />
                      </div>
                    </div>
                  </div>
                );
              })}
              {unranked.map((sp, i) => (
                <div key={`u${i}`} className="so-sp-row so-sp-unranked" style={{ border: "1px dashed var(--line)", borderRadius: 9, padding: "0.6rem 0.9rem", marginBottom: "0.45rem", background: "var(--bg)", opacity: 0.75 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
                    <input type="checkbox" disabled title="Requires verification" style={{ width: 15, height: 15, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontStyle: "italic", fontWeight: 500, fontSize: "0.85rem" }}>{sp.species || "Unknown"}</div>
                      <div style={{ fontSize: "0.71rem", color: "var(--text-muted)", marginTop: 2 }}>Requires verification: no carbon value from published sources{soReasons(sp)}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ ...TOTALS, marginTop: "0.25rem" }}>
              <span>Selected: <strong id="so_count">{soCount}</strong> species</span>
              <span>Total area: <strong id="so_total_area">{soTotal.toFixed(1)}</strong> ha</span>
            </div>
            <div style={{ marginTop: "0.75rem" }}>
              <Slider id="rf_so_trees_per_ha" label="trees per hectare" min={100} max={1000} def={400} step={50} value={v.rf_so_trees_per_ha} onChange={set("rf_so_trees_per_ha")} />
              <Slider id="rf_so_stand_density" label="stand density correction" min={0.1} max={1.0} def={0.2} step={0.05} value={v.rf_so_stand_density} onChange={set("rf_so_stand_density")} />
            </div>
          </>
        ) : unranked.length ? (
          <div style={WARN_BOX}>
            No shortlisted species has a carbon value from published sources yet: every one requires verification. The IPCC Tier-1 projection (Option 1) is the default.
            {!gated && " This shortlist was computed before sources were checked; re-running the species analysis checks them."}
          </div>
        ) : (
          <div style={WARN_BOX}>No completed species analysis found for this project. Run the Species Selection analysis first, then return here to use Option 3.</div>
        )}
      </div>

      <div id="rf_us_fields" style={{ display: model === "user_selected_species" ? "block" : "none", marginTop: "0.25rem" }}>
        <div style={{ ...SUBHEAD, marginBottom: "0.5rem" }}>User-Selected Species</div>
        <div className="fg">
          <label>Search &amp; Add Species</label>
          <div style={{ position: "relative" }}>
            <input type="text" id="rf_us_search" placeholder="Type scientific or common name…" autoComplete="off" style={{ width: "100%", boxSizing: "border-box" }} value={q} onChange={(e) => setQ(e.target.value)} />
            <div id="rf_us_dropdown" style={{ display: results ? "block" : "none", position: "absolute", top: "100%", left: 0, right: 0, background: "#fff", border: "1px solid var(--line)", borderRadius: "0 0 8px 8px", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", zIndex: 100, maxHeight: 220, overflowY: "auto", fontSize: "0.82rem" }}>
              {results?.error ? (
                <div role="alert" style={{ padding: "0.5rem 0.75rem", color: "var(--text-muted)" }}>{results.error}</div>
              ) : results && !results.items.length ? (
                <div style={{ padding: "0.5rem 0.75rem", color: "var(--text-muted)" }}>No results</div>
              ) : (
                results?.items.map((sp, i) => (
                  <div key={sp._id || i} className="rf-us-option" style={{ padding: "0.5rem 0.75rem", cursor: "pointer", borderBottom: "1px solid var(--line)" }} onMouseDown={(e) => { e.preventDefault(); pick(sp); }} onMouseOver={(e) => { e.currentTarget.style.background = "rgba(46,139,87,0.07)"; }} onMouseOut={(e) => { e.currentTarget.style.background = ""; }}>
                    <span style={{ fontStyle: "italic", fontWeight: 500 }}>{sp.species_name || "—"}</span>
                    {sp.common_name && <> — <span style={{ color: "var(--text-muted)", fontSize: "0.78rem" }}>{sp.common_name}</span></>}
                    <span style={{ float: "right", fontSize: "0.72rem", color: "var(--text-muted)" }}>{sp.wood_density ? `WD:${sp.wood_density}` : ""}</span>
                  </div>
                ))
              )}
            </div>
          </div>
          <div className="fg-hint">Click a result to add it to the planting list below.</div>
        </div>
        <div id="rf_us_list" style={{ marginTop: "0.5rem" }}>
          {us.map((entry, idx) => (
            <div key={entry.name} className="us-sp-row" id={`us_row_${idx}`} style={{ border: "1px solid var(--line)", borderRadius: 9, padding: "0.65rem 0.9rem", marginBottom: "0.4rem", background: "#fff" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontStyle: "italic", fontWeight: 500, fontSize: "0.87rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{entry.name}</div>
                  {entry.commonName && <div style={{ fontSize: "0.71rem", color: "var(--text-muted)", marginTop: 1 }}>{entry.commonName}</div>}
                </div>
                <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <input type="number" id={`rf_us_area_${idx}`} min="0.1" step="1" placeholder="Area (ha)" value={entry.area} onChange={(e) => setUs((l) => l.map((x, j) => (j === idx ? { ...x, area: e.target.value } : x)))} style={{ width: 100, textAlign: "right", padding: "5px 8px", border: "1px solid var(--line)", borderRadius: 6, fontSize: "0.83rem", background: "var(--bg)" }} />
                  <button type="button" onClick={() => setUs((l) => l.filter((_, j) => j !== idx))} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: "1.1rem", lineHeight: 1, padding: "2px 4px" }} title="Remove">×</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div id="rf_us_totals" style={{ ...TOTALS, display: us.length ? "flex" : "none", marginTop: "0.1rem" }}>
          <span>Added: <strong id="rf_us_count">{us.length}</strong> species</span>
          <span>Total area: <strong id="rf_us_total_area">{usTotal.toFixed(1)}</strong> ha</span>
        </div>
        <div style={{ marginTop: "0.75rem" }}>
          <Slider id="rf_us_trees_per_ha" label="trees per hectare" min={100} max={1000} def={400} step={50} value={v.rf_us_trees_per_ha} onChange={set("rf_us_trees_per_ha")} />
          <Slider id="rf_us_stand_density" label="stand density correction" min={0.1} max={1.0} def={0.2} step={0.05} value={v.rf_us_stand_density} onChange={set("rf_us_stand_density")} />
        </div>
      </div>
    </>
  );
}

/** payloadFn: exactly the body the original posts to CARBON_ENDPOINT. */
export function buildPayload(projectId: string, v: Record<string, string>, top: Record<string, any>[], so: Record<number, { on: boolean; area: string }>, us: UsEntry[]): Record<string, unknown> {
  const model = v.rf_growth_model || "ipcc_tier1";
  const payload: Record<string, unknown> = { project_id: projectId, projection_years: parseInt(v.rf_projection_years) || 40, growth_model: model };
  const area = v.rf_planting_area;
  if (area && parseFloat(area) > 0) payload.planting_area_ha = parseFloat(area);
  if (model === "chapman_richards")
    payload.chapman_richards = { b_max: parseFloat(v.rf_b_max), k: parseFloat(v.rf_k), shape: parseFloat(v.rf_shape), intercept: parseFloat(v.rf_intercept || "0") };
  if (model === "species_optimized") {
    payload.trees_per_ha = parseInt(v.rf_so_trees_per_ha || "400");
    payload.stand_density_correction = parseFloat(v.rf_so_stand_density || "0.20");
    const selections: Record<string, unknown>[] = [];
    for (const sp of top) {
      const row = so[sp.rank];
      if (!row?.on) continue;
      const area_ha = parseFloat(row.area || "0");
      const species = sp.species || undefined;
      if (area_ha > 0) selections.push(species ? { rank: sp.rank, area_ha, species } : { rank: sp.rank, area_ha });
    }
    if (selections.length > 0) payload.species_selections = selections;
  }
  if (model === "user_selected_species") {
    payload.trees_per_ha = parseInt(v.rf_us_trees_per_ha || "400");
    payload.stand_density_correction = parseFloat(v.rf_us_stand_density || "0.20");
    const sels = us.map((e) => { const area_ha = parseFloat(e.area || "0"); return area_ha > 0 ? { species_name: e.name, area_ha } : null; }).filter(Boolean);
    if (sels.length > 0) payload.user_species_selections = sels;
    else if (us.length > 0) payload.selected_species_name = us[0].name;
  }
  return payload;
}
