import { arr, obj, str } from "@/lib/dashboard";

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

export interface OrderCard {
  publicId: string;
  ref: string;
  projectName: string;
  tier: string;
  amount: string;
  /** ISO date (YYYY-MM-DD), or "". */
  placedAt: string;
  stage: Stage | null;
}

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
        placedAt: /^\d{4}-\d{2}-\d{2}$/.test(str(r.placed_at)) ? str(r.placed_at) : "",
        stage: stage in STAGES ? (stage as Stage) : null,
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
