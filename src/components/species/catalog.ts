/** The species catalog admin page's logic (templates/admin_species_catalog.html, inline script), without the DOM. */

export interface Species {
  _id: string;
  species_name?: string | null;
  common_name?: string | null;
  family?: string | null;
  wood_density?: number | null;
  growth_rate_class?: string | null;
  height_conservative_m?: number | null;
  height_average_m?: number | null;
  height_optimistic_m?: number | null;
  dbh_conservative_cm?: number | null;
  dbh_average_cm?: number | null;
  dbh_optimistic_cm?: number | null;
  moisture_content_pct?: number | null;
  cr_k?: number | null;
  cr_shape?: number | null;
  countries?: string[] | null;
  biome_tags?: string[] | null;
  data_source?: string | null;
  notes?: string | null;
  is_active?: boolean;
}

export interface CatalogPage {
  items: Species[];
  total: number;
  totalPages: number;
}

/** The form's fields, by the original's input ids. */
export const FIELDS = [
  "fSpeciesName", "fCommonName", "fFamily", "fDataSource", "fWoodDensity", "fGrowthRate", "fHCon", "fHAvg", "fHOpt",
  "fDCon", "fDAvg", "fDOpt", "fMoisture", "fCrK", "fCrShape", "fCountries", "fBiomeTags", "fNotes",
] as const;
export type FieldId = (typeof FIELDS)[number];
export type FormValues = Record<FieldId, string>;

/** clearForm(): every field empty, the source "manual". */
export function emptyForm(): FormValues {
  const f = Object.fromEntries(FIELDS.map((id) => [id, ""])) as FormValues;
  f.fDataSource = "manual";
  return f;
}

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** fillForm(sp). */
export function formFrom(sp: Species): FormValues {
  return {
    fSpeciesName: s(sp.species_name),
    fCommonName: s(sp.common_name),
    fFamily: s(sp.family),
    fWoodDensity: s(sp.wood_density),
    fGrowthRate: sp.growth_rate_class || "",
    fHCon: s(sp.height_conservative_m),
    fHAvg: s(sp.height_average_m),
    fHOpt: s(sp.height_optimistic_m),
    fDCon: s(sp.dbh_conservative_cm),
    fDAvg: s(sp.dbh_average_cm),
    fDOpt: s(sp.dbh_optimistic_cm),
    fMoisture: s(sp.moisture_content_pct),
    fCrK: s(sp.cr_k),
    fCrShape: s(sp.cr_shape),
    fCountries: (sp.countries || []).join(", "),
    fBiomeTags: (sp.biome_tags || []).join(", "),
    fNotes: s(sp.notes),
    fDataSource: sp.data_source || "manual",
  };
}

/** collectForm(): the body the API takes, built as the original builds it. */
export function collect(f: FormValues) {
  const str = (id: FieldId) => f[id].trim() || null;
  const num = (id: FieldId) => {
    const v = f[id].trim();
    return v ? parseFloat(v) : null;
  };
  const list = (id: FieldId) => (str(id) ? f[id].trim().split(",").map((x) => x.trim()).filter(Boolean) : []);
  return {
    species_name: str("fSpeciesName"),
    common_name: str("fCommonName"),
    family: str("fFamily"),
    wood_density: num("fWoodDensity"),
    growth_rate_class: str("fGrowthRate"),
    height_conservative_m: num("fHCon"),
    height_average_m: num("fHAvg"),
    height_optimistic_m: num("fHOpt"),
    dbh_conservative_cm: num("fDCon"),
    dbh_average_cm: num("fDAvg"),
    dbh_optimistic_cm: num("fDOpt"),
    moisture_content_pct: num("fMoisture"),
    cr_k: num("fCrK"),
    cr_shape: num("fCrShape"),
    countries: list("fCountries"),
    biome_tags: list("fBiomeTags"),
    data_source: str("fDataSource") || "manual",
    notes: str("fNotes"),
  };
}
export type SpeciesBody = ReturnType<typeof collect>;

/** handleSubmit()'s checks: the message and the field to focus, or null when the body may be sent. */
export function validate(d: SpeciesBody): { message: string; field: FieldId } | null {
  if (!d.species_name) return { message: "Scientific name is required.", field: "fSpeciesName" };
  if (!d.wood_density || isNaN(d.wood_density) || d.wood_density <= 0) return { message: "Wood density must be a positive number.", field: "fWoodDensity" };
  if (d.cr_k != null && (isNaN(d.cr_k) || d.cr_k <= 0))
    return { message: "Growth Coefficient k must be greater than 0 (or leave blank to auto-derive).", field: "fCrK" };
  if (d.cr_shape != null && (isNaN(d.cr_shape) || d.cr_shape <= 1))
    return { message: "Growth Shape must be greater than 1 (or leave blank to auto-derive).", field: "fCrShape" };
  return null;
}

/** buildPageRange(cur, tot). */
export function pageRange(cur: number, tot: number): Array<number | "…"> {
  if (tot <= 7) return Array.from({ length: tot }, (_, i) => i + 1);
  const r: Array<number | "…"> = [1];
  if (cur > 3) r.push("…");
  for (let i = Math.max(2, cur - 1); i <= Math.min(tot - 1, cur + 1); i++) r.push(i);
  if (cur < tot - 2) r.push("…");
  r.push(tot);
  return r;
}

/** "Showing a–b of n". */
export function shown(page: number, pageSize: number, total: number): [number, number] {
  return [Math.min((page - 1) * pageSize + 1, total), Math.min(page * pageSize, total)];
}

export function listQuery(page: number, pageSize: number, search: string): string {
  const p = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  if (search) p.set("search", search);
  return p.toString();
}

/**
 * The error text the original shows (String(new Error(detail || fallback))). A validation error's detail is a list
 * (FastAPI 422); the original printed "[object Object]" for it, this reads each item's message instead.
 */
export function errorText(json: unknown, fallback: string): string {
  const detail = (json as { detail?: unknown } | null)?.detail;
  let msg = fallback;
  if (typeof detail === "string" && detail) msg = detail;
  else if (Array.isArray(detail) && detail.length)
    msg = detail.map((d) => (d && typeof d === "object" && "msg" in d ? String((d as { msg: unknown }).msg) : String(d))).join("; ");
  return `Error: ${msg}`;
}

export function readCatalog(json: unknown): CatalogPage {
  const d = (json as { data?: { items?: unknown; total?: unknown; total_pages?: unknown } } | null)?.data;
  if (!d || !Array.isArray(d.items) || typeof d.total !== "number") throw new Error("API error");
  return { items: d.items as Species[], total: d.total, totalPages: Number(d.total_pages) || 0 };
}
