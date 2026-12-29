/**
 * One project, as GET /api/project/{id}?view=status answers it (feasibility-earth-app src/api/project.py
 * get_project_detail: the project without its report's text, a few KB), read into what the project page shows.
 *
 * Each analysis card's four figures are the backend page's own (static/js/project_detail_*_result.js summaryFn),
 * worked out the same way; the pre-feasibility checks and the report readiness follow
 * static/js/project_detail_project_overall.js and project_detail.js computeProgress.
 */
import { arr, formatTonnes, num, obj, str } from "@/lib/dashboard";

export type Json = Record<string, unknown>;

export const ANALYSES = [
  { key: "Eligibility", title: "Eligibility", sub: "Forest cover and deforestation" },
  { key: "Topography", title: "Topography", sub: "Elevation, slope and aspect" },
  { key: "Climatology", title: "Climate", sub: "Rainfall and temperature" },
  { key: "LULC", title: "Land use and cover", sub: "Dynamic World classification" },
  { key: "Soil", title: "Soil", sub: "Carbon stock and texture" },
  { key: "Species", title: "Species", sub: "GBIF occurrences and shortlist" },
  { key: "CarbonSequestration", title: "Carbon", sub: "Expected removals" },
] as const;
export type AnalysisKey = (typeof ANALYSES)[number]["key"];

export type AnalysisState = "done" | "running" | "failed" | "not_started";

export interface Metric {
  label: string;
  value: string;
}

export interface AnalysisCard {
  /** The analysis document's id (for a retry); "" when it has none. */
  id: string;
  /** The newest analysis document, as the API sent it (the full results read it); null when not run. */
  doc: Json | null;
  key: AnalysisKey;
  title: string;
  sub: string;
  state: AnalysisState;
  updatedAt: string;
  metrics: Metric[];
}

export interface Check {
  text: string;
  passed: boolean;
}

export interface ProjectDetail {
  id: string;
  name: string;
  type: string;
  country: string;
  size: string;
  createdAt: string;
  hectares: number;
  description: string;
  ownership: string;
  legalRights: string;
  tenure: string;
  method: string;
  biome: string;
  ecoregion: string;
  contact: { name: string; title: string; email: string; phone: string };
  eligible: boolean | null;
  checks: Check[];
  reportStatus: string;
  /** The latest report run completed: it can be opened and downloaded. */
  reportReady: boolean;
  /** The PDF of an earlier report, kept while a newer run is unfinished or after it failed; null when there is none. */
  earlierPdf: { madeAt: string } | null;
  /** Work is still going on (an analysis or the report): the page checks again later. */
  pending: boolean;
  analyses: AnalysisCard[];
  eligibleHa: number | null;
  eligiblePct: number | null;
  carbon: { low: number; avg: number; high: number } | null;
  progress: number;
}

const STATE: Record<string, AnalysisState> = { Completed: "done", Failed: "failed", Pending: "running", Running: "running" };

const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const ha = (v: unknown) => (n(v) === null ? "—" : `${whole.format(n(v)!)} ha`);
const fixed = (v: unknown, dp: number, unit: string) => (n(v) === null ? "—" : `${n(v)!.toFixed(dp)}${unit}`);

/** The mean of one season's values (climatology stats rows: {season, precipitation, temperature}). */
function seasonMean(rows: unknown, season: string, field: string): number | null {
  const values = arr(rows)
    .map(obj)
    .filter((r) => r.season === season)
    .map((r) => n(r[field]))
    .filter((v): v is number => v !== null);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

const GROWTH_MODELS: Record<string, string> = {
  ipcc_tier1: "IPCC Tier-1",
  chapman_richards: "Chapman-Richards",
  species_optimized: "Species-optimised",
  user_selected_species: "Chosen species",
};

/** A card's four figures, from its analysis document. */
export function metricsFor(key: AnalysisKey, d: Json): Metric[] {
  const result = obj(d.result);
  switch (key) {
    case "Eligibility": {
      const s = obj(result.eligibility_stats);
      return [
        { label: "Eligible area", value: ha(s.eligible_area_ha) },
        { label: "Eligible share", value: fixed(n(s.eligible_pct) ?? 0, 1, "%") },
        { label: "Forest cover", value: fixed(n(obj(obj(result.forest_cover_stats).percent).forest) ?? 0, 1, "%") },
        { label: "Wetlands", value: ha(obj(result.wetland_stats).wetlands_ha) },
      ];
    }
    case "Topography": {
      const e = obj(d.elevation_stats);
      const slope = obj(d.slope_stats);
      return [
        { label: "Mean elevation", value: fixed(e.mean_elevation_m, 0, " m") },
        { label: "Elevation range", value: `${n(e.min_elevation_m) ?? "—"}–${n(e.max_elevation_m) ?? "—"} m` },
        { label: "Mean slope", value: fixed(obj(slope.stats).slope_mean, 1, "°") },
        { label: "Slope verdict", value: str(slope.verdict, "—") },
      ];
    }
    case "Climatology": {
      const rain = obj(d.precipitation_stats).stats;
      const temp = obj(d.temperature_stats).stats;
      return [
        { label: "Rain, Dec–Feb", value: fixed(seasonMean(rain, "DJF", "precipitation"), 0, " mm") },
        { label: "Rain, Mar–May", value: fixed(seasonMean(rain, "MAM", "precipitation"), 0, " mm") },
        { label: "Temp., Dec–Feb", value: fixed(seasonMean(temp, "DJF", "temperature"), 1, "°C") },
        { label: "Temp., Sep–Nov", value: fixed(seasonMean(temp, "SON", "temperature"), 1, "°C") },
      ];
    }
    case "LULC": {
      const stats = obj(result.lulc_stats);
      const dominant = obj(stats.dominant_class);
      const loss = Object.values(obj(obj(result.lulc_time_series).change))
        .map(obj)
        .find((c) => c.direction === "loss" && (n(c.change_ha) ?? 0) < 0);
      return [
        { label: "Dominant class", value: str(dominant.label, "—") },
        { label: "Dominant share", value: fixed(dominant.pct, 1, "%") },
        { label: "Tree loss", value: loss ? ha(Math.abs(n(loss.change_ha)!)) : "—" },
        { label: "Year", value: n(stats.year) !== null ? String(stats.year) : str(stats.year, "—") },
      ];
    }
    case "Soil": {
      const carbon = obj(d.soil_carbon_stats);
      const texture = obj(d.soil_texture_stats);
      return [
        { label: "Mean SOC", value: n(carbon.mean_soc_g_kg) === null ? "—" : `${carbon.mean_soc_g_kg} g/kg` },
        { label: "Carbon stock", value: n(carbon.carbon_stock_mean_mg_ha) === null ? "—" : `${carbon.carbon_stock_mean_mg_ha} Mg/ha` },
        { label: "SOC class", value: str(obj(carbon.dominant_class).label, "—") },
        { label: "Texture", value: str(obj(texture.dominant_class).label, "—") },
      ];
    }
    case "Species": {
      const shortlist = arr(d.species_vcs_short_list).map(obj);
      const ranked = shortlist.filter((s) => n(s.standing_tC_ha) !== null && !("carbon_rankable" in s && !s.carbon_rankable));
      const top = ranked[0] ?? {};
      return [
        { label: "Top species", value: str(top.species) ? str(top.species).split(" ").slice(0, 2).join(" ") : "—" },
        { label: "Top carbon", value: fixed(top.standing_tC_ha, 1, " tC/ha") },
        { label: "Shortlist", value: `${shortlist.length} species` },
        { label: "Found", value: `${arr(d.species).length} species` },
      ];
    }
    case "CarbonSequestration": {
      const s = obj(d.carbon_seq_stats);
      const c = obj(s.cumulative);
      const t = (v: unknown) => (n(v) === null ? "—" : `${formatTonnes(n(v)! * 1e6)} tCO₂e`);
      const model = str(s.growth_model, str(d.growth_model, "ipcc_tier1"));
      return [
        { label: "Expected", value: t(c.avg_MtCO2e) },
        { label: "Low", value: t(c.low_MtCO2e) },
        { label: "High", value: t(c.high_MtCO2e) },
        { label: "Model", value: `${GROWTH_MODELS[model] ?? model} · ${n(s.projection_years) ?? n(d.projection_years) ?? 40} yr` },
      ];
    }
  }
}

/** A stored mean slope without its unit is in degrees (project_screens.with_slope_unit). */
function withSlopeUnit(text: string): string {
  return text.replace(/^(Average slope \()(-?\d+(?:\.\d+)?)(\))/, "$1$2°$3");
}

/** A report run that has not completed. A PDF on file then belongs to an earlier report. */
const UNFINISHED_REPORT = new Set(["Pending", "Generating", "Failed"]);

const FAILED_CHECK = /below|exceeds|not available/i;

const WEIGHTS: Record<string, number> = { Climatology: 10, Species: 4, LULC: 2, Soil: 2, CarbonSequestration: 2, Eligibility: 1, Topography: 1 };

/** Report readiness, 0–100: the analyses weighted by how long each takes (85%), then the report (15%). */
export function readiness(cards: AnalysisCard[], reportStatus: string, reportReady: boolean): number {
  const total = cards.reduce((s, c) => s + (WEIGHTS[c.key] ?? 1), 0);
  const settled = cards.filter((c) => c.state === "done" || c.state === "failed").reduce((s, c) => s + (WEIGHTS[c.key] ?? 1), 0);
  const report = reportReady || reportStatus === "Completed" ? 1 : reportStatus === "Generating" ? 0.5 : 0;
  return Math.round(Math.min(100, (0.85 * (total ? settled / total : 0) + 0.15 * report) * 100));
}

export function readProjectDetail(data: unknown): ProjectDetail {
  const d = obj(data);
  // The newest document of each analysis type decides its card.
  const latest = new Map<string, Json>();
  for (const a of arr(d.analysis).map(obj)) {
    const type = str(a.type);
    const prev = latest.get(type);
    if (!prev || str(a.created_at) >= str(prev.created_at)) latest.set(type, a);
  }
  const analyses: AnalysisCard[] = ANALYSES.map(({ key, title, sub }) => {
    const doc = latest.get(key);
    const state = doc ? (STATE[str(doc.status)] ?? "running") : "not_started";
    return { id: doc ? str(doc._id) : "", doc: doc ?? null, key, title, sub, state, updatedAt: doc ? str(doc.updated_at, str(doc.created_at)) : "", metrics: doc && state === "done" ? metricsFor(key, doc) : [] };
  });

  const eligibility = latest.get("Eligibility");
  const stats = eligibility?.status === "Completed" ? obj(obj(eligibility.result).eligibility_stats) : null;
  const carbonDoc = latest.get("CarbonSequestration");
  const cumulative = carbonDoc?.status === "Completed" ? obj(obj(carbonDoc.carbon_seq_stats).cumulative) : null;
  const reportStatus = str(d.report_status);
  const hasPdf = Boolean(str(d.report_pdf_key));
  const unfinished = UNFINISHED_REPORT.has(reportStatus);
  const reportReady = reportStatus === "Completed" || (hasPdf && !unfinished);
  const method = obj(d.method);

  return {
    id: str(d._id),
    name: str(d.project_name, "Untitled project"),
    type: str(d.project_type),
    country: str(d.country),
    size: str(d.project_size),
    createdAt: str(d.created_at),
    hectares: num(d.total_hectares),
    description: str(d.project_description),
    ownership: str(d.ownership_type),
    legalRights: str(d.legal_rights),
    tenure: str(d.ownership_tenure_duration),
    method: str(method.label),
    biome: str(d.biome),
    ecoregion: str(d.ecoregions),
    contact: {
      name: str(d.full_name),
      title: [str(d.job_title), str(d.company_name)].filter(Boolean).join(" · "),
      email: str(d.email),
      phone: str(d.phone_number),
    },
    eligible: typeof d.is_project_eligible === "boolean" ? d.is_project_eligible : null,
    checks: arr(d.eligibility_reasons)
      .map((r) => withSlopeUnit(str(r)))
      .filter(Boolean)
      .map((text) => ({ text, passed: !FAILED_CHECK.test(text) })),
    reportStatus,
    reportReady,
    earlierPdf: hasPdf && unfinished ? { madeAt: str(d.report_pdf_generated_at) } : null,
    pending:
      d.analyses_pending === true || reportStatus === "Generating" || reportStatus === "Pending" || analyses.some((a) => a.state === "running"),
    analyses,
    eligibleHa: stats ? n(stats.eligible_area_ha) : null,
    eligiblePct: stats ? n(stats.eligible_pct) : null,
    carbon: cumulative
      ? { low: (n(cumulative.low_MtCO2e) ?? 0) * 1e6, avg: (n(cumulative.avg_MtCO2e) ?? 0) * 1e6, high: (n(cumulative.high_MtCO2e) ?? 0) * 1e6 }
      : null,
    progress: readiness(analyses, reportStatus, reportReady),
  };
}

/** A project id as MongoDB makes them: 24 hex characters. Anything else is never sent to the API. */
export function isProjectId(id: string): boolean {
  return /^[0-9a-f]{24}$/i.test(id);
}
