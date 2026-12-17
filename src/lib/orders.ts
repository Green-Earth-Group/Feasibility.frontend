import { type CarbonPoint, arr, obj, str } from "@/lib/dashboard";

/**
 * The signed-in account's orders, as GET /api/account/orders answers them (feasibility-earth-app
 * src/schemas/account.py AccountOrderCard: whitelisted fields only, scoped to the account, those that need action
 * first, then the newest). Every field is read defensively: an odd answer shows less, never breaks the page.
 */
export const STAGES = {
  awaiting_payment: { label: "Awaiting payment", tone: "amber" },
  action_needed: { label: "Action needed", tone: "earth" },
  order_received: { label: "Order received", tone: "green" },
  analysing: { label: "Analysing your site", tone: "green" },
  in_review: { label: "Expert review", tone: "green" },
  released: { label: "Report ready", tone: "solid" },
  refunded: { label: "Refunded", tone: "muted" },
} as const;
export type Stage = keyof typeof STAGES;

/** The steps an order goes through once paid (feasibility-earth-app src/engine/orders/status.py RAIL). */
export const RAIL: readonly Stage[] = ["order_received", "analysing", "in_review", "released"];

/** One step of an order's history, as its customer sees it (AccountOrderEvent: a fixed label and when). */
export interface OrderEvent {
  label: string;
  /** ISO 8601 date and time in UTC ("2026-12-17T10:38:00Z"). */
  at: string;
}

export interface OrderCard {
  publicId: string;
  ref: string;
  projectName: string;
  tier: string;
  amount: string;
  /** ISO date (YYYY-MM-DD), or "". */
  placedAt: string;
  stage: Stage | null;
  /** When the report is due, while received, analysing or in review (ISO date), or "". */
  expectedBy: string;
  /** When the report was released (ISO date), or "". */
  releasedAt: string;
  /** Analysing for longer than promised, or the report failed: the team is on it. */
  stalled: boolean;
  /** The order's latest step, or null. */
  latest: OrderEvent | null;
  /** The released results can be read in the app (/account/orders/{id}/results); false: the PDF only. */
  results: boolean;
  /** The released study's headline figures (FET-85), or null (not released, or released as a PDF only). */
  figures: StudyFigures | null;
}

/** One released study's headline figures (feasibility-earth-app src/engine/orders/results.py study_figures). */
export interface StudyFigures {
  hectares: number | null;
  eligibleHa: number | null;
  notEligibleHa: number | null;
  eligiblePct: number | null;
  eligible: boolean | null;
  /** Carbon over the crediting period, tCO2e. */
  carbon: { low: number; avg: number; high: number } | null;
  /** Cumulative carbon by the end of each project year, tCO2e. */
  carbonByYear: CarbonPoint[];
}

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The figures, read defensively: null unless the answer holds an object. */
export function readFigures(value: unknown): StudyFigures | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const f = obj(value);
  const c = obj(f.carbon);
  const carbon = fin(c.low) !== null && fin(c.avg) !== null && fin(c.high) !== null ? { low: c.low as number, avg: c.avg as number, high: c.high as number } : null;
  const carbonByYear = arr(f.carbon_by_year)
    .map(obj)
    .filter((p) => Number.isInteger(p.year) && (p.year as number) >= 1 && fin(p.low) !== null && fin(p.avg) !== null && fin(p.high) !== null)
    .map((p) => ({ year: p.year as number, low: p.low as number, avg: p.avg as number, high: p.high as number }));
  return {
    hectares: fin(f.hectares),
    eligibleHa: fin(f.eligible_ha),
    notEligibleHa: fin(f.not_eligible_ha),
    eligiblePct: fin(f.eligible_pct),
    eligible: typeof f.eligible === "boolean" ? f.eligible : null,
    carbon,
    carbonByYear,
  };
}

/** The account's released studies added up, for the dashboard (as the client dashboard adds its projects). */
export interface Portfolio {
  /** Released studies with figures. */
  studies: OrderCard[];
  hectares: number;
  eligibleHa: number;
  notEligibleHa: number;
  /** Area of those studies not classed either way by their eligibility analysis. */
  notAssessedHa: number;
  /** Eligible share of the area studied, 0-100 (0 when no area). */
  eligiblePct: number;
  carbon: { low: number; avg: number; high: number };
  /** How many of the studies hold a carbon estimate. */
  withCarbon: number;
  carbonByYear: CarbonPoint[];
}

/** Each study's cumulative carbon per project year, added up; a study whose period ended keeps its final total. */
export function sumCarbonByYear(series: CarbonPoint[][]): CarbonPoint[] {
  const horizon = Math.max(0, ...series.flatMap((s) => s.map((p) => p.year)));
  const out: CarbonPoint[] = [];
  for (let year = 1; year <= horizon; year++) {
    const point = { year, low: 0, avg: 0, high: 0 };
    for (const s of series) {
      const reached = s.filter((p) => p.year <= year).sort((a, b) => b.year - a.year)[0];
      if (!reached) continue;
      point.low += reached.low;
      point.avg += reached.avg;
      point.high += reached.high;
    }
    out.push({ year, low: Math.round(point.low * 10) / 10, avg: Math.round(point.avg * 10) / 10, high: Math.round(point.high * 10) / 10 });
  }
  return out;
}

export function portfolio(orders: OrderCard[]): Portfolio {
  const studies = orders.filter((o) => o.stage === "released" && o.figures);
  const sum = (pick: (f: StudyFigures) => number | null) => studies.reduce((t, o) => t + (pick(o.figures as StudyFigures) ?? 0), 0);
  const hectares = sum((f) => f.hectares);
  const eligibleHa = sum((f) => f.eligibleHa);
  const notEligibleHa = sum((f) => f.notEligibleHa);
  const withCarbon = studies.filter((o) => o.figures?.carbon).length;
  return {
    studies,
    hectares,
    eligibleHa,
    notEligibleHa,
    notAssessedHa: Math.max(hectares - eligibleHa - notEligibleHa, 0),
    eligiblePct: hectares > 0 ? (eligibleHa / hectares) * 100 : 0,
    carbon: { low: sum((f) => f.carbon?.low ?? null), avg: sum((f) => f.carbon?.avg ?? null), high: sum((f) => f.carbon?.high ?? null) },
    withCarbon,
    carbonByYear: sumCarbonByYear(studies.map((o) => o.figures?.carbonByYear ?? [])),
  };
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/** One history step, read defensively: null unless it has a label and a UTC time. */
export function readEvent(value: unknown): OrderEvent | null {
  const r = obj(value);
  const label = str(r.label);
  const at = str(r.at);
  return label && ISO_TIME.test(at) ? { label, at } : null;
}

/** An order's history (oldest first), keeping only well-formed steps. */
export function readTimeline(value: unknown): OrderEvent[] {
  return arr(value)
    .map(readEvent)
    .filter((e): e is OrderEvent => e !== null);
}

const WHEN = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });

/** "2026-12-17T10:38:00Z" → "17 Dec 2026, 10:38 UTC". */
export function eventTime(at: string): string {
  return ISO_TIME.test(at) ? `${WHEN.format(new Date(at))} UTC` : "";
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = (v: unknown): string => (typeof v === "string" && ISO_DATE.test(v) ? v : "");

/** An order's public id (src/engine/orders/keys.py well_formed): never sent on, or put in a link, otherwise. */
const PUBLIC_ID = /^[A-Za-z0-9_-]{16,64}$/;

/** The cards from the answer: GET /api/account/orders answers a bare list (no {success, data} envelope). */
export function readOrders(body: unknown): OrderCard[] {
  const rows = Array.isArray(body) ? body : obj(body).data;
  return arr(rows)
    .map((row): OrderCard | null => {
      const r = obj(row);
      const publicId = str(r.public_id);
      if (!PUBLIC_ID.test(publicId)) return null;
      const stage = str(r.stage);
      return {
        publicId,
        ref: str(r.ref),
        projectName: str(r.project_name, "Your project"),
        tier: str(r.tier),
        amount: str(r.amount_label) === "—" ? "" : str(r.amount_label),
        placedAt: isoDate(r.placed_at),
        stage: stage in STAGES ? (stage as Stage) : null,
        expectedBy: isoDate(r.expected_by),
        releasedAt: isoDate(r.released_at),
        stalled: r.stalled === true,
        latest: readEvent(r.latest),
        results: r.results === true,
        figures: readFigures(r.figures),
      };
    })
    .filter((o): o is OrderCard => o !== null);
}

/** Where an order's own button goes: on to payment while it awaits one, else its page. */
export function orderAction(o: OrderCard): { href: string; label: string; primary: boolean } {
  const id = encodeURIComponent(o.publicId);
  return o.stage === "awaiting_payment"
    ? { href: `/order/${id}`, label: "Continue to payment", primary: true }
    : { href: `/account/orders/${id}`, label: o.stage === "released" ? "Get the report" : "View order", primary: o.stage === "action_needed" };
}

/** Orders that need the customer: awaiting payment, or action needed. */
export function needsAction(o: OrderCard): boolean {
  return o.stage === "awaiting_payment" || o.stage === "action_needed";
}

/** How far along the paid steps an order is (0–4), or null outside them (not paid, action needed, refunded). */
export function railStep(stage: Stage | null): number | null {
  const i = stage ? RAIL.indexOf(stage) : -1;
  return i < 0 ? null : i + 1;
}

const LONG = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "2026-10-12" → "12 October 2026", as the backend's pages write it. */
export function longDate(iso: string): string {
  return iso ? LONG.format(new Date(`${iso}T00:00:00Z`)) : "";
}

// ── The list's groups: the figures on top and the filter chips ────────────────────────────────────────────────

/** Where an order belongs on the list: it needs the customer, is being worked on, has its report, or is closed. */
export type OrderGroup = "needs" | "progress" | "ready" | "closed";

export const GROUPS: { key: OrderGroup; label: string }[] = [
  { key: "needs", label: "Needs you" },
  { key: "progress", label: "In progress" },
  { key: "ready", label: "Reports ready" },
  { key: "closed", label: "Refunded" },
];

export function groupOf(o: OrderCard): OrderGroup {
  if (needsAction(o)) return "needs";
  if (o.stage === "released") return "ready";
  if (o.stage === "refunded") return "closed";
  return "progress";
}

/** How many orders are in each group. */
export function groupCounts(orders: OrderCard[]): Record<OrderGroup, number> {
  const counts: Record<OrderGroup, number> = { needs: 0, progress: 0, ready: 0, closed: 0 };
  for (const o of orders) counts[groupOf(o)] += 1;
  return counts;
}

/** "2026-10-12" → "12 Oct 2026", for the table. */
const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export function shortDate(iso: string): string {
  return iso ? SHORT.format(new Date(`${iso}T00:00:00Z`)) : "";
}

// ── One order: /account/orders/{id} ───────────────────────────────────────────────────────────────────────────

/** One order of the account, as GET /api/account/orders/{id} answers it (feasibility-earth-app src/schemas/account.py
 * AccountOrderDetail: whitelisted fields only; never the order's ids, hashes, Stripe ids or analysis data). */
export interface OrderDetail {
  ref: string;
  projectName: string;
  country: string;
  projectType: string;
  /** Rounded hectares, written as the backend's page writes them ("1,240"), or "". */
  hectares: string;
  tier: string;
  amount: string;
  organisation: string;
  taxRegistration: string;
  placedAt: string;
  stage: Stage | null;
  expectedBy: string;
  /** Stripe's hosted invoice page: only an https link on invoice.stripe.com is kept. */
  invoiceUrl: string;
  releasedAt: string;
  method: string;
  methodConfirmedAt: string;
  stalled: boolean;
  upgrade: boolean;
  /** The order's history, oldest first: payment, analysis, review and release, never who did what. */
  timeline: OrderEvent[];
  /** The released results can be read in the app; false: the PDF only. */
  results: boolean;
}

const INVOICE = /^https:\/\/invoice\.stripe\.com\//;

/** The answer, read defensively; null when it is not one (no ref and no stage). */
export function readOrderDetail(body: unknown): OrderDetail | null {
  const r = obj(body);
  const stage = str(r.stage);
  const ref = str(r.ref);
  if (!ref && !(stage in STAGES)) return null;
  const ha = typeof r.hectares === "number" && Number.isFinite(r.hectares) && r.hectares > 0 ? r.hectares : null;
  const invoice = str(r.invoice_url);
  return {
    ref,
    projectName: str(r.project_name, "Your project"),
    country: str(r.country),
    projectType: str(r.project_type),
    hectares: ha === null ? "" : Math.round(ha).toLocaleString("en-GB"),
    tier: str(r.tier),
    amount: str(r.amount_label) === "—" ? "" : str(r.amount_label),
    organisation: str(r.organisation),
    taxRegistration: str(r.tax_registration),
    placedAt: isoDate(r.placed_at),
    stage: stage in STAGES ? (stage as Stage) : null,
    expectedBy: isoDate(r.expected_by),
    invoiceUrl: INVOICE.test(invoice) ? invoice : "",
    releasedAt: isoDate(r.released_at),
    method: str(r.method),
    methodConfirmedAt: isoDate(r.method_confirmed_at),
    stalled: r.stalled === true,
    upgrade: r.upgrade === true,
    timeline: readTimeline(r.timeline),
    results: r.results === true,
  };
}

/** Whether ``id`` is an order's public id, as the backend writes them. Anything else is never put in a path. */
export function isPublicId(id: string): boolean {
  return PUBLIC_ID.test(id);
}

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "2026-10-14" → "Wednesday 14 October", as the backend's page writes the expected date. */
export function weekdayDate(iso: string): string {
  return iso ? WEEKDAY.format(new Date(`${iso}T00:00:00Z`)).replace(",", "") : "";
}

// ── The customer's overview: /account ─────────────────────────────────────────────────────────────────────────

/** The overview's figures: what needs the customer, what is being analysed, in expert review, and ready. */
export interface Overview {
  needs: OrderCard[];
  analysing: OrderCard[];
  review: OrderCard[];
  ready: OrderCard[];
}

/** The account's orders sorted for the overview (refunded orders are only on the full list). */
export function overview(orders: OrderCard[]): Overview {
  const out: Overview = { needs: [], analysing: [], review: [], ready: [] };
  for (const o of orders) {
    if (needsAction(o)) out.needs.push(o);
    else if (o.stage === "order_received" || o.stage === "analysing") out.analysing.push(o);
    else if (o.stage === "in_review") out.review.push(o);
    else if (o.stage === "released") out.ready.push(o);
  }
  // The newest release first.
  out.ready.sort((a, b) => b.releasedAt.localeCompare(a.releasedAt));
  return out;
}

/** Where the released report downloads from (the immutable released copy, a short-lived link: src/api/account.py). */
export function reportHref(o: Pick<OrderCard, "publicId">): string {
  return `/api/account/orders/${encodeURIComponent(o.publicId)}/pdf`;
}

/** The released results' page (/account/orders/{id}/results). */
export function resultsHref(o: Pick<OrderCard, "publicId">): string {
  return `/account/orders/${encodeURIComponent(o.publicId)}/results`;
}
