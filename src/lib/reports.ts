/**
 * The Feasibility Reports list: GET /api/report/list (feasibility-earth-app src/api/report.py, the rows from
 * src/controllers/report_list.py). The server pages, searches and filters, and counts every status; it lists only
 * the signed-in account's own projects.
 */
import { arr, num, obj, str } from "@/lib/dashboard";

/** The report's status as the list groups it (report_list.BUCKETS). */
export type ReportBucket = "Completed" | "Generating" | "Failed" | "Not generated";

export const FILTERS: { key: "all" | ReportBucket; label: string }[] = [
  { key: "all", label: "All" },
  { key: "Completed", label: "Ready" },
  { key: "Generating", label: "In progress" },
  { key: "Failed", label: "Failed" },
  { key: "Not generated", label: "Not started" },
];
const BUCKETS: readonly string[] = FILTERS.map((f) => f.key).filter((k) => k !== "all");

/** Rows per page (the backend allows up to 100). */
export const REPORTS_PAGE_SIZE = 20;

export interface ReportQuery {
  search: string;
  /** A status, or "" for every status. */
  status: "" | ReportBucket;
  page: number;
}

export const DEFAULT_REPORT_QUERY: ReportQuery = { search: "", status: "", page: 1 };

/** The backend searches at most 100 characters (Query max_length=100). */
const MAX_SEARCH = 100;

/** The page's own address (?q=&status=&page=) as a query; anything unknown falls back to the default. */
export function readReportQuery(params: URLSearchParams): ReportQuery {
  const status = params.get("status") ?? "";
  const page = Number.parseInt(params.get("page") ?? "", 10);
  return {
    search: (params.get("q") ?? "").slice(0, MAX_SEARCH),
    status: BUCKETS.includes(status) ? (status as ReportBucket) : "",
    page: Number.isFinite(page) && page >= 1 ? page : 1,
  };
}

/** The page's address for a query: only what differs from the default, so a plain visit stays "/reports". */
export function reportQueryString(q: ReportQuery): string {
  const params = new URLSearchParams();
  if (q.search.trim()) params.set("q", q.search.trim());
  if (q.status) params.set("status", q.status);
  if (q.page > 1) params.set("page", String(q.page));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** GET /api/report/list for a query. */
export function reportListPath(q: ReportQuery): string {
  const params = new URLSearchParams({ page: String(q.page), page_size: String(REPORTS_PAGE_SIZE) });
  const search = q.search.trim().slice(0, MAX_SEARCH);
  if (search) params.set("q", search);
  if (q.status) params.set("status", q.status);
  return `/api/report/list?${params.toString()}`;
}

/** A raw report_status in its group, as the backend counts it ("Pending" is in progress; anything unknown not started). */
export function bucketOf(status: string): ReportBucket {
  if (status === "Completed" || status === "Failed") return status;
  if (status === "Generating" || status === "Pending") return "Generating";
  return "Not generated";
}

export interface ReportRow {
  id: string;
  name: string;
  country: string;
  type: string;
  /** Hectares, or null before the eligibility analysis has finished. */
  eligibleHa: number | null;
  /** Tonnes CO₂e (the backend sends megatonnes), or null before the carbon analysis has finished. */
  carbonT: number | null;
  bucket: ReportBucket;
  /** When the report was last generated (only for a ready report); "" otherwise. */
  generatedAt: string;
}

export interface ReportPage {
  rows: ReportRow[];
  page: number;
  totalPages: number;
  total: number;
  counts: Record<"all" | ReportBucket, number>;
}

const orNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function readReportPage(body: unknown): ReportPage {
  const b = obj(body);
  const paging = obj(b.pagination);
  const c = obj(b.counts);
  const rows = arr(b.data).map((raw): ReportRow => {
    const r = obj(raw);
    const mt = orNull(r.carbon_mtco2e);
    const generated = str(r.generated_at);
    return {
      id: str(r._id),
      name: str(r.project_name, "Untitled project"),
      country: str(r.country),
      type: str(r.project_type),
      eligibleHa: orNull(r.eligible_area_ha),
      carbonT: mt === null ? null : mt * 1e6,
      bucket: bucketOf(str(r.report_status)),
      generatedAt: generated === "None" ? "" : generated,
    };
  });
  return {
    rows,
    page: Math.max(1, num(paging.page) || 1),
    totalPages: Math.max(1, num(paging.pages) || 1),
    total: num(paging.total),
    counts: {
      all: num(c.all),
      Completed: num(c.Completed),
      Generating: num(c.Generating),
      Failed: num(c.Failed),
      "Not generated": num(c["Not generated"]),
    },
  };
}
