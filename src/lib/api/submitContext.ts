import { parse, type HTMLElement } from "node-html-parser";
import { backendUrl } from "./startContext";

/**
 * The free project submission page (templates/submit_project.html; src/controllers/app_intake_page.py): what GET /
 * renders while orders are closed and APP_INTAKE_ENABLED is on (src/api/pages.py submit_project_page; the old
 * /submit-project is a 301 to /). Its options, messages and legal texts are the backend's, read back from its HTML.
 */
export interface Option {
  value: string;
  label: string;
}

export interface SubmitContext {
  /** false: "Submissions are closed for now" and the RFP link only. */
  intake_open: boolean;
  rfp_url: string;
  /** Each select's options (and the readiness radios), by field name, without the empty "Choose …" one. */
  options: Record<string, Option[]>;
  /** Each field's message (data-msg), by field name. */
  messages: Record<string, string>;
  /** The "Other" descriptions: the value of their source field that shows them (data-show-value). */
  show_values: Record<string, string>;
  readiness_hint: string;
  kml: { max_bytes: number; hint: string; missing: string; extension: string; too_large: string };
  consent: {
    to_process_text: string;
    to_process_label: string;
    communications_text: string;
    communications_label: string;
    privacy_text: string;
    privacy_link_text: string;
    privacy_url: string;
  };
}

const text = (el: HTMLElement | null | undefined) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
/** Text with its non-breaking spaces kept (the readiness hint breaks only between its levels). */
const rawText = (el: HTMLElement | null | undefined) => (el ? el.textContent.replace(/[ \t\r\n]+/g, " ").trim() : "");
const attr = (el: HTMLElement | null | undefined, name: string) => el?.getAttribute(name) ?? "";

/** Whether this HTML is the submission page (and not the order form or "New orders open soon"). */
export function isSubmitPage(root: HTMLElement): boolean {
  return !!root.querySelector("main#main.page") && !!root.querySelector(".site-header");
}

export function readSubmitPage(html: string): SubmitContext {
  const root = parse(html);
  const form = root.querySelector("form#submitForm");
  const closedLink = root.querySelector(".intro .lede a");
  const empty: SubmitContext = {
    intake_open: false,
    rfp_url: attr(closedLink, "href"),
    options: {},
    messages: {},
    show_values: {},
    readiness_hint: "",
    kml: { max_bytes: 5_000_000, hint: "", missing: "", extension: "", too_large: "" },
    consent: {
      to_process_text: "",
      to_process_label: "",
      communications_text: "",
      communications_label: "",
      privacy_text: "",
      privacy_link_text: "",
      privacy_url: "",
    },
  };
  if (!form) return empty;

  const options: Record<string, Option[]> = {};
  for (const select of form.querySelectorAll("select[name]")) {
    options[attr(select, "name")] = select
      .querySelectorAll("option")
      .filter((o) => attr(o, "value") !== "")
      .map((o) => ({ value: attr(o, "value"), label: text(o) }));
  }
  options.project_readiness_level_prl = form.querySelectorAll('input[name="project_readiness_level_prl"]').map((input) => ({
    value: attr(input, "value"),
    label: text(form.querySelector(`label[for="${attr(input, "id")}"]`)),
  }));

  const messages: Record<string, string> = {};
  const showValues: Record<string, string> = {};
  for (const box of form.querySelectorAll("[data-field]")) {
    const name = attr(box, "data-field");
    if (box.hasAttribute("data-msg")) messages[name] = attr(box, "data-msg");
    if (box.hasAttribute("data-show-value")) showValues[name] = attr(box, "data-show-value");
  }

  const kmlBox = form.querySelector('[data-field="kml_file"]');
  const legal = form.querySelectorAll(".legal");
  const privacy = legal[2];
  const privacyLink = privacy?.querySelector("a");
  const linkCopy = privacyLink ? parse(privacyLink.outerHTML) : null;
  linkCopy?.querySelectorAll(".visually-hidden").forEach((n) => n.remove());
  const privacyText = privacy ? text(parse(privacy.innerHTML.split("<a")[0])) : "";

  return {
    ...empty,
    intake_open: true,
    options,
    messages,
    show_values: showValues,
    readiness_hint: rawText(form.querySelector("#project_readiness_level_prl-hint")),
    kml: {
      max_bytes: Number(attr(form.querySelector("#kml_file"), "data-max-bytes")) || 5_000_000,
      hint: text(form.querySelector("#kml_file-hint")),
      missing: attr(kmlBox, "data-msg"),
      extension: attr(kmlBox, "data-msg-extension"),
      too_large: attr(kmlBox, "data-msg-size"),
    },
    consent: {
      to_process_text: text(legal[0]),
      to_process_label: text(form.querySelector('label[for="consent_to_process"]')),
      communications_text: text(legal[1]),
      communications_label: text(form.querySelector('label[for="communications_consent"]')).replace(/\s*\(optional\)$/, ""),
      privacy_text: privacyText,
      privacy_link_text: text(linkCopy),
      privacy_url: attr(privacyLink, "href"),
    },
  };
}

/**
 * GET / of the backend as this visitor, when it is the submission page; null when GET / is another state (the order
 * form, "New orders open soon"): src/lib/api/startContext.ts reads those.
 */
export async function fetchSubmitContext(search: string, cookie: string | null, fetcher: typeof fetch = fetch): Promise<SubmitContext | null> {
  const res = await fetcher(`${backendUrl()}/${search}`, {
    headers: { Accept: "text/html", ...(cookie ? { Cookie: cookie } : {}) },
    cache: "no-store",
    redirect: "manual",
  });
  if (res.status !== 200) throw new Error(`the backend's start page answered ${res.status}`);
  const html = await res.text();
  return isSubmitPage(parse(html)) ? readSubmitPage(html) : null;
}
