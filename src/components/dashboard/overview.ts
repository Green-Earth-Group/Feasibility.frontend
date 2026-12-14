/** The Overview's figures (templates/dashboard.html), from GET /api/project/stats. */
export interface Stats {
  counts: { projects: number; analyses: number; users: number };
  overview: Overview | null;
  recent: RecentProject[];
}
export interface Overview {
  portfolio?: { assessed_ha?: number | null; eligible_ha?: number | null; eligible_pct?: number | null; carbon_mtco2e?: number | null };
  eligibility?: { eligible?: number; not_eligible?: number; not_assessed?: number };
  by_country?: Array<{ country: string; count: number }>;
}
export interface RecentProject {
  _id?: string;
  project_name?: string;
  project_type?: string;
  country?: string;
  total_hectares?: number | null;
  project_size?: string | null;
  status?: string;
}

export function readStats(json: unknown): Stats {
  const data = ((json ?? {}) as { data?: { counts?: Record<string, unknown>; overview?: Overview; recent_projects?: RecentProject[] } }).data ?? {};
  const c = data.counts ?? {};
  return {
    counts: { projects: Number(c.projects ?? 0), analyses: Number(c.analyses ?? 0), users: Number(c.users ?? 0) },
    overview: data.overview ?? null,
    recent: data.recent_projects ?? [],
  };
}

export const ha = (n: number | null | undefined) => `${(n == null ? 0 : Number(n)).toLocaleString(undefined, { maximumFractionDigits: 0 })} ha`;

export function eligibility(e: Overview["eligibility"] = {}) {
  const eligible = e.eligible || 0;
  const notEligible = e.not_eligible || 0;
  const notAssessed = e.not_assessed || 0;
  const total = eligible + notEligible + notAssessed;
  const eEnd = total ? (eligible / total) * 100 : 0;
  const neEnd = total ? eEnd + (notEligible / total) * 100 : 0;
  return {
    eligible,
    notEligible,
    notAssessed,
    pct: `${total ? Math.round((eligible / total) * 100) : 0}%`,
    gradient: `conic-gradient(var(--forest-sage) 0 ${eEnd}%, #c0392b ${eEnd}% ${neEnd}%, rgba(26,26,24,0.12) ${neEnd}% 100%)`,
  };
}

export function countryBars(list: Overview["by_country"] = []) {
  const max = Math.max(1, ...list.map((c) => c.count || 0));
  return list.map((c) => ({ ...c, width: `${Math.round((c.count / max) * 100)}%` }));
}

export function hectareText(p: RecentProject): string {
  if (p.total_hectares) return `${Number(p.total_hectares).toLocaleString()} ha`;
  return p.project_size || "—";
}

export const STATUS: Record<string, [dot: string, label: string]> = {
  done: ["dot-done", "Complete"],
  running: ["dot-running", "Running"],
  pending: ["dot-pending", "Pending"],
};

/** "Feasibility.Earth · December 2026". */
export function topbarDate(now = new Date()): string {
  return `Feasibility.Earth · ${now.toLocaleString("en", { month: "long" })} ${now.getFullYear()}`;
}
