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
  /** The name's two parts, for the account page's form ("" from a backend that does not send them yet). */
  firstName: string;
  lastName: string;
  initials: string;
  email: string;
  role: string;
}

/** The analyses a feasibility study runs, in order (feasibility-earth-app src/engine/dashboard_overview.py STEPS). */
export const STEPS = [
  { key: "Eligibility", label: "Eligibility" },
  { key: "LULC", label: "Land use" },
  { key: "Topography", label: "Topography" },
  { key: "Soil", label: "Soil" },
  { key: "Climatology", label: "Climate" },
  { key: "Species", label: "Species" },
  { key: "CarbonSequestration", label: "Carbon" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];
export type StepState = "done" | "running" | "failed" | "not_started";
const STATES: readonly string[] = ["done", "running", "failed", "not_started"];

export const STATE_LABELS: Record<StepState, string> = {
  done: "Done",
  running: "Running",
  failed: "Failed",
  not_started: "Not started",
};

export interface RecentProject {
  id: string;
  name: string;
  type: string;
  country: string;
  hectares: number;
  status: string;
  /** Each step's state; every step present. */
  steps: Record<StepKey, StepState>;
  /** null until the project's eligibility (or carbon) analysis is complete. */
  eligibleHa: number | null;
  eligiblePct: number | null;
  carbon: number | null;
}

export interface StepSummary {
  key: StepKey;
  label: string;
  done: number;
  running: number;
  failed: number;
  notStarted: number;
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
  reportsReady: number;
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
  steps: StepSummary[];
}

type Json = Record<string, unknown>;

export const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown, fallback = ""): string => (typeof v === "string" && v.trim() ? v.trim() : fallback);
const orNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function readSteps(v: unknown): Record<StepKey, StepState> {
  const given = obj(v);
  return Object.fromEntries(
    STEPS.map(({ key }) => [key, typeof given[key] === "string" && STATES.includes(given[key] as string) ? given[key] : "not_started"]),
  ) as Record<StepKey, StepState>;
}

export function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

/** One project row, as GET /api/project/stats (recent_projects) and GET /api/project/list send it. */
export function readProject(p: unknown): RecentProject {
  const project = obj(p);
  return {
    id: str(project._id),
    name: str(project.project_name, "Untitled project"),
    type: str(project.project_type, "—"),
    country: str(project.country, "—"),
    hectares: num(project.total_hectares),
    status: str(project.status, "pending"),
    steps: readSteps(project.steps),
    eligibleHa: orNull(project.eligible_ha),
    eligiblePct: orNull(project.eligible_pct),
    carbon: orNull(project.carbon_tco2e),
  };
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
    reportsReady: num(counts.reports_ready),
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
    recent: arr(d.recent_projects).map(readProject),
    // A step the answer leaves out has not started for any project.
    steps: STEPS.map(({ key, label }) => {
      const row = obj(arr(overview.steps).find((r) => obj(r).step === key));
      const [done, running, failed] = [num(row.done), num(row.running), num(row.failed)];
      const notStarted = "not_started" in row ? num(row.not_started) : Math.max(num(counts.projects) - done - running - failed, 0);
      return { key, label, done, running, failed, notStarted };
    }),
  };
}

/** The /me answer's `data`; null when it is not usable (the side card then shows no name). */
export function readAccount(data: unknown): Account | null {
  const d = obj(data);
  const name = str(d.name);
  if (!name) return null;
  return {
    name,
    firstName: str(d.first_name),
    lastName: str(d.last_name),
    initials: str(d.initials, name.slice(0, 2).toUpperCase()),
    email: str(d.email),
    role: str(d.role),
  };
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

/** The years to mark on the carbon chart, or to list in its table: at most `most`, on a step of 5, 10, 15… years,
 * always ending with the last year. Up to `most` years are all shown. */
export function markedYears(points: CarbonPoint[], most = 8): CarbonPoint[] {
  if (points.length <= most) return points;
  const last = points[points.length - 1];
  const step = 5 * Math.max(1, Math.ceil(last.year / (5 * most)));
  const picked = points.filter((p) => p.year % step === 0 && p.year !== last.year);
  return [...picked.slice(-(most - 1)), last];
}
