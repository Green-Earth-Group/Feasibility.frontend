/**
 * The order form's first step (the backend's "/" with ?study= or ?code=), as this app's page: what the form asks
 * comes from GET /api/intake/form (feasibility-earth-app src/api/intake.py, order_intake_context), what it sends goes
 * to POST /api/intake/submit as one multipart body, and a boundary file is checked by POST /api/intake/boundary-check.
 * The rules here are the backend form's own (static/js/order_intake.js), so the browser asks the same questions and
 * says the same things; the backend checks everything again (src/schemas/order.py, src/engine/geometry/zones.py).
 *
 * Personal data (GDPR Art. 5(1)(c), Art. 25): the form sends only the fields the backend asks for, in the request body,
 * never in the address; nothing is kept in the browser (no draft in localStorage).
 */

export interface Option {
  value: string;
  label: string;
}

export interface ZoneRole extends Option {
  hint: string;
}

export interface ZoneTreatment extends Option {
  hint: string;
  trees: boolean;
  systems: string[];
  system_required: boolean;
  default_system: string | null;
}

export interface ZoneOptions {
  roles: ZoneRole[];
  treatments: ZoneTreatment[];
  systems: Record<string, string>;
  system_hints: Record<string, string>;
  planting_methods: Option[];
  land_uses: Option[];
  yes_no: Option[];
  max_rows: number;
  messages: Record<string, string>;
}

export interface ZonesCopy {
  title: string;
  hint: string;
  names_note: string;
  caption: string;
  kml_hint: string;
  field: string;
  standard_label: string;
  standards: Option[];
  options: ZoneOptions;
}

export type OrderPart = "all" | "project" | "details";

/** "Your details" (step 3 of a split order, GET /api/order/{id}/details/page): the order it saves, and its line. */
export interface DetailsRecap {
  ref: string;
  projectName: string;
  country: string;
  hectares: string;
  method: string;
  /** The details are saved already: the form is refilled from the order (GET /api/order/{id}/draft). */
  saved: boolean;
  /** A saved text holding words of an activity we cannot study (checkout sent the customer back): its field. */
  errorField: string;
  errorMsg: string;
}

export interface OrderFormData {
  ordersOpen: boolean;
  support: string;
  rfpUrl: string;
  options: Record<string, Option[]>;
  messages: Record<string, string>;
  readinessHint: string;
  kml: { maxBytes: number; limit: string; missing: string; extension: string; tooLarge: string };
  methodCheck: boolean;
  describe: { label: string; hint: string };
  scopeHints: Record<string, string>;
  landTypes: string[];
  cta: string;
  kmlOptionalHint: string;
  tax: { name: string; label: string; hint: string };
  zones: ZonesCopy | null;
  preselect: { study: string; code: string };
  studyStrip: string;
  attribution: Record<string, string>;
  prefill: Record<string, string>;
  signedInEmail: string;
  turnstileSiteKey: string;
  privacyNotice: string;
  privacyUrl: string;
  communicationsText: string;
  communicationsLabel: string;
  aboutYou: string;
  lede: string;
  steps: string[];
  part: OrderPart;
  /** The order "Your details" saves ("" on step 1 and the long form). */
  edit: string;
  /** The page's own heading ("Your details."), "" for "Start a new study". */
  pageHeading: string;
  /** The step of form.steps the page is at (1, or 3 for "Your details"). */
  stepCurrent: number;
  /** "Your details": also ask the contact (a draft stored before "About you" moved to step 1). */
  detailsContact: boolean;
  detailsBack: string;
  detailsBackUrl: string;
  recap: DetailsRecap | null;
}

const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const options = (v: unknown): Option[] => arr(v).map((o) => ({ value: str(obj(o).value), label: str(obj(o).label) }));
const strings = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(obj(v)).map(([k, x]) => [k, str(x)]));

function readZoneOptions(raw: unknown): ZoneOptions {
  let o: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      o = obj(JSON.parse(raw));
    } catch {
      o = {};
    }
  } else {
    o = obj(raw);
  }
  return {
    roles: arr(o.roles).map((r) => ({ value: str(obj(r).value), label: str(obj(r).label), hint: str(obj(r).hint) })),
    treatments: arr(o.treatments).map((t) => {
      const x = obj(t);
      return {
        value: str(x.value),
        label: str(x.label),
        hint: str(x.hint),
        trees: x.trees === true,
        systems: arr(x.systems).map(str),
        system_required: x.system_required === true,
        default_system: typeof x.default_system === "string" ? x.default_system : null,
      };
    }),
    systems: strings(o.systems),
    system_hints: strings(o.system_hints),
    planting_methods: options(o.planting_methods),
    land_uses: options(o.land_uses),
    yes_no: options(o.yes_no),
    max_rows: typeof o.max_rows === "number" && o.max_rows > 0 ? o.max_rows : 5,
    messages: strings(o.messages),
  };
}

/** The answer of GET /api/intake/form, read defensively (a missing key is an empty value, never a crash). */
export function readOrderForm(body: unknown): OrderFormData {
  const d = obj(body);
  const kml = obj(d.kml);
  const z = obj(d.zones);
  const zones: ZonesCopy | null = Object.keys(z).length
    ? {
        title: str(z.title),
        hint: str(z.hint),
        names_note: str(z.names_note),
        caption: str(z.caption),
        kml_hint: str(z.kml_hint),
        field: str(z.field) || "zones_json",
        standard_label: str(z.standard_label),
        standards: options(z.standards),
        options: readZoneOptions(z.options),
      }
    : null;
  return {
    ordersOpen: d.orders_open === true,
    support: str(d.support),
    rfpUrl: str(d.rfp_url),
    options: Object.fromEntries(Object.entries(obj(d.options)).map(([k, v]) => [k, options(v)])),
    messages: strings(d.messages),
    readinessHint: str(d.readiness_hint),
    kml: {
      maxBytes: typeof kml.max_bytes === "number" ? kml.max_bytes : 5_000_000,
      limit: str(kml.limit),
      missing: str(kml.missing),
      extension: str(kml.extension),
      tooLarge: str(kml.too_large),
    },
    methodCheck: d.method_check === true,
    describe: { label: str(obj(d.describe).label), hint: str(obj(d.describe).hint) },
    scopeHints: strings(d.scope_hints),
    landTypes: arr(d.land_types).map(str),
    cta: str(d.cta),
    kmlOptionalHint: str(d.kml_optional_hint),
    tax: { name: str(obj(d.tax).name) || "tax_registration_number", label: str(obj(d.tax).label), hint: str(obj(d.tax).hint) },
    zones,
    preselect: { study: str(obj(d.preselect).study), code: str(obj(d.preselect).code) },
    studyStrip: str(d.study_strip),
    attribution: strings(d.attribution),
    prefill: strings(d.prefill),
    signedInEmail: str(d.signed_in_email),
    turnstileSiteKey: str(d.turnstile_site_key),
    privacyNotice: str(d.privacy_notice),
    privacyUrl: str(d.privacy_url),
    communicationsText: str(d.communications_text),
    communicationsLabel: str(d.communications_label),
    aboutYou: str(d.about_you) || "About you",
    lede: str(d.lede),
    steps: arr(d.steps).map(str),
    part: d.part === "project" ? "project" : d.part === "details" ? "details" : "all",
    edit: /^[A-Za-z0-9_-]{6,64}$/.test(str(d.edit)) ? str(d.edit) : "",
    pageHeading: str(d.page_heading),
    stepCurrent: typeof d.step_current === "number" && d.step_current >= 1 ? d.step_current : 1,
    detailsContact: d.details_contact === true,
    detailsBack: str(d.details_back),
    detailsBackUrl: str(d.details_back_url).startsWith("/order/") ? str(d.details_back_url) : "",
    recap:
      d.part === "details"
        ? {
            ref: str(obj(d.recap).ref),
            projectName: str(obj(d.recap).project_name),
            country: str(obj(d.recap).country),
            hectares: str(obj(d.recap).hectares),
            method: str(obj(d.recap).method),
            saved: obj(d.recap).saved === true,
            errorField: str(obj(d.recap).error_field),
            errorMsg: str(obj(d.recap).error_msg),
          }
        : null,
  };
}

// ── The fields ────────────────────────────────────────────────────────────────────────────────────────────────

export const OTHER_TYPE = "Other, please specify below.";
export const OTHER_OWNERSHIP = "Other";
export const ANYTHING_ELSE = "is_there_anything_else_you_would_like_us_to_know_about_your_project_";

/** Each text field's limit, as the backend template sets it. */
export const MAX_LENGTHS: Record<string, number> = {
  project_title: 200,
  project_type__other: 200,
  project_description: 5000,
  total_funding_requested_from_green_earth: 20,
  total_estimated_project_life_years: 3,
  total_expected_impact_units_project_life: 20,
  ownership_status__other: 100,
  organisation_name: 200,
  firstname: 100,
  lastname: 100,
  jobtitle: 100,
  tax_registration_number: 40,
  email: 254,
  phone: 32,
  company_website: 200,
  [ANYTHING_ELSE]: 5000,
};

export type Values = Record<string, string>;

export interface WizardStep {
  key: "more" | "project" | "boundary" | "scale" | "land" | "about" | "send";
  title: string;
  sub: string;
  fields: string[];
}

/** The wizard's steps for the form's part: the whole form, or the short first step of a split order. */
export function wizardSteps(form: OrderFormData): WizardStep[] {
  const project: WizardStep = {
    key: "project",
    title: "Your project",
    sub: "What you plan to do, and where.",
    fields: ["project_title", "type_of_project", "project_type__other", "country_detail_for_carbon_credit", ...(form.part === "all" ? ["project_description"] : [])],
  };
  const boundary: WizardStep = {
    key: "boundary",
    title: "Boundary",
    sub: "The project area as a KML or KMZ file, and what each area in it is.",
    fields: ["kml_file", "zones"],
  };
  const send: WizardStep = {
    key: "send",
    title: "Privacy and send",
    sub: "How we use your details, then send the form.",
    fields: form.part === "project" ? ["turnstile"] : [ANYTHING_ELSE, "communications_consent", "turnstile"],
  };
  const scale: WizardStep = {
    key: "scale",
    title: "Scale and impact",
    sub: "Your best estimate is fine.",
    fields: ["project_size__eligibility", "project_track", "total_funding_requested_from_green_earth", "total_estimated_project_life_years", "primary_unit_of_impact", "total_expected_impact_units_project_life", "project_readiness_level_prl"],
  };
  const land: WizardStep = { key: "land", title: "Land and rights", sub: "Who holds the land, and on what terms.", fields: ["ownership_status", "ownership_status__other", "legal_rights", "ownership_tenure_duration"] };
  if (form.part === "details") {
    // "Your details" (templates/order_intake.html part "details"): every question step 1 did not ask. The contact
    // only for a draft stored without one; never the project, its boundary or the study again.
    const contact = form.detailsContact;
    return [
      { key: "more", title: "More about your project", sub: "What you plan to do on the land.", fields: ["project_description"] },
      scale,
      land,
      {
        key: "about",
        title: "Your organisation and you",
        sub: "We sell to businesses and organisations only.",
        fields: [...(contact ? ["organisation_name", "firstname", "lastname"] : []), "jobtitle", form.tax.name, ...(contact ? ["email"] : []), "phone", "company_website", "business_country", "company_size"],
      },
      { ...send, title: "Anything else and send" },
    ];
  }
  if (form.part === "project") {
    return [
      project,
      boundary,
      { key: "about", title: form.aboutYou, sub: "Who we talk to about this order.", fields: ["firstname", "lastname", "organisation_name", "email"] },
      send,
    ];
  }
  return [
    project,
    boundary,
    scale,
    land,
    {
      key: "about",
      title: "Your organisation and you",
      sub: "We sell to businesses and organisations only.",
      fields: ["organisation_name", "firstname", "lastname", "jobtitle", form.tax.name, "email", "phone", "company_website", "business_country", "company_size"],
    },
    send,
  ];
}

/** The step that asks about a field the backend named, or -1 (zone fields belong to the boundary step). */
export function stepOfField(steps: WizardStep[], field: string): number {
  const name = field.startsWith("zone-") ? "zones" : field === "cf-turnstile-response" ? "turnstile" : field;
  return steps.findIndex((s) => s.fields.includes(name));
}

/** Whether the description of the project is asked: always with the method check, else only for "Other". */
export function asksDescribe(form: OrderFormData, values: Values): boolean {
  return form.methodCheck || values.type_of_project === OTHER_TYPE;
}

/** Whether the boundary file is needed here. With the method check the server decides (a project that is not about
 * land needs none); a project type on the land list always needs it. */
export function needsBoundary(form: OrderFormData, values: Values): boolean {
  return !form.methodCheck || form.landTypes.includes(values.type_of_project ?? "");
}

const digits = (text: string) => (text.match(/[0-9]/g) || []).length;
const NUMBER = /^-?\d+(\.\d+)?$/;

/** The message for one field, or "" when its answer can be sent (order_intake.js problemOf). */
export function fieldProblem(form: OrderFormData, values: Values, field: string): string {
  const m = form.messages[field] ?? "";
  const v = (values[field] ?? "").trim();
  switch (field) {
    case "project_type__other":
      return asksDescribe(form, values) && !v ? m : "";
    case "ownership_status__other":
      return values.ownership_status === OTHER_OWNERSHIP && !v ? m : "";
    case ANYTHING_ELSE:
    case "communications_consent":
      return "";
    case "total_funding_requested_from_green_earth":
    case "total_expected_impact_units_project_life":
      return !v || !NUMBER.test(v) || Number(v) < 0 ? m : "";
    case "total_estimated_project_life_years":
      return !/^\d+$/.test(v) || Number(v) < 1 || Number(v) > 200 ? m : "";
    case "email":
      return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? m : "";
    case "phone":
      return !v || !/^[0-9+()./\-\s]+$/.test(v) || digits(v) < 7 || digits(v) > 20 ? m : "";
    case "company_website":
      return !v || /\s/.test(v) || !v.includes(".") ? m : "";
    case "tax_registration_number": {
      const normal = v.toUpperCase().replace(/[ .\-/]/g, "");
      return !/^[A-Za-z0-9 .\-/]{4,40}$/.test(v) || !/^[A-Z0-9]{4,20}$/.test(normal) || !/[0-9]/.test(normal) ? m : "";
    }
    default:
      return v ? "" : m;
  }
}

/** The boundary file's problem in the browser (type and size), or "". */
export function boundaryFileProblem(form: OrderFormData, file: File | null, needed: boolean): string {
  if (!file) return needed ? form.kml.missing : "";
  if (!/\.(kml|kmz)$/i.test(file.name)) return form.kml.extension;
  if (file.size > form.kml.maxBytes) return form.kml.tooLarge;
  return "";
}

// ── The areas of a boundary file (zones) ─────────────────────────────────────────────────────────────────────

export interface ZonePart {
  index: number;
  number: number;
  name: string;
  hectares: number;
  polygons?: number;
  inside_of?: number | null;
  suggested_role?: string;
  hash?: string;
  path?: string;
  label_x?: number | null;
  label_y?: number | null;
  given_up?: { to: number; hectares: number }[];
}

export interface ZonesView {
  parts: ZonePart[];
  overlaps: { a: number; b: number; hectares: number }[] | null;
  view_box: string;
}

export interface BoundaryResult {
  polygons: number;
  hectares: number;
  largestUsed: boolean;
  zones: ZonesView | null;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** The answer of POST /api/intake/boundary-check, read defensively. */
export function readBoundary(body: unknown): BoundaryResult {
  const d = obj(body);
  const z = obj(d.zones);
  const parts = arr(z.parts).map((p): ZonePart => {
    const x = obj(p);
    return {
      index: num(x.index),
      number: num(x.number) || num(x.index) + 1,
      name: str(x.name),
      hectares: num(x.hectares),
      polygons: num(x.polygons),
      inside_of: typeof x.inside_of === "number" ? x.inside_of : null,
      suggested_role: str(x.suggested_role),
      hash: str(x.hash) || undefined,
      path: str(x.path) || undefined,
      label_x: typeof x.label_x === "number" ? x.label_x : null,
      label_y: typeof x.label_y === "number" ? x.label_y : null,
      given_up: arr(x.given_up).map((g) => ({ to: num(obj(g).to), hectares: num(obj(g).hectares) })),
    };
  });
  return {
    polygons: num(d.polygons),
    hectares: num(d.hectares),
    largestUsed: d.largest_used === true,
    zones: parts.length
      ? {
          parts,
          overlaps: Array.isArray(z.overlaps) ? z.overlaps.map((o) => ({ a: num(obj(o).a), b: num(obj(o).b), hectares: num(obj(o).hectares) })) : null,
          view_box: str(z.view_box) || "0 0 1000 1000",
        }
      : null,
  };
}

export const ROW_KEYS = ["treatment", "system", "trees_per_ha", "area_ha", "hedgerow_km", "planting_method", "land_use", "land_use_continues", "clearing", "harvest", "protection", "share_stopping_pct", "start_year"] as const;
export type RowKey = (typeof ROW_KEYS)[number];
export type ZoneRow = Record<RowKey, string> & { trees_unknown: boolean };
export interface ZoneAnswer {
  role: string;
  rows: ZoneRow[];
}

export function emptyRow(): ZoneRow {
  const row = Object.fromEntries(ROW_KEYS.map((k) => [k, ""])) as Record<RowKey, string>;
  return { ...row, trees_unknown: false };
}

/** The suggested answers for a new file's areas: each area's suggested role, one empty treatment row. */
export function startAnswers(view: ZonesView): Record<number, ZoneAnswer> {
  return Object.fromEntries(view.parts.map((p) => [p.index, { role: p.suggested_role ?? "", rows: [emptyRow()] }]));
}

export function treatmentOf(opts: ZoneOptions, value: string): ZoneTreatment | null {
  return opts.treatments.find((t) => t.value === value) ?? null;
}

/** What a treatment row asks, for its treatment (order_intake.js syncRow). */
export function rowAsks(opts: ZoneOptions, row: ZoneRow) {
  const found = treatmentOf(opts, row.treatment);
  const systems = found?.systems ?? [];
  const trees = !found || found.trees;
  return {
    found,
    systems,
    /** The system select's empty choice, or null when one system is preset. */
    systemPlaceholder: !systems.length ? null : found?.default_system && !found.system_required && systems.length === 1 ? null : found?.system_required ? "Choose the system" : "Not chosen (Parkland assumed)",
    trees,
    treesInput: trees && !row.trees_unknown,
    km: systems.length > 0 && row.system === "hedgerow",
  };
}

/** A row after its treatment changes: a preset system is chosen, and "I don't know" the treatment means the density
 * is not known either, unless one is given. */
export function changeTreatment(opts: ZoneOptions, row: ZoneRow, treatment: string): ZoneRow {
  const found = treatmentOf(opts, treatment);
  const systems = found?.systems ?? [];
  let system = systems.includes(row.system) ? row.system : "";
  if (!system && found?.default_system && !found.system_required && systems.length === 1) system = systems[0];
  const unknown = treatment === "unknown" && !row.trees_per_ha.trim() ? true : row.trees_unknown;
  return { ...row, treatment, system, trees_unknown: unknown };
}

/** One row as the backend reads it: only the answers its treatment asks (order_intake.js rowsOf skips disabled fields). */
export function rowAnswer(opts: ZoneOptions, row: ZoneRow): Record<string, string | boolean> {
  const asks = rowAsks(opts, row);
  const out: Record<string, string | boolean> = {};
  for (const key of ROW_KEYS) {
    if (key === "system" && !asks.systems.length) continue;
    if (key === "trees_per_ha" && !asks.treesInput) continue;
    if (key === "hedgerow_km" && !asks.km) continue;
    if (row[key] !== "") out[key] = row[key];
  }
  if (asks.trees) out.trees_unknown = row.trees_unknown;
  return out;
}

/** The zones_json field: every area's role and, for an intervention area, its treatments; and the standard. */
export function zonesJson(opts: ZoneOptions, view: ZonesView | null, answers: Record<number, ZoneAnswer>, standard: string): string {
  if (!view || !view.parts.length) return "";
  const parts = view.parts.map((p) => {
    const a = answers[p.index] ?? { role: "", rows: [] };
    const out: Record<string, unknown> = { index: p.index, role: a.role };
    if (p.hash) out.hash = p.hash;
    if (a.role === "intervention") out.rows = a.rows.map((r) => rowAnswer(opts, r));
    return out;
  });
  return JSON.stringify({ parts, standard });
}

const UNIT_ROLES = ["intervention", "no_planting"];

/** The land each area gives to a stronger one, for the roles chosen (order_intake.js givenUp: an area without
 * planting beats an intervention, then the smaller area wins). */
export function givenUp(view: ZonesView, answers: Record<number, ZoneAnswer>, part: ZonePart): { to: number; hectares: number }[] {
  if (!view.overlaps) return part.given_up ?? [];
  const role = (i: number) => answers[i]?.role ?? "";
  if (!UNIT_ROLES.includes(role(part.index))) return [];
  const rank = (i: number) => (role(i) === "no_planting" ? 0 : 1);
  const keeps = (a: ZonePart, b: ZonePart) => {
    if (rank(a.index) !== rank(b.index)) return rank(a.index) < rank(b.index);
    if (a.hectares !== b.hectares) return a.hectares < b.hectares;
    return a.index < b.index;
  };
  const out: { to: number; hectares: number }[] = [];
  for (const shared of view.overlaps) {
    if (shared.a !== part.index && shared.b !== part.index) continue;
    const other = view.parts.find((p) => p.index === (shared.a === part.index ? shared.b : shared.a));
    if (!other || !UNIT_ROLES.includes(role(other.index))) continue;
    if (keeps(other, part)) out.push({ to: other.index, hectares: shared.hectares });
  }
  return out;
}

/** The area that takes (almost) all of an intervention area's land, or null: the server refuses such an area. */
export function takenBy(view: ZonesView, answers: Record<number, ZoneAnswer>, part: ZonePart): ZonePart | null {
  if (answers[part.index]?.role !== "intervention" || !(part.hectares > 0)) return null;
  const whole = givenUp(view, answers, part).find((g) => g.hectares >= part.hectares * 0.99);
  return whole ? (view.parts.find((p) => p.index === whole.to) ?? null) : null;
}

/** What the list of areas needs before it can be sent, as [field, message] (order_intake.js zoneProblems). */
export function zoneProblems(opts: ZoneOptions, view: ZonesView | null, answers: Record<number, ZoneAnswer>): [string, string][] {
  if (!view || !view.parts.length) return [];
  const m = opts.messages;
  const found: [string, string][] = [];
  for (const part of view.parts) {
    const i = part.index;
    const a = answers[i] ?? { role: "", rows: [] };
    if (!a.role) found.push([`zone-${i}-role`, m.role ?? ""]);
    if (a.role !== "intervention") continue;
    const taker = takenBy(view, answers, part);
    if (taker) found.push([`zone-${i}-role`, (m.nothing_left ?? "").split("{other}").join(String(taker.number))]);
    a.rows.forEach((row, r) => {
      const base = `zone-${i}-${r}`;
      const t = treatmentOf(opts, row.treatment);
      if (!t) {
        found.push([`${base}-treatment`, m.treatment ?? ""]);
        return;
      }
      if (t.system_required && !row.system) found.push([`${base}-system`, m.system ?? ""]);
      if (t.trees && !row.trees_unknown) {
        const trees = row.trees_per_ha.trim();
        if (!trees) found.push([`${base}-trees`, m.trees ?? ""]);
        else if (!/^[0-9]+$/.test(trees) || Number(trees) < 1 || Number(trees) > 100000) found.push([`${base}-trees`, m.trees_invalid ?? ""]);
      }
      const area = row.area_ha.trim();
      if (area && !(Number(area) > 0)) found.push([`${base}-area`, m.area ?? ""]);
      else if (!area && a.rows.length > 1) found.push([`${base}-area`, m.area_several ?? ""]);
      if (t.systems.length && row.system === "hedgerow" && !(Number(row.hedgerow_km) > 0)) found.push([`${base}-km`, m.km ?? ""]);
    });
  }
  if (found.length) found.unshift(["zones", m.summary ?? ""]);
  return found;
}

export function areaText(hectares: number): string {
  if (hectares > 0 && hectares < 1) return `${hectares.toLocaleString("en-GB", { maximumFractionDigits: 2 })} ha`;
  return `${Math.round(hectares || 0).toLocaleString("en-GB")} ha`;
}

/** The line under the file after a successful check (order_intake.js checkBoundary). */
export function boundaryLine(result: BoundaryResult, merged: string): string {
  const ha = Math.round(result.hectares || 0).toLocaleString("en-GB");
  const parts = result.zones?.parts ?? [];
  const many = parts.find((p) => (p.polygons ?? 0) > 1);
  if (many) return `Boundary OK: ${result.polygons.toLocaleString("en-GB")} polygons, about ${ha} ha in all. ${merged}`.trim();
  if (parts.length > 1) return `Boundary OK: ${parts.length} areas, about ${ha} ha in all. Tell us below what each area is.`;
  if (parts.length === 1) return `Boundary OK: one area, about ${ha} ha. Tell us below what it is.`;
  if (result.polygons > 1 && result.largestUsed) {
    return `Several areas found: we analyse the largest one, about ${ha} ha. Areas drawn inside it are analysed as part of it, at one rate; areas outside it are left out.`;
  }
  return `Boundary OK: one area, about ${ha} ha.`;
}

// ── Sending ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The fields each part of the form sends (the backend template's inputs). */
export function sentFields(form: OrderFormData): string[] {
  const project = ["project_title", "type_of_project", "project_type__other", "country_detail_for_carbon_credit"];
  if (form.part === "project") return [...project, "firstname", "lastname", "organisation_name", "email"];
  if (form.part === "details") return wizardSteps(form).flatMap((s) => s.fields).filter((f) => f !== "communications_consent" && f !== "turnstile");
  return [
    ...project,
    "project_description",
    ...wizardSteps(form)
      .filter((s) => s.key === "scale" || s.key === "land" || s.key === "about")
      .flatMap((s) => s.fields),
    ANYTHING_ELSE,
  ];
}

export interface SendInput {
  form: OrderFormData;
  values: Values;
  file: File | null;
  zonesJson: string;
  communications: boolean;
  turnstileToken: string;
  honeypot: string;
}

/** The multipart body of POST /api/intake/submit: the answers, the file and the hidden fields, as the backend form
 * posts them. A field that is not asked (the description of "Other" when hidden, the ownership's) is not sent. */
export function submitBody({ form, values, file, zonesJson: zones, communications, turnstileToken, honeypot }: SendInput): FormData {
  const body = new FormData();
  for (const name of sentFields(form)) {
    if (name === "project_type__other" && !asksDescribe(form, values)) continue;
    if (name === "ownership_status__other" && values.ownership_status !== OTHER_OWNERSHIP) continue;
    const value = name === "email" && form.signedInEmail ? form.signedInEmail : (values[name] ?? "");
    body.append(name, value);
  }
  if (file) body.append("kml_file", file, file.name);
  if (form.zones) body.append(form.zones.field, zones);
  if (form.part !== "project" && communications) body.append("communications_consent", "true");
  if (form.turnstileSiteKey) body.append("cf-turnstile-response", turnstileToken);
  body.append("website_url", honeypot);
  if (form.part !== "details") {
    // "Your details" posts only the order and its part (the study and the campaign stay as step 1 stored them).
    body.append("study", form.preselect.study);
    body.append("code", form.preselect.code);
    for (const [k, v] of Object.entries(form.attribution)) body.append(k, v);
  }
  body.append("order", form.part === "details" ? form.edit : "");
  if (form.part !== "all") body.append("form_part", form.part);
  return body;
}

/** Where a sent form goes next: only the order's own pages (never an address from elsewhere). */
export function nextStep(next: unknown): string | null {
  return typeof next === "string" && next.startsWith("/order/") && !next.startsWith("/order//") ? next : null;
}

/** The starting values: what the backend knows of the signed-in person. */
export function startValues(form: OrderFormData): Values {
  const v: Values = {};
  for (const [k, x] of Object.entries(form.prefill)) if (x) v[k] = x;
  if (form.signedInEmail) v.email = form.signedInEmail;
  return v;
}

/** Saved "Your details" refilled from the order (GET /api/order/{id}/draft): its answers by field name, the business
 * details under the form's names, and the communications choice. Read defensively; nothing unknown is kept. */
export function draftValues(form: OrderFormData, body: unknown): { values: Values; communications: boolean } {
  const d = obj(body);
  const values: Values = {};
  for (const [k, v] of Object.entries(obj(d.answers))) if (typeof v === "string" && v) values[k] = v;
  const b = obj(d.business);
  const business: Record<string, unknown> = { organisation_name: b.organisation, jobtitle: b.jobtitle, business_country: b.business_country, [form.tax.name]: b.tax_registration_number };
  for (const [k, v] of Object.entries(business)) if (typeof v === "string" && v) values[k] = v;
  if (form.signedInEmail) values.email = form.signedInEmail;
  return { values, communications: d.communications_consent === true };
}
