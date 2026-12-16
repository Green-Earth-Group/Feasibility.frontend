/**
 * The return from Stripe (/order/{id}/complete?session_id=…): what the page shows comes from
 * GET /api/order/{id}/complete (feasibility-earth-app src/api/order_pages.py, ``complete_context``). The server
 * retrieves the Checkout session and applies it as the webhook would; it never signs anyone in. Three states:
 * "completed" (the order is in), "open" (Stripe has not confirmed it yet) and "generic" (a session the server cannot
 * vouch for, or no such order: nothing about any order is shown).
 */

const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const bool = (v: unknown): boolean => v === true;

export type CompleteKind = "completed" | "open" | "generic";

export interface Complete {
  state: CompleteKind;
  publicId: string;
  /** The order's reference, FE-…. */
  ref: string;
  /** The order's address: in full for the browser that placed it or its signed-in owner, masked otherwise. */
  email: string;
  signedInOwner: boolean;
  study: string;
  days: number | null;
  support: string;
  steps: string[];
  stepCurrent: number;
  methodLine: { label: string; when: string } | null;
  /** A confirmation email can go out now; when false, the page promises none. */
  confirmationMail: boolean;
  /** The report email can go out now. */
  releaseMail: boolean;
  /** A $0 order (a code): no payment details to speak of. */
  free: boolean;
}

/** The answer of GET /api/order/{id}/complete, read defensively; null when it is not one. */
export function readComplete(body: unknown, fallbackSupport: string): Complete | null {
  const d = obj(body);
  const state = d.state;
  if (state !== "completed" && state !== "open" && state !== "generic") return null;
  const support = str(d.support) || fallbackSupport;
  const steps = strs(d.steps);
  const method = obj(d.method_line);
  const current = typeof d.step_current === "number" && d.step_current >= 1 ? Math.floor(d.step_current) : steps.length;
  const base: Complete = {
    state,
    publicId: "",
    ref: "",
    email: "",
    signedInOwner: false,
    study: "",
    days: null,
    support,
    steps: [],
    stepCurrent: 0,
    methodLine: null,
    confirmationMail: bool(d.confirmation_mail),
    releaseMail: false,
    free: false,
  };
  // A generic answer says nothing about any order, whatever else the body holds.
  if (state === "generic") return base;
  return {
    ...base,
    publicId: str(d.public_id),
    ref: str(d.ref),
    email: str(d.email),
    signedInOwner: bool(d.signed_in_owner),
    study: str(d.study),
    days: typeof d.days === "number" && d.days > 0 ? d.days : null,
    steps,
    stepCurrent: Math.min(current, steps.length),
    methodLine: str(method.label) ? { label: str(method.label), when: str(method.when) } : null,
    releaseMail: bool(d.release_mail),
    free: bool(d.free),
  };
}

/** A Stripe Checkout session id as Stripe sends it back ({CHECKOUT_SESSION_ID}); anything else is not passed on. */
export function sessionIdOf(raw: unknown): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && /^cs_[A-Za-z0-9_]{1,250}$/.test(value) ? value : "";
}

/** The status path for an order and session (the session id only when it is one). */
export function completePath(publicId: string, sessionId: string): string {
  const query = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : "";
  return `/api/order/${encodeURIComponent(publicId)}/complete${query}`;
}

/** While Stripe has not confirmed the payment, how long to wait before asking again: a little longer each time, and
 * no more after COMPLETE_POLLS (each ask is a Stripe call on the server; the backend allows 120 an hour). */
export const COMPLETE_POLLS = 12;

export function completeDelay(attempt: number): number {
  return [2000, 3000, 5000][attempt] ?? 8000;
}

/** The page's title line for each state. */
export function completeTitle(c: Complete): string {
  if (c.state === "completed") return c.ref ? `Order ${c.ref} received.` : "Order received.";
  if (c.state === "open") return "We are confirming your payment.";
  return "Thank you.";
}
