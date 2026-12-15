import { parse, type HTMLElement } from "node-html-parser";
import type { ZonesContext } from "@/components/order/ZonesBox";

/**
 * What the start page (GET /) shows this visitor, read from the backend's own GET / (no backend change): the
 * backend decides the state (orders closed, the order form, the free submission page) and renders every value the
 * page needs (options, messages, the list of areas' settings) into the HTML. This app asks for that page
 * server-side, with the visitor's query and cookies (the sign-in, a draft order), and reads the values back from
 * the markup. Never cached: the page can carry the visitor's own prefill.
 */
export type StartPageKind = "order_intake" | "submit_project";

export interface StartContext {
  page: StartPageKind;
  context: OrderIntakeContext;
}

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
  part: "all" | "project" | "details";
  method_check: boolean;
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
  kml: { max_bytes: number; missing: string; extension: string; too_large: string; hint: string };
  zones: ZonesContext | null;
  about_you: string;
  privacy_notice: string;
  privacy_url: string;
  preselect: { study: string; code: string };
  attribution: Record<string, string>;
}

export function backendUrl(): string {
  return (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");
}

const text = (el: HTMLElement | null | undefined) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const attr = (el: HTMLElement | null | undefined, name: string) => el?.getAttribute(name) ?? "";

/** An element's text without its visually hidden parts ("Step 1: ", " (done)"). */
function visibleText(el: HTMLElement | null): string {
  if (!el) return "";
  const copy = parse(el.outerHTML);
  copy.querySelectorAll(".fe-visually-hidden").forEach((n) => n.remove());
  return text(copy);
}

function headerLink(root: HTMLElement): [string, string, string] {
  const cta = root.querySelector(".fe-header-cta");
  const a = cta?.querySelector("a");
  return [attr(a, "href") || "/login", text(cta?.querySelector(".fe-long")), text(a) || "Sign in"];
}

function supportAddress(root: HTMLElement): string {
  const a = root.querySelector('.order-help a[href^="mailto:"]') ?? root.querySelector('a[href^="mailto:"]');
  return attr(a, "href").replace(/^mailto:/, "");
}

function selectOptions(select: HTMLElement | null) {
  return (select?.querySelectorAll("option") ?? [])
    .filter((o) => attr(o, "value") !== "")
    .map((o) => ({ value: attr(o, "value"), label: text(o) }));
}

const EMPTY: OrderIntakeContext = {
  orders_open: false,
  header_link: ["/login", "", "Sign in"],
  support: "",
  rfp_url: "",
  steps: [],
  step_current: 1,
  eyebrow: "",
  page_heading: "",
  lede: "",
  part: "all",
  method_check: false,
  cta: "",
  edit: "",
  study_strip: "",
  turnstile_site_key: "",
  signed_in_email: "",
  messages: {},
  options: {},
  describe: { label: "", hint: "" },
  scope_hint: "",
  scope_hints: {},
  land_types: [],
  kml: { max_bytes: 5_000_000, missing: "", extension: "", too_large: "", hint: "" },
  zones: null,
  about_you: "",
  privacy_notice: "",
  privacy_url: "",
  preselect: { study: "", code: "" },
  attribution: {},
};

/** The values of the backend's rendered start page (templates/order_intake.html or submit_project.html). */
export function readStartPage(html: string): StartContext {
  const root = parse(html);
  const base = {
    header_link: headerLink(root),
    support: supportAddress(root),
    eyebrow: text(root.querySelector(".fe-hero .fe-eyebrow")),
    page_heading: text(root.querySelector("#pageTitle")),
    lede: text(root.querySelector(".fe-hero .fe-lede")),
  };
  const form = root.querySelector("form#orderForm");
  if (!form) {
    const closed = root.querySelector('[data-state="closed"]');
    const page: StartPageKind = closed && !root.querySelector("form#submitForm") ? "order_intake" : "submit_project";
    return { page, context: { ...EMPTY, ...base, rfp_url: attr(closed?.querySelector(".order-note a"), "href") } };
  }

  const messages: Record<string, string> = {};
  for (const box of form.querySelectorAll("[data-field]")) messages[attr(box, "data-field")] = attr(box, "data-msg");
  const options: OrderIntakeContext["options"] = {};
  for (const select of form.querySelectorAll("select[name]")) options[attr(select, "name")] = selectOptions(select);

  const type = form.querySelector("select#type_of_project");
  const scopeHint = attr(form.querySelector("#type_of_project-scope"), "data-text");
  const scopeHints: Record<string, string> = {};
  for (const o of type?.querySelectorAll("option[data-scope-hint]") ?? []) scopeHints[attr(o, "value")] = scopeHint;

  const kmlBox = form.querySelector('[data-field="kml_file"]');
  const zonesBox = form.querySelector("#zonesBox");
  const zones: ZonesContext | null = zonesBox
    ? {
        title: text(zonesBox.querySelector("#zonesTitle")),
        hint: text(zonesBox.querySelector("#zones-hint")),
        names_note: text(zonesBox.querySelector(".order-zones-private")),
        caption: text(zonesBox.querySelector("#zonesMapCaption")),
        standard_label: text(zonesBox.querySelector('label[for="zonesStandard"]')).replace(/\s*\(optional\)$/, ""),
        field: attr(zonesBox.querySelector('input[type="hidden"]'), "name") || "zones_json",
        options: attr(zonesBox, "data-options"),
        standards: selectOptions(zonesBox.querySelector("#zonesStandard")),
      }
    : null;

  const legal = form.querySelector(".order-legal");
  const describeBox = form.querySelector('[data-field="project_type__other"]');
  const signedIn = /^Signed in as (\S+)/.exec(text(form.querySelector("#email-hint")));
  const attribution: Record<string, string> = {};
  for (const input of form.querySelectorAll("input[data-attribution]")) attribution[attr(input, "name")] = attr(input, "value");
  const steps = root.querySelectorAll(".order-steps .order-step");
  const current = steps.findIndex((li) => li.classList.contains("is-current"));
  const part = attr(form, "data-part");

  const context: OrderIntakeContext = {
    ...EMPTY,
    ...base,
    orders_open: true,
    steps: steps.map((li) => visibleText(li.querySelector(".order-step-label"))),
    step_current: current >= 0 ? current + 1 : steps.length + 1,
    part: part === "project" || part === "details" ? part : "all",
    method_check: kmlBox?.hasAttribute("data-server-decides") ?? false,
    cta: text(form.querySelector("#submitLabel")),
    edit: attr(form, "data-edit"),
    study_strip: text(root.querySelector("#studyStrip")),
    turnstile_site_key: attr(form.querySelector(".cf-turnstile"), "data-sitekey"),
    signed_in_email: signedIn ? signedIn[1] : "",
    messages,
    options,
    describe: { label: text(describeBox?.querySelector("label")), hint: text(describeBox?.querySelector(".order-hint")) },
    scope_hint: scopeHint,
    scope_hints: scopeHints,
    land_types: (type?.querySelectorAll("option[data-land]") ?? []).map((o) => attr(o, "value")),
    kml: {
      max_bytes: Number(attr(form.querySelector("#kml_file"), "data-max-bytes")) || 5_000_000,
      missing: attr(kmlBox, "data-msg"),
      extension: attr(kmlBox, "data-msg-extension"),
      too_large: attr(kmlBox, "data-msg-size"),
      hint: text(form.querySelector("#kml_file-hint")),
    },
    zones,
    about_you: text(form.querySelector(".order-about legend")),
    privacy_notice: legal ? text(parse(legal.innerHTML.split(" See our ")[0])) : "",
    privacy_url: attr(legal?.querySelector("a"), "href"),
    preselect: { study: attr(form.querySelector("#study"), "value"), code: attr(form.querySelector("#code"), "value") },
    attribution,
  };
  return { page: "order_intake", context };
}

/** GET / of the backend, as this visitor (their query and cookies), read into a StartContext. */
export async function fetchStartContext(search: string, cookie: string | null, fetcher: typeof fetch = fetch): Promise<StartContext> {
  const res = await fetcher(`${backendUrl()}/${search}`, {
    headers: { Accept: "text/html", ...(cookie ? { Cookie: cookie } : {}) },
    cache: "no-store",
    redirect: "manual",
  });
  if (res.status !== 200) throw new Error(`the backend's start page answered ${res.status}`);
  return readStartPage(await res.text());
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
    c.zones !== null
  );
}

/**
 * The start page states this app renders itself; the others are still the backend's (src/middleware.ts).
 * The short step 1 only with START_FORM_HERE=1, until it is checked against a backend with Turnstile on.
 */
export function servedHere(start: StartContext, formHere = process.env.START_FORM_HERE === "1", submitHere = process.env.SUBMIT_PAGE_HERE !== "0"): boolean {
  if (start.page === "submit_project") return submitHere;
  if (start.page !== "order_intake") return false;
  if (!start.context.orders_open) return true;
  return formHere && isProjectStep(start);
}
