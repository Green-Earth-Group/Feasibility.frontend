/**
 * The client dashboard's data: what GET /api/project/stats and GET /api/auth/me answer
 * (feasibility-earth-app: src/api/project.py dashboard_stats, src/engine/dashboard_overview.py, src/api/auth.py me),
 * read defensively into the shapes the page draws, plus the number formats and chart geometry it uses.
 *
 * Every figure the backend leaves out, or sends as something other than a finite number, reads as 0, so an older
 * backend or a half-finished analysis shows zeros, never a broken page.
 */

export interface Account {
  name: string;
  initials: string;
  email: string;
  role: string;
}

export interface RecentProject {
  id: string;
  name: string;
  type: string;
  country: string;
  hectares: number;
  status: string;
}

export interface CarbonPoint {
  year: number;
  low: number;
  avg: number;
  high: number;
}

export interface DashboardData {
  projects: number;
  analyses: number;
  assessedHa: number;
  eligibleHa: number;
  notEligibleHa: number;
  notAssessedHa: number;
  /** Eligible share of the assessed area, 0-100. */
  eligiblePct: number;
  carbon: { low: number; avg: number; high: number };
  byCountry: { country: string; count: number }[];
  carbonByYear: CarbonPoint[];
  recent: RecentProject[];
}

type Json = Record<string, unknown>;

const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, fallback = ""): string => (typeof v === "string" && v.trim() ? v.trim() : fallback);

export function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

/** The stats answer's `data`, as the page uses it. */
export function readStats(data: unknown): DashboardData {
  const d = obj(data);
  const counts = obj(d.counts);
  const overview = obj(d.overview);
  const portfolio = obj(overview.portfolio);
  const carbon = obj(portfolio.carbon_tco2e);
  const assessedHa = num(portfolio.assessed_ha);
  const eligibleHa = num(portfolio.eligible_ha);
  const notEligibleHa = num(portfolio.not_eligible_ha);
  const notAssessed =
    "not_assessed_ha" in portfolio ? num(portfolio.not_assessed_ha) : Math.max(assessedHa - eligibleHa - notEligibleHa, 0);
  // An older backend sends the average in megatonnes only.
  const avg = "avg" in carbon ? num(carbon.avg) : num(portfolio.carbon_mtco2e) * 1e6;

  return {
    projects: num(counts.projects),
    analyses: num(counts.analyses),
    assessedHa,
    eligibleHa,
    notEligibleHa,
    notAssessedHa: notAssessed,
    eligiblePct: num(portfolio.eligible_pct),
    carbon: { low: "low" in carbon ? num(carbon.low) : avg, avg, high: "high" in carbon ? num(carbon.high) : avg },
    byCountry: arr(overview.by_country)
      .map((c) => ({ country: str(obj(c).country, "Unknown"), count: num(obj(c).count) }))
      .filter((c) => c.count > 0),
    carbonByYear: arr(overview.carbon_by_year)
      .map((p) => {
        const point = obj(p);
        return { year: num(point.year), low: num(point.low), avg: num(point.avg), high: num(point.high) };
      })
      .filter((p) => p.year >= 1)
      .sort((a, b) => a.year - b.year),
    recent: arr(d.recent_projects).map((p) => {
      const project = obj(p);
      return {
        id: str(project._id),
        name: str(project.project_name, "Untitled project"),
        type: str(project.project_type, "—"),
        country: str(project.country, "—"),
        hectares: num(project.total_hectares),
        status: str(project.status, "pending"),
      };
    }),
  };
}

/** The /me answer's `data`; null when it is not usable (the side card then shows no name). */
export function readAccount(data: unknown): Account | null {
  const d = obj(data);
  const name = str(d.name);
  if (!name) return null;
  return { name, initials: str(d.initials, name.slice(0, 2).toUpperCase()), email: str(d.email), role: str(d.role) };
}

// ── Formats ────────────────────────────────────────────────────────────────────────────────────────────────────

const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const oneDp = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

/** 1234.5 → "1,235"; below 10, one decimal ("7.5"). */
export function formatNumber(n: number): string {
  return Math.abs(n) < 10 ? oneDp.format(n) : whole.format(n);
}

/** Tonnes, shortened: 950 → "950", 4 200 → "4.2k", 12 400 → "12.4k", 3 200 000 → "3.2M". */
export function formatTonnes(t: number): string {
  const a = Math.abs(t);
  if (a >= 1e6) return `${oneDp.format(t / 1e6)}M`;
  if (a >= 1e3) return `${oneDp.format(t / 1e3)}k`;
  return formatNumber(t);
}

export function formatPct(p: number): string {
  return `${oneDp.format(p)}%`;
}

/** The report status as the badge says it. The backend sends "done", "running" or "pending"
 * (src/api/project.py _REPORT_STATUS_MAP). */
export const STATUS_LABELS: Record<string, string> = {
  done: "Report ready",
  running: "Report in progress",
  pending: "Analysing",
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status.toLowerCase()] ?? STATUS_LABELS.pending;
}

// ── Chart geometry ────────────────────────────────────────────────────────────────────────────────────────────

/** A "nice" upper bound and tick step for an axis from 0 to max (1, 2, 2.5 or 5 × a power of ten). */
export function niceScale(max: number, ticks = 4): { top: number; step: number } {
  if (!(max > 0)) return { top: 1, step: 0.25 };
  const raw = max / ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  return { top: step * Math.ceil(max / step), step };
}

/** Donut segments as stroke dash values on a circle of circumference `c`: [{dash, offset}] per value. */
export function donutSegments(values: number[], c: number): { dash: number; gap: number; offset: number }[] {
  const total = values.reduce((t, v) => t + Math.max(v, 0), 0);
  let start = 0;
  return values.map((v) => {
    const len = total > 0 ? (Math.max(v, 0) / total) * c : 0;
    const segment = { dash: len, gap: c - len, offset: -start };
    start += len;
    return segment;
  });
}

/** The years to mark on the carbon chart, or to list in its table: at most `most`, on a step of 5, 10, 15… years,
 * always ending with the last year. Up to `most` years are all shown. */
export function markedYears(points: CarbonPoint[], most = 8): CarbonPoint[] {
  if (points.length <= most) return points;
  const last = points[points.length - 1];
  const step = 5 * Math.max(1, Math.ceil(last.year / (5 * most)));
  const picked = points.filter((p) => p.year % step === 0 && p.year !== last.year);
  return [...picked.slice(-(most - 1)), last];
}
