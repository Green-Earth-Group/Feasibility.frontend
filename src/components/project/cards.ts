import type { AnalysisDoc, ProjectData } from "./data";
import { esc, fmtHa, fmtNum, fmtPct01, humanise, list, num, obj, plural } from "./format";

/**
 * The analysis cards (static/js/project_detail.js and each project_detail_*_result.js config): title, icon,
 * the four figures of a completed card, and the endpoint that runs it. Summary values are HTML (escaped here).
 */
export interface Stat {
  label: string;
  value: string;
}
export interface CardConfig {
  key: string;
  title: string;
  subtitle: string;
  iconClass: string;
  icon: string;
  summary: (d: AnalysisDoc) => Stat[];
  endpoint?: string;
  adminOnlyActions?: boolean;
  isStudy?: boolean;
}

const svg = (body: string, extra = "") => `<svg viewBox="0 0 20 20" fill="none"${extra}>${body}</svg>`;

function seasonMeans(stats: unknown, field: string): Record<string, number | null> {
  const buckets: Record<string, number[]> = { DJF: [], MAM: [], JJA: [], SON: [] };
  for (const r of list<Record<string, number & string>>(stats)) if (buckets[r.season]) buckets[r.season].push(r[field]);
  const out: Record<string, number | null> = {};
  for (const [s, vals] of Object.entries(buckets)) out[s] = vals.length ? parseFloat((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null;
  return out;
}

const carbonRows = (rows: unknown) => list<Record<string, unknown>>(rows).filter((s) => s && s.standing_tC_ha != null && !("carbon_rankable" in s && !s.carbon_rankable));
const fixed = (x: unknown, dp: number, unit: string) => (x != null ? `${Number(x).toFixed(dp)}${unit}` : "—");

export const CARBON: CardConfig = {
  key: "CarbonSequestration",
  title: "Carbon Sequestration",
  subtitle: "IPCC Tier-1 / Chapman-Richards",
  iconClass: "rose",
  icon: svg('<path d="M3 16l4-6 4 3 3-5 3 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 16h14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'),
  endpoint: "/api/analysis/add-carbon-sequestration",
  summary: (d) => {
    const s = obj(d.carbon_seq_stats);
    const c = obj(s.cumulative);
    const model = s.growth_model || "ipcc_tier1";
    let rate: Stat;
    if (model === "user_selected_species") {
      const rows = s.user_species_selections || (s.selected_species ? [s.selected_species] : []);
      rate = rows.length > 1 ? { label: "Species", value: `${rows.length} species blended` } : { label: "Species", value: rows[0]?.species || "—" };
    } else if (model === "species_optimized") {
      const sels = s.species_selections;
      if (sels && sels.length > 1) rate = { label: "Species", value: `${sels.length} species blended` };
      else {
        const sp = (sels && sels[0]) || s.top_species || {};
        rate = { label: "Species", value: sp.species ? `${sp.species}` : "—" };
      }
    } else if (model === "chapman_richards") {
      rate = { label: "b_max", value: s.chapman_richards?.b_max != null ? `${s.chapman_richards.b_max} tCO₂e/ha` : "—" };
    } else {
      rate =
        s.rate_after_young_tCO2e_ha != null
          ? { label: "Tier-1 rates", value: `${s.base_rate_tCO2e_ha} → ${s.rate_after_young_tCO2e_ha} tCO₂e/ha/yr` }
          : { label: "Base Rate", value: s.base_rate_tCO2e_ha != null ? `${s.base_rate_tCO2e_ha} tCO₂e/ha/yr` : "—" };
    }
    return [
      { label: "Avg (cum.)", value: fixed(c.avg_MtCO2e, 2, " MtCO₂e") },
      { label: "Low estimate", value: fixed(c.low_MtCO2e, 2, " MtCO₂e") },
      { label: "High estimate", value: fixed(c.high_MtCO2e, 2, " MtCO₂e") },
      rate,
    ];
  },
};

function comparablesSummary(d: AnalysisDoc): Stat[] {
  const r = obj(d && d.result);
  const disclosure = obj(r.disclosure);
  const listed = num(disclosure.n_listed) != null ? num(disclosure.n_listed)! : list(r.comparables).length;
  const sameCountry = num(disclosure.n_same_country);
  const iso = (r.query && r.query.site_country_iso3) || "";
  if (r.outcome === "registry_unavailable")
    return [{ label: "Status", value: "Registry unavailable" }, { label: "Reason", value: humanise(r.outcome_reason || "unknown") }];
  if (r.outcome === "no_comparables") {
    const near = list<Record<string, unknown>>(r.closest)[0];
    return [
      { label: "Similar", value: "None above threshold" },
      { label: "Closest", value: near ? `${esc(near.name)} ${near.similarity != null ? fmtPct01(near.similarity) : ""}` : "—" },
    ];
  }
  const top = list<Record<string, unknown>>(r.comparables).find((c) => c && !c.possible_same_project);
  const sp = obj(r.aggregates && r.aggregates.species);
  const cb = obj(r.aggregates && r.aggregates.carbon);
  const delivery = num(cb.pooled) != null ? cb.pooled : obj(cb.delivery_ratio).median;
  const nCompared = obj(cb.states).compared;
  return [
    { label: "Similar", value: `${fmtNum(listed)}${iso && sameCountry != null ? ` (${fmtNum(sameCountry)} in ${esc(iso)})` : ""}` },
    { label: "Closest", value: top ? `${esc(top.name)} ${top.similarity != null ? fmtPct01(top.similarity) : ""}` : "—" },
    { label: "Species lists", value: sp.state === "not_applicable" ? "Not applicable" : `${fmtNum(sp.lists_with_species || 0)} of ${fmtNum(sp.n_projects_considered || 0)}` },
    { label: "Delivery", value: num(delivery) != null ? `${fmtPct01(delivery)}${nCompared ? ` <span class="cmp-muted">(${plural(nCompared, "project")})</span>` : ""}` : "—" },
  ];
}

export const COMPARABLES: CardConfig = {
  key: "Comparables",
  title: "Similar Projects",
  subtitle: "What works in similar landscapes",
  iconClass: "teal",
  icon: svg('<circle cx="6" cy="7" r="3" stroke="currentColor" stroke-width="1.4"/><circle cx="14" cy="7" r="3" stroke="currentColor" stroke-width="1.4"/><path d="M2.5 16c.6-2.4 2-3.6 3.5-3.6S8.9 13.6 9.5 16M10.5 16c.6-2.4 2-3.6 3.5-3.6s2.9 1.2 3.5 3.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>', ' aria-hidden="true"'),
  endpoint: "/api/analysis/add-comparables",
  adminOnlyActions: true,
  summary: comparablesSummary,
};

/** The cards always shown, in order (ANALYSIS_CONFIG). */
export const BASE_CARDS: CardConfig[] = [
  {
    key: "Eligibility",
    title: "Eligibility",
    subtitle: "Forest cover & deforestation",
    iconClass: "green",
    icon: svg('<path d="M7 10l3 3 5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.4"/>'),
    endpoint: "/api/analysis/add-eligibility-analysis",
    summary: (d) => {
      const s = obj(d.result?.eligibility_stats);
      const f = obj(d.result?.forest_cover_stats?.percent);
      const w = obj(d.result?.wetland_stats);
      return [
        { label: "Eligible Area", value: fmtHa(s.eligible_area_ha) },
        { label: "Eligible %", value: `${(s.eligible_pct || 0).toFixed(1)}%` },
        { label: "Forest Cover", value: `${(f.forest || 0).toFixed(1)}%` },
        { label: "Wetlands", value: fmtHa(w.wetlands_ha) },
      ];
    },
  },
  {
    key: "Topography",
    title: "Topography",
    subtitle: "Elevation, slope & aspect",
    iconClass: "clay",
    icon: svg('<path d="M2 16l5-7 4 4 3-5 4 8H2z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    endpoint: "/api/analysis/add-topography-analysis",
    summary: (d) => {
      const e = obj(d.elevation_stats);
      const sl = obj(d.slope_stats);
      const ss = obj(sl.stats);
      return [
        { label: "Mean Elevation", value: fixed(e.mean_elevation_m, 0, " m") },
        { label: "Elevation Range", value: `${e.min_elevation_m ?? "—"}–${e.max_elevation_m ?? "—"} m` },
        { label: "Mean Slope", value: fixed(ss.slope_mean, 1, "°") },
        { label: "Slope Verdict", value: sl.verdict || "—" },
      ];
    },
  },
  {
    key: "Climatology",
    title: "Climatology",
    subtitle: "Precipitation & temperature",
    iconClass: "teal",
    icon: svg('<path d="M10 3v2M10 15v2M5 5l1.4 1.4M13.6 13.6L15 15M3 10h2M15 10h2 M5 15l1.4-1.4M13.6 6.4L15 5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="10" cy="10" r="3.5" stroke="currentColor" stroke-width="1.4"/>'),
    endpoint: "/api/analysis/add-climatology-analysis",
    summary: (d) => {
      const pm = seasonMeans(d.precipitation_stats?.stats, "precipitation");
      const tm = seasonMeans(d.temperature_stats?.stats, "temperature");
      return [
        { label: "Avg Rain (DJF)", value: fixed(pm.DJF, 0, " mm") },
        { label: "Avg Rain (MAM)", value: fixed(pm.MAM, 0, " mm") },
        { label: "Avg Temp (DJF)", value: fixed(tm.DJF, 1, "°C") },
        { label: "Avg Temp (SON)", value: fixed(tm.SON, 1, "°C") },
      ];
    },
  },
  {
    key: "LULC",
    title: "Land Use / Land Cover",
    subtitle: "Dynamic World classification",
    iconClass: "violet",
    icon: svg('<rect x="2" y="2" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.4"/><rect x="11" y="2" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.4"/><rect x="2" y="11" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.4"/><rect x="11" y="11" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.4"/>'),
    endpoint: "/api/analysis/add-lulc-analysis",
    summary: (d) => {
      const stats = obj(d.result?.lulc_stats);
      const dom = obj(stats.dominant_class);
      const chg = obj(d.result?.lulc_time_series?.change);
      const loss = Object.values(chg).find((c) => c.direction === "loss" && c.change_ha < 0);
      return [
        { label: "Dominant Class", value: dom.label || "—" },
        { label: "Dominant %", value: fixed(dom.pct, 1, "%") },
        { label: "Tree Loss", value: loss ? fmtHa(Math.abs(loss.change_ha)) : "—" },
        { label: "Analysis Year", value: stats.year || "—" },
      ];
    },
  },
  {
    key: "Soil",
    title: "Soil Analysis",
    subtitle: "Carbon stock & texture",
    iconClass: "amber",
    icon: svg('<path d="M3 16c2-2 4-3 7-3s5 1 7 3M10 13V6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M7 9c0-1.657 1.343-3 3-3s3 1.343 3 3" stroke="currentColor" stroke-width="1.3"/>'),
    endpoint: "/api/analysis/add-soil-analysis",
    summary: (d) => {
      const sc = obj(d.soil_carbon_stats);
      const st = obj(d.soil_texture_stats);
      return [
        { label: "Mean SOC", value: sc.mean_soc_g_kg != null ? `${sc.mean_soc_g_kg} g/kg` : "—" },
        { label: "Carbon Stock", value: sc.carbon_stock_mean_mg_ha != null ? `${sc.carbon_stock_mean_mg_ha} Mg/ha` : "—" },
        { label: "SOC Class", value: sc.dominant_class?.label || "—" },
        { label: "Texture", value: st.dominant_class?.label || "—" },
      ];
    },
  },
  {
    key: "Species",
    title: "Species Selection",
    subtitle: "GBIF occurrence & species shortlist",
    iconClass: "green",
    icon: svg('<path d="M10 3c0 7-6 10-6 10h12S10 10 10 3z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M10 13v4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'),
    endpoint: "/api/analysis/add-specific-species",
    summary: (d) => {
      const shortList = list(d.species_vcs_short_list);
      const top = (carbonRows(shortList)[0] || {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      return [
        { label: "Top Species", value: top.species ? String(top.species).split(" ").slice(0, 2).join(" ") : "—" },
        { label: "Top Carbon", value: fixed(top.standing_tC_ha, 1, " tC/ha") },
        { label: "Shortlist", value: `${shortList.length} species` },
        { label: "Total Found", value: `${list(d.species).length} species` },
      ];
    },
  },
  CARBON,
];

export const GROWTH_MODEL_LABELS: Record<string, string> = {
  ipcc_tier1: "IPCC Tier-1",
  chapman_richards: "Chapman-Richards",
  species_optimized: "Species-optimized",
  user_selected_species: "User-specified species",
};

/* ── The project's analyses, keyed as the page keys them ── */
export interface Board {
  analyses: Record<string, AnalysisDoc>;
  studies: AnalysisDoc[];
  cards: CardConfig[];
}

const isAdmin = (p: ProjectData) => p.viewer_audience === "admin";

/** The analyses by type, the selected carbon study laid over the baseline, and the cards this viewer gets. */
export function board(p: ProjectData): Board {
  const analyses: Record<string, AnalysisDoc> = {};
  for (const a of p.analysis ?? []) analyses[a.type] = a;
  const sel = p.selected_carbon_study_id;
  if (sel) {
    const doc = (p.analysis ?? []).find((a) => a && String(a._id) === String(sel));
    if (doc && doc.carbon_seq_stats && analyses.CarbonSequestration)
      analyses.CarbonSequestration = { ...analyses.CarbonSequestration, carbon_seq_stats: doc.carbon_seq_stats, growth_model: doc.growth_model };
  }
  const cards = [...BASE_CARDS];
  if (p.comparables_visible && (isAdmin(p) || analyses.Comparables)) cards.push(COMPARABLES);
  return { analyses, studies: (p.analysis ?? []).filter((a) => a.type === "CarbonSequestrationStudy"), cards };
}

export function studyCard(doc: AnalysisDoc): CardConfig {
  const model = GROWTH_MODEL_LABELS[doc.growth_model] || doc.growth_model || "Carbon study";
  return { ...CARBON, key: `study:${doc._id}`, title: doc.study_label || model, subtitle: `${model} · ${doc.projection_years || 40}-yr`, isStudy: true, endpoint: undefined };
}

/** The baseline carbon card names its actual growth model. */
export function shownCard(cfg: CardConfig, data: AnalysisDoc | undefined): CardConfig {
  if (cfg.key !== "CarbonSequestration") return cfg;
  const model = data?.growth_model || data?.carbon_seq_stats?.growth_model;
  if (!model) return cfg;
  const yrs = data?.carbon_seq_stats?.projection_years || data?.projection_years || 40;
  return { ...cfg, subtitle: `${GROWTH_MODEL_LABELS[model] || model} · ${yrs}-yr` };
}

/** The cards that count: every one, except Similar Projects while it has no analysis. */
export const activeCards = (b: Board) => b.cards.filter((c) => c.key !== "Comparables" || b.analyses.Comparables);

/* ── Report readiness: analyses weighted by how long they take (85%), then the report (15%) ── */
const WEIGHTS: Record<string, number> = { Climatology: 10, Species: 4, LULC: 2, Soil: 2, CarbonSequestration: 2, Eligibility: 1, Topography: 1, Comparables: 1 };
const weight = (k: string) => WEIGHTS[k] ?? 1;

export function progress(b: Board, p: ProjectData): { pct: number; label: string } {
  const cards = activeCards(b);
  const total = cards.reduce((s, c) => s + weight(c.key), 0);
  const settled = cards.reduce((s, c) => {
    const st = b.analyses[c.key]?.status;
    return st === "Completed" || st === "Failed" ? s + weight(c.key) : s;
  }, 0);
  const analysesFrac = total ? settled / total : 0;
  const reportFrac = p.report_status === "Completed" || p.intro_report_md ? 1 : p.report_status === "Generating" ? 0.5 : 0;
  const pct = Math.round(Math.min(100, (0.85 * analysesFrac + 0.15 * reportFrac) * 100));
  const label = pct >= 100 ? "Report ready" : reportFrac > 0 ? "Generating report…" : analysesFrac > 0 ? "Running analyses…" : "Queued…";
  return { pct, label };
}

/** Work that can still change the page: an analysis pending or running, the report generating, or the server's say. */
export function isActive(b: Board, p: ProjectData): boolean {
  return b.cards.some((c) => ["Pending", "Running"].includes(b.analyses[c.key]?.status ?? "")) || p.report_status === "Generating" || p.analyses_pending === true;
}
