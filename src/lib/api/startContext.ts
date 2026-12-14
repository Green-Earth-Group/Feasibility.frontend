/**
 * What the start page (GET /) shows this visitor: the backend's own decision and context
 * (GET /api/intake/start-context, src/controllers/start_page.py), asked server-side with the visitor's query and
 * cookies (the draft order an "Edit" may open, the sign-in). Never cached: it can carry the visitor's own prefill.
 */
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

/** The start page states this app renders itself; the others are still the backend's (src/middleware.ts). */
export function servedHere(start: StartContext): boolean {
  return start.page === "order_intake" && !start.context.orders_open;
}
