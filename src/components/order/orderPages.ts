import { HTMLElement, parse } from "node-html-parser";
import { attr, headerCta, supportAddress, text } from "@/lib/api/backendPage";

/**
 * The order pages, read from the backend's own HTML (src/api/order_pages.py, src/api/stripe_stub.py):
 * - /order/{id}           step 2, "Choose your study" or "Method and study" (templates/order_choose.html);
 * - /account/orders/{id}  one order of the signed-in account (templates/customer_order.html);
 * - the notices either may answer with (templates/order_notice.html: closed, not found, already paid);
 * - /_stub/checkout/{id}  the staging Stripe stub (templates/stripe_stub.html).
 * The backend keeps every decision; this app reads the values back and renders the same markup.
 */

export type Cta = ReturnType<typeof headerCta>;

/**
 * A fragment the backend rendered (escaped by Jinja), for markup this app shows as the backend wrote it: never a
 * <script> or <style>, a style="" or an on…="" attribute (this app's CSP allows none of them).
 */
export function cleanHtml(el: HTMLElement | null | undefined, outer = false): string {
  if (!el) return "";
  const copy = parse(outer ? el.outerHTML : el.innerHTML);
  copy.querySelectorAll("script, style").forEach((n) => n.remove());
  copy.querySelectorAll("*").forEach((n) => {
    for (const name of Object.keys(n.attributes)) if (name === "style" || /^on/i.test(name)) n.removeAttribute(name);
  });
  return copy.toString();
}

/** The text of an element without its visually hidden parts (a step's "Step 1: ", "(done)"). */
function ownText(el: HTMLElement | null | undefined): string {
  if (!el) return "";
  return el.childNodes
    .filter((n) => !(n instanceof HTMLElement && n.classList.contains("fe-visually-hidden")))
    .map((n) => n.textContent)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

const documentTitle = (root: HTMLElement) => text(root.querySelector("title"));
const skipLabel = (root: HTMLElement) => text(root.querySelector(".fe-skip-link"));

/* ── /order/{id}: step 2 ─────────────────────────────────────────────────── */

export interface Tier {
  key: string;
  label: string;
  price: string;
  amount: string;
  description: string;
  delivery: string;
  recommended: boolean;
  selected: boolean;
}

export interface ChooseForm {
  order: string;
  support: string;
  checkoutPrefix: string;
  /** An order with the method check: the study is a fieldset locked until the method is confirmed. */
  method: boolean;
  lock: string;
  hidden: boolean;
  studyDisabled: boolean;
  studyLock: { text: string; hidden: boolean } | null;
  tiers: Tier[];
  code: string;
  business: string;
  termsUrl: string;
  payLabel: string;
  microcopy: string;
}

export interface ChooseView {
  documentTitle: string;
  skip: string;
  cta: Cta;
  eyebrow: string;
  title: string;
  lede: { text: string; id: string; running: string; done: string };
  steps: string[];
  current: number;
  cancelled: string;
  recapHtml: string;
  /** The method check's section (templates/components/order_method_check.html), as the backend rendered it. */
  methodHtml: string;
  /** "Next: your details" of a split order whose details are missing (#detailsNext). */
  detailsNextHtml: string;
  form: ChooseForm | null;
  support: string;
  ref: string;
}

function readTiers(form: HTMLElement): Tier[] {
  return form.querySelectorAll(".order-tier").map((label) => {
    const input = label.querySelector("input");
    return {
      key: attr(input, "value"),
      label: attr(input, "data-label"),
      price: text(label.querySelector(".order-tier-price")),
      amount: attr(input, "data-amount"),
      description: text(label.querySelector(".order-tier-text")),
      delivery: text(label.querySelector(".order-tier-delivery")),
      recommended: !!label.querySelector("[data-recommended]"),
      selected: input?.hasAttribute("checked") ?? false,
    };
  });
}

function readChooseForm(form: HTMLElement | null): ChooseForm | null {
  if (!form) return null;
  const studyLock = form.querySelector("#studyLock");
  return {
    order: attr(form, "data-order"),
    support: attr(form, "data-support"),
    checkoutPrefix: attr(form, "data-checkout-prefix"),
    method: attr(form, "data-method") === "required",
    lock: attr(form, "data-lock"),
    hidden: form.hasAttribute("hidden"),
    studyDisabled: form.querySelector("#studyFieldset")?.hasAttribute("disabled") ?? false,
    studyLock: studyLock ? { text: text(studyLock), hidden: studyLock.hasAttribute("hidden") } : null,
    tiers: readTiers(form),
    code: attr(form.querySelector("#codeInput"), "value"),
    business: text(form.querySelector('label[for="business_confirmation"] span')),
    termsUrl: attr(form.querySelector('label[for="terms_accepted"] a'), "href"),
    payLabel: text(form.querySelector("#payLabel")),
    microcopy: text(form.querySelector(".order-micro")),
  };
}

export function readChoose(root: HTMLElement): ChooseView | null {
  const recap = root.querySelector(".order-recap");
  if (!recap) return null;
  const lede = root.querySelector(".fe-hero .fe-lede");
  const stepItems = root.querySelectorAll(".order-steps .order-step");
  const help = root.querySelector(".order-help");
  return {
    documentTitle: documentTitle(root),
    skip: skipLabel(root),
    cta: headerCta(root),
    eyebrow: text(root.querySelector(".fe-hero .fe-eyebrow")),
    title: text(root.querySelector("#pageTitle")),
    lede: {
      text: text(lede),
      id: attr(lede, "id"),
      running: attr(lede, "data-running"),
      done: attr(lede, "data-done"),
    },
    steps: stepItems.map((li) => ownText(li.querySelector(".order-step-label"))),
    current: stepItems.findIndex((li) => li.classList.contains("is-current")) + 1,
    cancelled: text(root.querySelector(".order-cancelled")),
    recapHtml: cleanHtml(recap),
    methodHtml: cleanHtml(root.querySelector("#methodCheck"), true),
    detailsNextHtml: cleanHtml(root.querySelector("#detailsNext"), true),
    form: readChooseForm(root.querySelector("#chooseForm")),
    support: text(help?.querySelector("a")),
    ref: text(help?.querySelector(".order-ref")),
  };
}

/* ── /account/orders/{id} ────────────────────────────────────────────────── */

export interface RailStep {
  state: string;
  number: string;
  label: string;
}

export interface SideCard {
  title: string;
  facts: { term: string; html: string }[];
  /** A card without facts ("Need help?"): its paragraph. */
  html: string;
}

export interface CustomerOrderView {
  documentTitle: string;
  cta: Cta;
  projectName: string;
  /** The lede before the reference: "Eligibility Check · ordered 3 Dec 2026". */
  lede: string;
  ref: string;
  stage: string;
  stageTone: string;
  stageLabel: string;
  rail: RailStep[];
  statusHtml: string;
  expected: string;
  refreshUrl: string;
  side: SideCard[];
  support: string;
}

const toneOf = (el: HTMLElement | null | undefined) => (el?.classList.value ?? []).find((c) => c.startsWith("is-"))?.slice(3) ?? "";

export function readCustomerOrder(root: HTMLElement): CustomerOrderView | null {
  const status = root.querySelector(".order-status");
  if (!status) return null;
  const ledeEl = root.querySelector(".fe-hero .fe-lede");
  const ref = text(ledeEl?.querySelector(".order-ref"));
  const chip = status.querySelector(".order-chip");
  return {
    documentTitle: documentTitle(root),
    cta: headerCta(root),
    projectName: text(root.querySelector("#pageTitle")),
    lede: text(ledeEl).replace(/\s*·\s*$/, "").replace(new RegExp(`\\s*·\\s*${ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), ""),
    ref,
    stage: attr(status, "data-stage"),
    stageTone: toneOf(chip),
    stageLabel: text(chip),
    rail: status.querySelectorAll(".order-rail-step").map((li) => ({
      state: toneOf(li),
      number: text(li.querySelector(".order-rail-dot")),
      label: ownText(li.querySelector(".order-rail-label")),
    })),
    statusHtml: cleanHtml(status.querySelector(".order-status-text")).trim(),
    expected: text(status.querySelector(".order-expected strong")),
    refreshUrl: attr(status.querySelector(".order-note a"), "href"),
    side: root.querySelectorAll(".order-side-card").map((card) => {
      const terms = card.querySelectorAll(".order-facts dt");
      return {
        title: text(card.querySelector("h2")),
        facts: terms.map((dt) => {
          let dd = dt.nextElementSibling;
          while (dd && dd.tagName !== "DD") dd = dd.nextElementSibling;
          return { term: text(dt), html: cleanHtml(dd) };
        }),
        html: terms.length ? "" : cleanHtml(card.querySelector("p")),
      };
    }),
    support: supportAddress(root),
  };
}

/* ── the notices (order_notice.html) ─────────────────────────────────────── */

export interface NoticeView {
  documentTitle: string;
  skip: string;
  cta: Cta;
  eyebrow: string;
  heading: string;
  kind: string;
  lead: string;
  actions: { href: string; className: string; text: string }[];
  /** "Send the link again" (the "already paid" notice): the order it asks for. */
  resendId: string;
  /** The notes under the actions, as the backend wrote them (links to green.earth, the support address). */
  notesHtml: string[];
  support: string;
}

export function readNotice(root: HTMLElement): NoticeView | null {
  const card = root.querySelector("[data-notice]");
  if (!card) return null;
  const box = card.querySelector(".order-actions");
  return {
    documentTitle: documentTitle(root),
    skip: skipLabel(root),
    cta: headerCta(root),
    eyebrow: text(root.querySelector(".fe-hero .fe-eyebrow")),
    heading: text(root.querySelector("#pageTitle")),
    kind: attr(card, "data-notice"),
    lead: text(card.querySelector(".order-lead")),
    actions: (box?.querySelectorAll("a") ?? []).map((a) => ({ href: attr(a, "href"), className: attr(a, "class"), text: text(a) })),
    resendId: box?.querySelector("#resendBtn") ? attr(box, "data-order") : "",
    notesHtml: card.querySelectorAll(".order-note").filter((p) => p.id !== "resendStatus").map((p) => cleanHtml(p)),
    support: attr(root.querySelector(".fe-footer-links a[href^='mailto:']"), "href").replace(/^mailto:/, ""),
  };
}

/* ── /_stub/checkout/{id} (staging only) ─────────────────────────────────── */

export interface StubView {
  documentTitle: string;
  notice: string;
  rows: { term: string; value: string }[];
  sessionId: string;
  status: string;
  amount: string;
  closedText: string;
}

export function readStub(root: HTMLElement): StubView | null {
  const card = root.querySelector("main .fe-card");
  if (!card || text(card.querySelector("h1")) !== "Test checkout") return null;
  const rows = card.querySelectorAll("dl dt").map((dt) => ({ term: text(dt), value: text(dt.nextElementSibling) }));
  const value = (term: string) => rows.find((r) => r.term === term)?.value ?? "";
  const session = /^(\S+) \((\w+)\)$/.exec(value("Session"));
  return {
    documentTitle: documentTitle(root),
    notice: text(card.querySelector(".fe-alert")),
    rows,
    sessionId: session?.[1] ?? "",
    status: session?.[2] ?? "",
    amount: value("Amount"),
    closedText: text(card.childNodes.find((n): n is HTMLElement => n instanceof HTMLElement && n.tagName === "P")),
  };
}
