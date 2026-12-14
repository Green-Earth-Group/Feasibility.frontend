import COUNTRIES from "./countries.json";

/**
 * The New Project form's logic (static/js/new_project.js), without the page: the country lists, the checks before
 * sending, the request /api/project/create expects (fields in the query, the file and the method override in the
 * body) and the message from any of the API's error shapes.
 */
export interface Country {
  n: string;
  c: string;
  d: string;
}
export const COUNTRY_LIST: Country[] = COUNTRIES;

export function flagEmoji(iso2: string): string {
  if (!iso2 || iso2.length !== 2) return "🏳️";
  const base = 0x1f1e6;
  const u = iso2.toUpperCase();
  return String.fromCodePoint(base + u.charCodeAt(0) - 65, base + u.charCodeAt(1) - 65);
}

/** The dial codes, ascending, then by name. */
export const DIAL_CODES: Country[] = COUNTRY_LIST.slice().sort((a, b) => parseInt(a.d, 10) - parseInt(b.d, 10) || a.n.localeCompare(b.n));
export const DEFAULT_DIAL: Country = DIAL_CODES.find((c) => c.c === "KE") ?? DIAL_CODES.find((c) => c.c === "US") ?? DIAL_CODES[0];

export function dialMatches(filter: string): Country[] {
  const q = filter.toLowerCase().replace(/^\+/, "").trim();
  return DIAL_CODES.filter((c) => !q || c.d.startsWith(q) || c.n.toLowerCase().includes(q));
}

export const MAX_BOUNDARY_FILE_BYTES = 20 * 1024 * 1024;
export const FILE_TOO_LARGE = "The boundary file is larger than 20 MB. Export the boundary again with only the project area.";

/** Required fields, by id, in the order checked. */
export const REQUIRED: Array<[id: string, label: string]> = [
  ["pName", "Project name"],
  ["pType", "Project type"],
  ["pCountry", "Country"],
  ["pSize", "Project size"],
  ["pDesc", "Description"],
  ["pOwnership", "Ownership type"],
  ["pTenure", "Tenure duration"],
  ["pLegal", "Legal rights"],
  ["cName", "Full name"],
  ["cEmail", "Email"],
  ["cPhone", "Phone number"],
  ["cTitle", "Job title"],
  ["cCompany", "Company name"],
];

export type Values = Record<string, string>;
export interface Override {
  method: string;
  note: string;
}

/** The first problem before sending, with the field to focus, or null. */
export function problem(values: Values, file: File | null, override: { on: boolean; method: string; note: string; min: number } | null): { msg: string; focus?: string } | null {
  for (const [id, label] of REQUIRED) if (!(values[id] ?? "").trim()) return { msg: `Please fill in: ${label}`, focus: id };
  if (!file) return { msg: "Please upload a KML or KMZ boundary file." };
  const ext = file.name.split(".").pop()!.toLowerCase();
  if (!["kml", "kmz"].includes(ext)) return { msg: "Only .kml and .kmz files are accepted." };
  if (file.size > MAX_BOUNDARY_FILE_BYTES) return { msg: FILE_TOO_LARGE };
  if (override?.on && override.note.trim().length < override.min)
    return { msg: `Say why this method should run (at least ${override.min} characters).`, focus: "forceNote" };
  return null;
}

/** The request: the project's fields as query parameters, only the file and the override in the body. */
export function createRequest(values: Values, dial: string, file: File, override: Override | null): { url: string; body: FormData } {
  const v = (id: string) => (values[id] ?? "").trim();
  const params = new URLSearchParams();
  params.append("project_name", v("pName"));
  params.append("project_type", values.pType ?? "");
  params.append("country", v("pCountry"));
  params.append("project_size", values.pSize ?? "");
  params.append("project_description", v("pDesc"));
  params.append("ownership_type", v("pOwnership"));
  params.append("ownership_tenure_duration", v("pTenure"));
  params.append("legal_rights", v("pLegal"));
  params.append("full_name", v("cName"));
  params.append("email", v("cEmail"));
  params.append("phone_number", `${dial} ${v("cPhone")}`.trim());
  params.append("job_title", v("cTitle"));
  params.append("company_name", v("cCompany"));
  if (v("cWebsite")) params.append("company_website", v("cWebsite"));
  if (v("pDetail")) params.append("project_detail", v("pDetail"));
  if (v("pCallback")) params.append("callback_url", v("pCallback"));
  const body = new FormData();
  body.append("kml_file", file);
  if (override) {
    body.append("force_method", override.method);
    body.append("force_note", override.note.trim());
  }
  return { url: `/api/project/create?${params.toString()}`, body };
}

interface ErrorShape {
  data?: { errors?: Array<{ field?: string; msg: string }> };
  detail?: string | { message?: string } | Array<{ loc?: unknown[]; msg: string }>;
  msg?: string;
}

/** Every problem the API names, with its field: "project_name: Field required · country: Field required". */
export function errorMessage(json: ErrorShape | null | undefined): string {
  const describe = (field: unknown, msg: string) => (field ? `${field}: ${msg}` : msg);
  const errors = json?.data?.errors;
  if (Array.isArray(errors) && errors.length) return errors.map((e) => describe(e.field, e.msg)).join(" · ");
  const detail = json?.detail;
  if (Array.isArray(detail) && detail.length) return detail.map((e) => describe(Array.isArray(e.loc) ? e.loc[e.loc.length - 1] : "", e.msg)).join(" · ");
  if (typeof detail === "string") return detail;
  return (detail as { message?: string } | undefined)?.message || json?.msg || "Failed to create project.";
}
