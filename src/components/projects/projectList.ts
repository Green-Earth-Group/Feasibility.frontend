/** The projects list's logic (templates/project_list.html), from GET /api/project/list. */
export interface ListProject {
  _id?: string;
  project_name?: string;
  project_type?: string;
  country?: string;
  total_hectares?: number | null;
  project_size?: string | null;
  status?: string;
  company_name?: string;
  created_at?: string;
}

export interface ListState {
  page: number;
  limit: number;
  search: string;
  projectType: string;
  projectSize: string;
  sortField: string;
  sortDir: "asc" | "desc";
}

export const INITIAL: ListState = { page: 1, limit: 10, search: "", projectType: "", projectSize: "", sortField: "created_at", sortDir: "desc" };

/** The request. The size filter is not sent: the original keeps it on the page only. */
export function listQuery(s: ListState): string {
  const params = new URLSearchParams({ page: String(s.page), limit: String(s.limit), sort_field: s.sortField, sort_dir: s.sortDir });
  if (s.search) params.set("search", s.search);
  if (s.projectType) params.set("project_type", s.projectType);
  return params.toString();
}

/** Sorting a column: the same one turns its direction, another starts ascending. */
export function sortBy(s: ListState, field: string): ListState {
  if (s.sortField === field) return { ...s, sortDir: s.sortDir === "asc" ? "desc" : "asc", page: 1 };
  return { ...s, sortField: field, sortDir: "asc", page: 1 };
}

/** The page's own sort of what the server answered, as the original. */
export function sorted(list: ListProject[], field: string, dir: "asc" | "desc"): ListProject[] {
  return list.slice().sort((a, b) => {
    let av: unknown = (a as Record<string, unknown>)[field] ?? "";
    let bv: unknown = (b as Record<string, unknown>)[field] ?? "";
    if (typeof av === "string") av = av.toLowerCase();
    if (typeof bv === "string") bv = bv.toLowerCase();
    if ((av as number) < (bv as number)) return dir === "asc" ? -1 : 1;
    if ((av as number) > (bv as number)) return dir === "asc" ? 1 : -1;
    return 0;
  });
}

/** The page buttons: all of them up to 7, else 1 … around … last. */
export function paginate(current: number, total: number): Array<number | "…"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | "…"> = [1];
  if (current > 3) pages.push("…");
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
  if (current < total - 2) pages.push("…");
  pages.push(total);
  return pages;
}

export function formatDate(str?: string): string {
  if (!str) return "—";
  const d = new Date(str);
  return isNaN(d.getTime()) ? "Invalid Date" : d.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
}

export const initials = (name?: string) => (name || "P").slice(0, 2).toUpperCase();
export const badgeClass = (type?: string) => ((type || "").toLowerCase() === "afforestation" ? "badge-afforestation" : "badge-reforestation");

/**
 * One page of the list. A failed request is an error for the page to show: no stand-in projects (the original made
 * some up, generateDemoProjects, which a visitor could not tell from real ones).
 */
export async function loadList(s: ListState, fetcher: typeof fetch): Promise<{ projects: ListProject[]; total: number; totalPages: number } | null> {
  try {
    const res = await fetcher(`/api/project/list?${listQuery(s)}`);
    if (!res.ok) throw new Error("API error");
    const json = (await res.json()) as { data?: ListProject[]; pagination?: { total?: number; total_pages?: number } };
    const projects = json.data || [];
    const total = json.pagination?.total ?? projects.length;
    return { projects: sorted(projects, s.sortField, s.sortDir), total, totalPages: json.pagination?.total_pages ?? Math.ceil(total / s.limit) };
  } catch {
    return null;
  }
}
