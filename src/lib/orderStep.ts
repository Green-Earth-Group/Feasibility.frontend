/**
 * Step 2 of an order (/order/{id}): the method check, then the study and checkout. What the page shows comes from
 * GET /api/order/{id}/page (feasibility-earth-app src/api/order_pages.py, ``choose_context``); what it does goes to
 * the order's own API (src/api/order.py): POST .../method-check (start it again), .../method (confirm a method),
 * .../quote (a code) and .../checkout (on to Stripe). The rules are the backend page's own (static/js/order.js and
 * order_method.js); the backend checks everything again.
 */

const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strs = (v: unknown): string[] => arr(v).map(str).filter(Boolean);
const bool = (v: unknown): boolean => v === true;

export interface Tier {
  key: string;
  label: string;
  price: string;
  amount: number;
  description: string;
  delivery: string;
  recommended: boolean;
  selected: boolean;
}

export interface MethodRow {
  key: string;
  label: string;
  detail: string;
  state: string;
  status: string;
}

export interface MethodOption {
  key: string;
  label: string;
  suggested: boolean;
  info: string[];
  warnings: { code: string; text: string }[];
  covers: string[];
  notCovered: string[];
  standard: string;
}

export interface MethodCard {
  headline: string;
  why: string[];
  lines: string[];
  words: string[];
  hint: string;
  action: string;
  charged: string;
  retry: boolean;
}

export type Phase = "checking" | "result" | "confirmed";

export interface Method {
  text: Record<string, string>;
  phase: Phase;
  checkId: string;
  pollAfter: number | null;
  resume: boolean;
  rows: MethodRow[];
  chips: string[];
  verdict: string;
  card: MethodCard;
  options: MethodOption[];
  selected: string;
  acknowledged: string[];
  confirmedLabel: string;
  declared: string;
  lock: string;
  unlocked: boolean;
  showStudy: boolean;
  editUrl: string;
  clarifyUrl: string;
  mailto: string;
  split: boolean;
  detailsNeeded: boolean;
  detailsUrl: string;
  mayContinue: boolean;
  contactNone: string;
  recheck: boolean;
  recheckDone: boolean;
  carried: boolean;
  contactKnown: boolean;
}

export interface StepTwo {
  publicId: string;
  ref: string;
  projectName: string;
  country: string;
  hectares: string;
  email: string;
  organisation: string;
  tiers: Tier[];
  study: string;
  code: string;
  cancelled: boolean;
  editUrl: string;
  editLabel: string;
  termsUrl: string;
  microcopy: string;
  support: string;
  steps: string[];
  stepCurrent: number;
  method: Method | null;
  checkoutPrefix: string;
  mailOn: boolean;
}

export interface Notice {
  kind: string;
  heading: string;
  text: string;
  ref: string;
  support: string;
  signedIn: boolean;
  publicId: string;
  mailOn: boolean;
}

export type PageState = { state: "choose"; step: StepTwo } | { state: "owner"; to: string } | { state: "notice"; notice: Notice };

function readMethod(raw: unknown): Method | null {
  const m = obj(raw);
  if (!Object.keys(m).length) return null;
  const view = obj(m.view);
  const card = obj(m.card);
  const phase = m.phase === "checking" || m.phase === "confirmed" ? m.phase : "result";
  return {
    text: Object.fromEntries(Object.entries(obj(m.text)).map(([k, v]) => [k, str(v)])),
    phase,
    checkId: str(view.check_id),
    pollAfter: typeof view.poll_after_s === "number" ? view.poll_after_s : null,
    resume: bool(view.resume),
    rows: arr(m.rows).map((r) => {
      const x = obj(r);
      return { key: str(x.key), label: str(x.label), detail: str(x.detail), state: str(x.state), status: str(x.status) };
    }),
    chips: strs(m.chips),
    verdict: str(m.verdict),
    card: {
      headline: str(card.headline),
      why: strs(card.why),
      lines: strs(card.lines),
      words: strs(card.words),
      hint: str(card.hint),
      action: str(card.action),
      charged: str(card.charged),
      retry: bool(card.retry),
    },
    options: arr(m.options).map((o) => {
      const x = obj(o);
      return {
        key: str(x.key),
        label: str(x.label),
        suggested: bool(x.suggested),
        info: arr(x.info).map((i) => str(obj(i).text)).filter(Boolean),
        warnings: arr(x.warnings).map((w) => ({ code: str(obj(w).code), text: str(obj(w).text) })),
        covers: strs(x.covers),
        notCovered: strs(x.not_covered),
        standard: str(x.standard),
      };
    }),
    selected: str(m.selected),
    acknowledged: strs(m.acknowledged),
    confirmedLabel: str(m.confirmed_label),
    declared: str(m.declared),
    lock: str(m.lock),
    unlocked: bool(m.unlocked),
    showStudy: bool(m.show_study),
    editUrl: str(m.edit_url),
    clarifyUrl: str(m.clarify_url),
    mailto: str(m.mailto),
    split: bool(m.split),
    detailsNeeded: bool(m.details_needed),
    detailsUrl: str(m.details_url),
    mayContinue: bool(m.may_continue),
    contactNone: str(m.contact_none),
    recheck: bool(m.recheck),
    recheckDone: bool(m.recheck_done),
    carried: bool(m.carried),
    contactKnown: bool(m.contact_known),
  };
}

/** The answer of GET /api/order/{id}/page, read defensively; null when it is not one. */
export function readPage(body: unknown): PageState | null {
  const d = obj(body);
  if (d.state === "owner") {
    const to = str(d.to);
    return to.startsWith("/account/") ? { state: "owner", to } : null;
  }
  if (d.state === "choose") {
    return {
      state: "choose",
      step: {
        publicId: str(d.public_id),
        ref: str(d.ref),
        projectName: str(d.project_name),
        country: str(d.country),
        hectares: str(d.hectares),
        email: str(d.email),
        organisation: str(d.organisation),
        tiers: arr(d.tiers).map((t) => {
          const x = obj(t);
          return {
            key: str(x.key),
            label: str(x.label),
            price: str(x.price),
            amount: typeof x.amount === "number" ? x.amount : 0,
            description: str(x.description),
            delivery: str(x.delivery),
            recommended: bool(x.recommended),
            selected: bool(x.selected),
          };
        }),
        study: str(d.study),
        code: str(d.code),
        cancelled: bool(d.cancelled),
        editUrl: str(d.edit_url),
        editLabel: str(d.edit_label) || "Edit details",
        termsUrl: str(d.terms_url),
        microcopy: str(d.microcopy),
        support: str(d.support),
        steps: strs(d.steps),
        stepCurrent: typeof d.step_current === "number" ? d.step_current : 2,
        method: readMethod(d.method),
        checkoutPrefix: str(d.checkout_prefix),
        mailOn: d.mail_on !== false,
      },
    };
  }
  if (typeof d.state === "string" && typeof d.heading === "string") {
    return {
      state: "notice",
      notice: {
        kind: d.kind === "paid" || d.state === "paid" ? "paid" : str(d.kind || d.state),
        heading: str(d.heading),
        text: str(d.text),
        ref: str(d.ref),
        support: str(d.support),
        signedIn: bool(d.signed_in),
        publicId: str(d.public_id),
        mailOn: d.mail_on !== false,
      },
    };
  }
  return null;
}

/** The page's heading and lede (templates/order_choose.html). */
export function heading(step: StepTwo): { title: string; lede: string } {
  const m = step.method;
  if (!m) return { title: "Choose your study.", lede: `Pick the study for ${step.projectName || "your project"}. You pay securely through Stripe in the next step.` };
  const splitStudy = m.split && !m.detailsNeeded && !m.recheck;
  const t = m.text;
  if (splitStudy) return { title: t.title_study, lede: m.carried ? t.lede_study_carried : t.lede_study };
  if (m.recheck) return { title: m.split ? t.title_split : t.title, lede: m.recheckDone ? t.lede_recheck_done : t.lede_recheck };
  if (m.split) return { title: t.title_split, lede: t.lede_split };
  return { title: t.title, lede: t.lede };
}

/** The confirm button's words for the chosen method (order_pages.method_context ``confirm_label``). */
export function confirmLabel(m: Method, key: string): string {
  const first = m.options[0];
  const chosen = m.options.find((o) => o.key === key);
  if (chosen && first && chosen.key !== first.key) return `${m.text.confirm_other}${chosen.label}`;
  return m.text.confirm;
}

export function dollars(cents: number): string {
  return `$${(Math.round(Number(cents) || 0) / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

const STRIPE = "https://checkout.stripe.com/";

/**
 * Whether the browser may follow a checkout address: Stripe's, or the one the server names (its staging stub) only
 * when that is on this site's own origin. The stub is served by this site (feasibility-earth-app stripe_stub.py
 * ``stub_prefix``: the public base), so a prefix naming any other host is never followed, whatever the server sends.
 */
export function followable(url: unknown, serverPrefix: string, ownOrigin: string): url is string {
  if (typeof url !== "string") return false;
  const prefixes = [STRIPE];
  if (/^https?:\/\/[^/]+\//.test(serverPrefix) && sameOrigin(serverPrefix, ownOrigin)) prefixes.push(serverPrefix);
  return prefixes.some((p) => url.startsWith(p));
}

function sameOrigin(prefix: string, ownOrigin: string): boolean {
  try {
    return new URL(prefix).origin === new URL(ownOrigin).origin;
  } catch {
    return false;
  }
}

/** The next read of a running check, in ms (order_method.js: fast for 20 s, then slower; the server may say). */
export function pollDelay(elapsedMs: number, serverSeconds: number | null): number {
  if (serverSeconds && serverSeconds > 0) return Math.min(Math.max(serverSeconds * 1000, 1000), 20000);
  return elapsedMs < 20000 ? 2000 : 5000;
}

export interface Quote {
  status: "valid" | "invitation" | "wrong_tier" | "paused" | "invalid" | "none";
  code: string;
  tier: string;
  total: number | null;
  codeTier: string;
  message: string;
}

/** The answer of POST .../quote, read defensively. */
export function readQuote(body: unknown): Quote {
  const d = obj(body);
  const s = d.code_status;
  const status: Quote["status"] =
    s === "valid" ? (d.code_kind === "invitation" ? "invitation" : "valid") : s === "wrong_tier" || s === "paused" || s === "invalid" ? s : "none";
  return {
    status,
    code: str(d.code),
    tier: str(d.tier),
    total: typeof d.total === "number" ? d.total : null,
    codeTier: str(d.code_tier),
    message: str(d.message),
  };
}
