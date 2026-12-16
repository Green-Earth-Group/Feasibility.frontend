/** The reports list's logic (templates/reports.html), without the page. The list itself is GET /api/report/list. */
export const FILTERS = [
  { key: "all", label: "All" },
  { key: "Completed", label: "Completed" },
  { key: "Generating", label: "Generating" },
  { key: "Failed", label: "Failed" },
  { key: "Not generated", label: "Not generated" },
] as const;

export type Bucket = "Completed" | "Generating" | "Failed" | "Not generated";

export interface ReportRow {
  _id: string;
  project_name?: string | null;
  country?: string | null;
  project_type?: string | null;
  eligible_area_ha?: number | null;
  carbon_mtco2e?: number | null;
  report_status?: string | null;
  generated_at?: string | null;
}

export interface Pagination {
  page: number;
  page_size: number;
  total: number;
  pages: number;
}

export interface ReportList {
  data: ReportRow[];
  counts: Record<string, number>;
  pagination: Pagination;
}

export function bucket(status: string | null | undefined): Bucket {
  if (status === "Completed") return "Completed";
  if (status === "Failed") return "Failed";
  if (status === "Generating" || status === "Pending") return "Generating";
  return "Not generated";
}

export const hectares = (n: number | null | undefined) => (n == null ? "—" : `${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })} ha`);
export const carbon = (n: number | null | undefined) => (n == null ? "—" : `${Number(n).toFixed(2)} MtCO₂e`);

export function generated(s: string | null | undefined): string {
  if (!s || s === "None") return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
}

export function listQuery(page: number, q: string, filter: string): string {
  const params = new URLSearchParams({ page: String(page) });
  const query = q.trim().slice(0, 100);
  if (query) params.set("q", query);
  if (filter !== "all") params.set("status", filter);
  return params.toString();
}

/** The answer read as the original does, with its fallbacks. */
export function readList(json: unknown): ReportList {
  const j = (json ?? {}) as Partial<ReportList>;
  const data = j.data ?? [];
  return { data, counts: j.counts ?? {}, pagination: j.pagination ?? { page: 1, page_size: data.length, total: data.length, pages: 1 } };
}

export function range(p: Pagination): string {
  const first = p.total ? (p.page - 1) * p.page_size + 1 : 0;
  return `${first}–${Math.min(p.total, p.page * p.page_size)} of ${p.total}`;
}
