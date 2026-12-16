/**
 * The list of the boundary file's areas, the logic without the page (a port of static/js/order_intake.js "The list
 * of areas"): what each treatment asks for, the answers as the server reads them (zones_json), what must be
 * answered before sending (the server's own rules, src/engine/geometry/zones.py) and the overlap notes.
 * Every text comes from the page's settings (#zonesBox data-options, src/controllers/zone_form.py).
 */

export interface Choice {
  value: string;
  label: string;
}

export interface Treatment extends Choice {
  hint: string;
  trees: boolean;
  systems: string[];
  system_required: boolean;
  default_system: string | null;
}

export interface ZoneSettings {
  roles: Array<Choice & { hint: string }>;
  treatments: Treatment[];
  systems: Record<string, string>;
  system_hints: Record<string, string>;
  planting_methods: Choice[];
  land_uses: Choice[];
  standards: Choice[];
  yes_no: Choice[];
  max_rows: number;
  field: string;
  messages: Record<string, string>;
}

export interface ZonePart {
  index: number;
  number: number;
  name?: string | null;
  hash?: string;
  polygons?: number;
  hectares: number;
  inside_of?: number | null;
  suggested_role?: string;
  given_up?: Array<{ to: number; hectares: number }>;
  path?: string;
  label_x?: number | null;
  label_y?: number | null;
}

export interface ZoneView {
  parts: ZonePart[];
  overlaps?: Array<{ a: number; b: number; hectares: number }> | null;
  view_box?: string;
}

export type Row = Record<string, string | boolean | undefined>;

export interface ZoneState {
  roles: Record<number, string>;
  rows: Record<number, Row[]>;
  standard: string;
}

export const MORE_SELECTS: Array<[key: string, label: string, list: "planting_methods" | "land_uses" | "yes_no"]> = [
  ["planting_method", "Planting method", "planting_methods"],
  ["land_use", "Land use before the project", "land_uses"],
  ["land_use_continues", "Does that land use continue?", "yes_no"],
  ["clearing", "Is existing woody vegetation cleared?", "yes_no"],
  ["harvest", "Is a harvest planned?", "yes_no"],
  ["protection", "Is the area protected from grazing or fire?", "yes_no"],
];

export function parseSettings(json: string): ZoneSettings {
  let raw: Partial<ZoneSettings> = {};
  try {
    raw = JSON.parse(json || "{}");
  } catch {
    raw = {};
  }
  return {
    roles: raw.roles ?? [],
    treatments: raw.treatments ?? [],
    systems: raw.systems ?? {},
    system_hints: raw.system_hints ?? {},
    planting_methods: raw.planting_methods ?? [],
    land_uses: raw.land_uses ?? [],
    standards: raw.standards ?? [],
    yes_no: raw.yes_no ?? [],
    max_rows: raw.max_rows ?? 5,
    field: raw.field ?? "zones_json",
    messages: raw.messages ?? {},
  };
}

/** The list's first state for a check's parts: each part's suggested role, one empty treatment row. */
export function initialState(view: ZoneView, standard = "not_decided"): ZoneState {
  const roles: Record<number, string> = {};
  const rows: Record<number, Row[]> = {};
  for (const p of view.parts) {
    roles[p.index] = p.suggested_role ?? "";
    rows[p.index] = [{}];
  }
  return { roles, rows, standard };
}

export function areaText(value: unknown): string {
  const n = Number(value || 0);
  return `${n.toLocaleString("en-GB", { maximumFractionDigits: n < 10 ? 1 : 0 })} ha`;
}

export function partName(part: ZonePart, count: number): string {
  if (part.name) return part.name;
  if ((part.polygons ?? 0) > 1) {
    return `${count > 1 ? "The other " : "All "}${Number(part.polygons).toLocaleString("en-GB")} polygons of your file, taken together`;
  }
  return `Area ${part.number}`;
}

/** What a treatment row shows, for its chosen treatment and system (syncRow). */
export interface RowView {
  treatment: Treatment | null;
  systems: string[];
  /** null: no placeholder (one system, chosen by default). */
  systemPlaceholder: string | null;
  system: string;
  treesShown: boolean;
  treesDisabled: boolean;
  kmShown: boolean;
  treatmentHint: string;
  systemHint: string;
}

export function rowView(row: Row, s: ZoneSettings): RowView {
  const t = s.treatments.find((x) => x.value === row.treatment) ?? null;
  const systems = t?.systems ?? [];
  let systemPlaceholder: string | null = null;
  if (systems.length) {
    systemPlaceholder =
      t!.default_system && !t!.system_required && systems.length === 1
        ? null
        : t!.system_required
          ? "Choose the system"
          : "Not chosen (Parkland assumed)";
  }
  const wanted = typeof row.system === "string" ? row.system : "";
  const system = systems.includes(wanted) ? wanted : systems.length && systemPlaceholder === null ? systems[0] : "";
  const treesShown = !(t && !t.trees);
  return {
    treatment: t,
    systems,
    systemPlaceholder,
    system,
    treesShown,
    treesDisabled: !!row.trees_unknown || !treesShown,
    kmShown: systems.length > 0 && system === "hedgerow",
    treatmentHint: t?.hint ?? "",
    systemHint: systems.length ? (s.system_hints[system] ?? "") : "",
  };
}

const TEXT_KEYS_AFTER_KM = ["share_stopping_pct", "start_year"];

/** One row's answers, as the original reads its enabled controls (rowsOf): empty values left out. */
export function rowAnswer(row: Row, s: ZoneSettings): Record<string, string | boolean> {
  const v = rowView(row, s);
  const out: Record<string, string | boolean> = {};
  const put = (key: string, value: unknown) => {
    if (typeof value === "string" && value !== "") out[key] = value;
  };
  put("treatment", row.treatment);
  if (v.systems.length) put("system", v.system);
  if (!v.treesDisabled) put("trees_per_ha", row.trees_per_ha);
  if (v.treesShown) out.trees_unknown = !!row.trees_unknown;
  put("area_ha", row.area_ha);
  if (v.kmShown) put("hedgerow_km", row.hedgerow_km);
  for (const [key] of MORE_SELECTS) put(key, row[key]);
  for (const key of TEXT_KEYS_AFTER_KM) put(key, row[key]);
  return out;
}

/** The zones_json field (zoneAnswers). */
export function zoneAnswers(view: ZoneView, state: ZoneState, s: ZoneSettings) {
  const parts = view.parts.map((p) => {
    const role = state.roles[p.index] ?? "";
    const out: Record<string, unknown> = { index: p.index, role };
    if (p.hash) out.hash = p.hash;
    if (role === "intervention") out.rows = (state.rows[p.index] ?? []).map((r) => rowAnswer(r, s));
    return out;
  });
  return { parts, standard: state.standard };
}

/* ── Overlaps (an area without planting keeps an overlap, else the smaller area) ── */
const UNIT_ROLES = ["intervention", "no_planting"];

function keeps(a: ZonePart, b: ZonePart, roles: ZoneState["roles"]): boolean {
  const ra = roles[a.index] === "no_planting" ? 0 : 1;
  const rb = roles[b.index] === "no_planting" ? 0 : 1;
  if (ra !== rb) return ra < rb;
  if (a.hectares !== b.hectares) return a.hectares < b.hectares;
  return a.index < b.index;
}

/** The land this area gives to a stronger one, for the roles chosen now (givenUp). */
export function givenUp(part: ZonePart, view: ZoneView, roles: ZoneState["roles"]): Array<{ to: number; hectares: number }> {
  if (!Array.isArray(view.overlaps)) return part.given_up ?? [];
  if (!UNIT_ROLES.includes(roles[part.index])) return [];
  const out: Array<{ to: number; hectares: number }> = [];
  for (const shared of view.overlaps) {
    if (shared.a !== part.index && shared.b !== part.index) continue;
    const other = view.parts.find((p) => p.index === (shared.a === part.index ? shared.b : shared.a));
    if (!other || !UNIT_ROLES.includes(roles[other.index])) continue;
    if (keeps(other, part, roles)) out.push({ to: other.index, hectares: shared.hectares });
  }
  return out;
}

/** The area that takes (almost) all of an intervention area's land, or null (the server refuses such an area). */
export function takenBy(part: ZonePart, view: ZoneView, roles: ZoneState["roles"]): ZonePart | null {
  if (roles[part.index] !== "intervention" || !(part.hectares > 0)) return null;
  const whole = givenUp(part, view, roles).find((g) => g.hectares >= part.hectares * 0.99);
  return whole ? (view.parts.find((p) => p.index === whole.to) ?? null) : null;
}

export function overlapNote(hectares: number, other: ZonePart): string {
  return `About ${areaText(hectares)} of this area overlaps area ${other.number}, which keeps it: an area without planting, or else the smaller area, keeps an overlap.`;
}

/** What the list needs before it can be sent, in page order, the summary first (zoneProblems). */
export function zoneProblems(view: ZoneView | null, state: ZoneState | null, s: ZoneSettings): Array<[field: string, msg: string]> {
  if (!view || !state || !view.parts.length) return [];
  const m = s.messages;
  const found: Array<[string, string]> = [];
  for (const part of view.parts) {
    const i = part.index;
    const role = state.roles[i] ?? "";
    if (!role) found.push([`zone-${i}-role`, m.role]);
    if (role !== "intervention") continue;
    const taker = takenBy(part, view, state.roles);
    if (taker) found.push([`zone-${i}-role`, (m.nothing_left ?? "").split("{other}").join(String(taker.number))]);
    const rows = state.rows[i] ?? [];
    rows.forEach((row, r) => {
      const base = `zone-${i}-${r}`;
      const v = rowView(row, s);
      if (!v.treatment) {
        found.push([`${base}-treatment`, m.treatment]);
        return;
      }
      if (v.treatment.system_required && !v.system) found.push([`${base}-system`, m.system]);
      if (v.treatment.trees && !row.trees_unknown) {
        const trees = String(row.trees_per_ha ?? "").trim();
        if (!trees) found.push([`${base}-trees`, m.trees]);
        else if (!/^[0-9]+$/.test(trees) || Number(trees) < 1 || Number(trees) > 100000) found.push([`${base}-trees`, m.trees_invalid]);
      }
      const area = String(row.area_ha ?? "").trim();
      if (area && !(Number(area) > 0)) found.push([`${base}-area`, m.area]);
      else if (!area && rows.length > 1) found.push([`${base}-area`, m.area_several]);
      if (v.kmShown && !(Number(row.hedgerow_km) > 0)) found.push([`${base}-km`, m.km]);
    });
  }
  if (found.length) found.unshift(["zones", m.summary]);
  return found;
}

/** Choosing "I don't know" as the treatment: its density is not known either, unless one is given (the change handler). */
export function withTreatment(row: Row, value: string): Row {
  const next: Row = { ...row, treatment: value };
  if (value === "unknown" && !String(row.trees_per_ha ?? "").trim()) next.trees_unknown = true;
  return next;
}
