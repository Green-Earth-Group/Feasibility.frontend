/**
 * The client app's projects pages: the list (GET /api/project/list) and the new-project form
 * (POST /api/project/create), as feasibility-earth-app src/api/project.py and src/schemas/project.py define them.
 *
 * The new-project fields travel in the multipart body with the boundary file, never in the URL, so the contact's
 * name, email and phone stay out of addresses, proxies and access logs (backend create_payload).
 */
import { ApiError } from "@/lib/api/client";
import { COUNTRIES } from "@/lib/countries";
import { type RecentProject, arr, num, obj, readProject, str } from "@/lib/dashboard";

// ── The form's choices (src/schemas/project.py and templates/components/new_project_modal.html) ───────────────

export const PROJECT_TYPES = [
  "Afforestation",
  "Reforestation",
  "Agroforestry",
  "REDD+ (Avoided Deforestation)",
  "Improved Forest Management",
  "Mangrove Restoration",
  "Grassland / Wetland Restoration",
] as const;

export const PROJECT_SIZES = [
  "Less than 1,000 hectares",
  "1,000 – 4,000 hectares",
  "4,000 – 8,000 hectares",
  "8,000 – 15,000 hectares",
  "15,000 – 30,000 hectares",
  "30,000+ hectares",
] as const;

export const OWNERSHIP_TYPES = [
  "Private",
  "Community / Indigenous",
  "Government / Public",
  "NGO / Non-profit",
  "Corporate",
  "Mixed / Multiple",
] as const;

export const TENURES = [
  "Less than 10 years",
  "10–20 years",
  "20–30 years",
  "30–50 years",
  "50+ years",
  "Freehold / Permanent",
] as const;

export const LEGAL_RIGHTS = [
  "Freehold Title",
  "Leasehold",
  "Concession Agreement",
  "Community / Customary Rights",
  "Government Concession",
  "Usufruct Rights",
  "Other",
] as const;

// ── The list ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Rows per page of the list. */
export const PAGE_SIZE = 20;

/** The list's orders: "<field>:<direction>", fields the backend sorts by (src/api/project.py _SORTABLE_FIELDS). */
export const SORTS = [
  { value: "created_at:desc", label: "Newest first" },
  { value: "created_at:asc", label: "Oldest first" },
  { value: "project_name:asc", label: "Name, A to Z" },
  { value: "total_hectares:desc", label: "Largest area" },
  { value: "country:asc", label: "Country" },
] as const;
const SORT_VALUES: readonly string[] = SORTS.map((s) => s.value);

export interface ListQuery {
  search: string;
  /** A project type, or "" for every type. */
  type: string;
  sort: string;
  page: number;
}

export const DEFAULT_QUERY: ListQuery = { search: "", type: "", sort: SORTS[0].value, page: 1 };

/** The page's own address (?q=&type=&sort=&page=) as a query; anything unknown falls back to the default. */
export function readQuery(params: URLSearchParams): ListQuery {
  const type = params.get("type") ?? "";
  const sort = params.get("sort") ?? "";
  const page = Number.parseInt(params.get("page") ?? "", 10);
  return {
    search: (params.get("q") ?? "").slice(0, 200),
    type: (PROJECT_TYPES as readonly string[]).includes(type) ? type : "",
    sort: SORT_VALUES.includes(sort) ? sort : DEFAULT_QUERY.sort,
    page: Number.isFinite(page) && page >= 1 ? page : 1,
  };
}

/** The page's address for a query: only what differs from the default, so a plain visit stays "/projects-list". */
export function queryString(q: ListQuery): string {
  const params = new URLSearchParams();
  if (q.search.trim()) params.set("q", q.search.trim());
  if (q.type) params.set("type", q.type);
  if (q.sort !== DEFAULT_QUERY.sort) params.set("sort", q.sort);
  if (q.page > 1) params.set("page", String(q.page));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** GET /api/project/list for a query. */
export function listPath(q: ListQuery): string {
  const [field, dir] = q.sort.split(":");
  const params = new URLSearchParams({ page: String(q.page), limit: String(PAGE_SIZE), sort_field: field, sort_dir: dir });
  if (q.search.trim()) params.set("search", q.search.trim());
  if (q.type) params.set("project_type", q.type);
  return `/api/project/list?${params.toString()}`;
}

export interface ProjectRow extends RecentProject {
  /** When the project was created, as the backend stores it; "" when unknown. */
  createdAt: string;
}

export interface ProjectPage {
  rows: ProjectRow[];
  page: number;
  totalPages: number;
  total: number;
}

/** The list answer (the whole envelope: the rows are its `data`, the paging its `pagination`). */
export function readProjectPage(body: unknown): ProjectPage {
  const b = obj(body);
  const paging = obj(b.pagination);
  const rows = arr(b.data).map((p) => ({ ...readProject(p), createdAt: str(obj(p).created_at) }));
  return {
    rows,
    page: Math.max(1, num(paging.page) || 1),
    totalPages: Math.max(1, num(paging.total_pages) || 1),
    total: num(paging.total),
  };
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "2026-12-01 09:14:00.123000" → "1 Dec 2026"; "" for anything that is not a date. */
export function formatDate(value: string): string {
  if (!value) return "";
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

// ── The new-project form ───────────────────────────────────────────────────────────────────────────────────────

/** The largest boundary file the backend takes (src/api/project.py MAX_BOUNDARY_FILE_BYTES); nginx stops at 25 MB. */
export const MAX_BOUNDARY_BYTES = 20 * 1024 * 1024;
export const BOUNDARY_EXTENSIONS = [".kml", ".kmz"] as const;

export interface NewProject {
  project_name: string;
  project_type: string;
  project_description: string;
  country: string;
  project_size: string;
  ownership_type: string;
  ownership_tenure_duration: string;
  legal_rights: string;
  full_name: string;
  email: string;
  /** The phone's country (ISO code); its dial code goes in front of the number. */
  dial: string;
  phone: string;
  job_title: string;
  company_name: string;
  company_website: string;
  project_detail: string;
  callback_url: string;
}

export type NewProjectField = keyof NewProject | "kml_file";
export type FieldErrors = Partial<Record<NewProjectField, string>>;

export const EMPTY_PROJECT: NewProject = {
  project_name: "",
  project_type: "",
  project_description: "",
  country: "",
  project_size: "",
  ownership_type: "",
  ownership_tenure_duration: "",
  legal_rights: "",
  full_name: "",
  email: "",
  dial: "KE",
  phone: "",
  job_title: "",
  company_name: "",
  company_website: "",
  project_detail: "",
  callback_url: "",
};

/** The longest each field may be (CreateProject's max_length; the phone is the number without its dial code). */
export const MAX_LENGTHS: Partial<Record<keyof NewProject, number>> = {
  project_name: 200,
  project_description: 5000,
  full_name: 100,
  phone: 20,
  job_title: 100,
  company_name: 200,
  company_website: 200,
  project_detail: 5000,
  callback_url: 2000,
};

const REQUIRED: Record<string, string> = {
  project_name: "Name the project.",
  project_type: "Choose the project type.",
  project_description: "Describe the project in a sentence or two.",
  country: "Choose the country.",
  project_size: "Choose the project's size.",
  ownership_type: "Choose who owns the land.",
  ownership_tenure_duration: "Choose the tenure.",
  legal_rights: "Choose the legal rights over the land.",
  full_name: "Enter the contact's name.",
  email: "Enter the contact's email address.",
  phone: "Enter the contact's phone number.",
  job_title: "Enter the contact's job title.",
  company_name: "Enter the organisation's name.",
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What the visitor must fix before the form is sent; empty when there is nothing. The backend checks it all again. */
export function validateProject(values: NewProject, file: File | null): FieldErrors {
  const errors: FieldErrors = {};
  for (const [field, message] of Object.entries(REQUIRED)) {
    if (!values[field as keyof NewProject].trim()) errors[field as keyof NewProject] = message;
  }
  for (const [field, most] of Object.entries(MAX_LENGTHS)) {
    if (values[field as keyof NewProject].trim().length > (most ?? Infinity)) {
      errors[field as keyof NewProject] = `Keep this to ${most} characters or fewer.`;
    }
  }
  if (values.email.trim() && !EMAIL.test(values.email.trim())) errors.email = "Enter an email address like name@example.org.";
  if (values.phone.trim() && !/^[0-9 ()\-]{4,20}$/.test(values.phone.trim())) errors.phone = "Use digits only, without the country code.";
  if (values.country && !COUNTRIES.some((c) => c.name === values.country)) errors.country = "Choose the country from the list.";
  if (values.company_website.trim() && !/^https?:\/\/\S+\.\S+$/i.test(values.company_website.trim())) {
    errors.company_website = "Enter the full address, starting with https://.";
  }
  if (values.callback_url.trim() && !/^https:\/\/\S+$/i.test(values.callback_url.trim())) {
    errors.callback_url = "The callback must be an https:// address.";
  }
  const fileError = checkBoundaryFile(file);
  if (fileError) errors.kml_file = fileError;
  return errors;
}

/** Why a boundary file cannot be sent, or null when it can. */
export function checkBoundaryFile(file: File | null): string | null {
  if (!file) return "Add the project's boundary as a .kml or .kmz file.";
  const name = file.name.toLowerCase();
  if (!BOUNDARY_EXTENSIONS.some((ext) => name.endsWith(ext))) return "The boundary must be a .kml or .kmz file.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_BOUNDARY_BYTES) return "The boundary file is larger than 20 MB. Simplify the shapes or send it as .kmz.";
  return null;
}

/** "+254 712 345 678" from the phone's country and the number. */
export function phoneNumber(values: NewProject): string {
  const dial = COUNTRIES.find((c) => c.iso === values.dial)?.dial;
  return `${dial ? `+${dial} ` : ""}${values.phone.trim()}`;
}

/** The request body: every field and the boundary file in one multipart form; optional fields only when given. */
export function createForm(values: NewProject, file: File): FormData {
  const form = new FormData();
  const fields: [string, string][] = [
    ["project_name", values.project_name],
    ["project_type", values.project_type],
    ["project_description", values.project_description],
    ["country", values.country],
    ["project_size", values.project_size],
    ["ownership_type", values.ownership_type],
    ["ownership_tenure_duration", values.ownership_tenure_duration],
    ["legal_rights", values.legal_rights],
    ["full_name", values.full_name],
    ["email", values.email],
    ["phone_number", phoneNumber(values)],
    ["job_title", values.job_title],
    ["company_name", values.company_name],
    ["company_website", values.company_website],
    ["project_detail", values.project_detail],
    ["callback_url", values.callback_url],
  ];
  for (const [key, value] of fields) if (value.trim()) form.append(key, value.trim());
  form.append("kml_file", file);
  return form;
}

/** The backend's per-field errors ({data: {errors: [{field, msg}]}}), keyed by this form's fields; the phone number's
 * errors go to the phone. Errors for fields the form does not show are left for the general message. */
export function serverFieldErrors(err: unknown): FieldErrors {
  if (!(err instanceof ApiError)) return {};
  const out: FieldErrors = {};
  for (const e of arr(obj(err.data).errors)) {
    const field = str(obj(e).field).split(".").pop() ?? "";
    const key = (field === "phone_number" ? "phone" : field) as NewProjectField;
    if (key === "kml_file" || key in EMPTY_PROJECT) out[key] = str(obj(e).msg, "Check this field.");
  }
  return out;
}

/** The sentence over the form when sending failed. */
export function createErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return "We couldn't create the project. Please try again.";
  if (err.code === "PAYLOAD_TOO_LARGE") return "The boundary file is too large to upload. Keep it under 20 MB.";
  if (err.code === "NETWORK_ERROR") return err.message;
  if (Object.keys(serverFieldErrors(err)).length) return "Some details need another look. They are marked below.";
  return err.serverMessage ?? "We couldn't create the project. Please try again.";
}
