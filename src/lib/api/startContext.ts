/**
 * What the start page (GET /) shows this visitor: the backend's own decision and context
 * (GET /api/intake/start-context, src/controllers/start_page.py), asked server-side with the visitor's query and
 * cookies (the draft order an "Edit" may open, the sign-in). Never cached: it can carry the visitor's own prefill.
 */
import type { ZonesContext } from "@/components/order/ZonesBox";

export type StartPageKind = "order_intake" | "submit_project";

export interface StartContext {
  page: StartPageKind;
  context: OrderIntakeContext;
}

/** The fields of order_intake_context this app reads so far (src/controllers/order_intake_page.py). */
export interface OrderIntakeContext {
  orders_open: boolean;
  header_link: [href: string, text: string, label: string];
  support: string;
  rfp_url: string;
  steps: string[];
  step_current: number;
  eyebrow: string;
  page_heading: string;
  lede: string;
  edit_title: string;
  part: "all" | "project" | "details";
  method_check: boolean;
  split: boolean;
  cta: string;
  edit: string;
  study_strip: string;
  turnstile_site_key: string;
  signed_in_email: string;
  messages: Record<string, string>;
  options: Record<string, Array<{ value: string; label: string }>>;
  describe: { label: string; hint: string };
  scope_hint: string;
  scope_hints: Record<string, string>;
  land_types: string[];
  kml: { max_bytes: number; limit: string; missing: string; extension: string; too_large: string };
  kml_optional_hint: string;
  zones: (ZonesContext & { kml_hint: string }) | null;
  about_you: string;
  privacy_notice: string;
  privacy_url: string;
  preselect: { study: string; code: string };
  attribution: Record<string, string>;
  [key: string]: unknown;
}

export function backendUrl(): string {
  return (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");
}

export async function fetchStartContext(search: string, cookie: string | null, fetcher: typeof fetch = fetch): Promise<StartContext> {
  const res = await fetcher(`${backendUrl()}/api/intake/start-context${search}`, {
    headers: { Accept: "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`start-context answered ${res.status}`);
  return (await res.json()) as StartContext;
}

/** Whether this app renders the short step 1 (part "project") of a new order. */
export function isProjectStep(start: StartContext): boolean {
  const c = start.context;
  return (
    start.page === "order_intake" &&
    c.orders_open &&
    c.part === "project" &&
    !c.edit &&
    !c.signed_in_email &&
    !c.turnstile_site_key &&
    c.zones !== null
  );
}

/**
 * The start page states this app renders itself; the others are still the backend's (src/middleware.ts).
 * The short step 1 only with START_FORM_HERE=1: the list of areas, the kept answers and Turnstile are not ported
 * yet, so no visitor gets it by default.
 */
export function servedHere(start: StartContext, formHere = process.env.START_FORM_HERE === "1"): boolean {
  if (start.page !== "order_intake") return false;
  if (!start.context.orders_open) return true;
  return formHere && isProjectStep(start);
}
