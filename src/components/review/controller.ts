/* eslint-disable @typescript-eslint/no-explicit-any */
import { parseMd, sectionMd } from "@/lib/report/render";
import type { ReviewBoot } from "./boot";
import { pairDiff, renderDiff } from "./diff";

/**
 * The per-report review page's behaviour (port of static/js/report_review.js; API: the backend's
 * src/api/admin_review.py). AdminReviewPage renders the original's markup; this runs on it after mount, as the
 * original's script ran on the server-rendered page, and is stopped on unmount.
 *
 * The report as the customer gets it, section by section; Edit turns a section's prose paragraphs into text boxes
 * while its headings, tables, figures and captions stay locked. The number lock runs on the server only: every
 * pause in typing asks POST …/check for the verdict, which this page shows and never computes. Save sends the
 * verdict hash it showed and the ticks of every item to confirm. Release (an order) or Approve (an RFP report) is
 * enabled only for the very version previewed here, while nothing blocks it.
 *
 * Drafts are kept in localStorage per section and revision. Everything the server or a report holds is written
 * with textContent or createElement; a section's markdown is drawn by src/lib/report/render.ts, parsed into an
 * inert document and copied element by element through an allowlist.
 */

export type Subscribe = (topic: string, handler: (why?: string) => void, opts?: { onState?: (state: string) => void }) => () => void;

export interface ReviewDeps {
  fetcher?: typeof fetch;
  subscribe?: Subscribe;
}

const ANNEX = "comparables_report_md";
const CHECK_DELAY_MS = 600;
const POLL_MS = 4000;
const LIVE_POLL_MS = 60000;
const LIVE_MS = 8000;

type Props = Record<string, any>;
type Child = Node | string | null | undefined | false | Child[];

function el(tag: string, props?: Props | null, ...children: Child[]): HTMLElement {
  const node = document.createElement(tag);
  Object.entries(props || {}).forEach(([key, value]) => {
    if (value === null || value === undefined || value === false) return;
    if (key === "text") node.textContent = String(value);
    else if (key === "class") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : String(value));
  });
  const add = (child: Child) => {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) return child.forEach(add);
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  };
  children.forEach(add);
  return node;
}

const ICONS: Record<string, string> = {
  check: "M4 10.5l4 4 8-9",
  cross: "M5 5l10 10M15 5L5 15",
  pencil: "M4 15.5V16h.5l9.4-9.4-.5-.5L4 15.5zM12.6 4.4l3 3",
  lock: "M6 9V7a4 4 0 018 0v2M5 9h10v8H5z",
  alert: "M10 3l8 14H2L10 3zM10 8v4M10 14.5v.5",
  dot: "M10 6a4 4 0 110 8 4 4 0 010-8z",
  eye: "M2 10s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6zM10 8a2 2 0 110 4 2 2 0 010-4z",
  clock: "M10 3a7 7 0 110 14 7 7 0 010-14zM10 6v4l3 2",
};

function icon(name?: string): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("class", "rv-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", (name && ICONS[name]) || ICONS.dot);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.6");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.appendChild(path);
  return svg;
}

export function when(iso: unknown): string {
  if (!iso) return "";
  const date = new Date(String(iso));
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === today.toDateString()) return time;
  return date.toLocaleDateString([], { day: "numeric", month: "short" }) + " " + time;
}

// ── a section's markdown, drawn safely ────────────────────────────────────

const ALLOWED = new Set([
  "H1", "H2", "H3", "H4", "H5", "H6", "P", "STRONG", "EM", "CODE", "UL", "OL", "LI", "TABLE", "THEAD", "TBODY",
  "TR", "TH", "TD", "FIGURE", "FIGCAPTION", "IMG", "HR", "DIV", "A", "BR", "SPAN",
]);
const DROPPED = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "SVG", "MATH"]);
const IMAGE_SRC = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
/** The original read a cell's style="text-align:…"; this app's renderer writes the class rr-al-center / rr-al-right. */
const ALIGN = /(?:^|\s)rr-al-(left|right|center)(?:\s|$)/;

function copySafe(source: Element, target: Node) {
  source.childNodes.forEach((node) => {
    if (node.nodeType === 3) {
      target.appendChild(document.createTextNode(node.nodeValue || ""));
      return;
    }
    if (node.nodeType !== 1) return;
    const elem = node as Element;
    const tag = elem.tagName.toUpperCase();
    if (DROPPED.has(tag)) return;
    if (!ALLOWED.has(tag)) {
      copySafe(elem, target);
      return;
    }
    if (tag === "IMG") {
      const src = String(elem.getAttribute("src") || "");
      const alt = String(elem.getAttribute("alt") || "");
      if (IMAGE_SRC.test(src)) {
        const img = document.createElement("img");
        img.src = src;
        img.alt = alt;
        target.appendChild(img);
      } else if (alt) {
        target.appendChild(el("span", { class: "rv-missing-figure", text: `[figure: ${alt}]` }));
      }
      return;
    }
    const copy = document.createElement(tag.toLowerCase());
    if ((tag === "TD" || tag === "TH") && ALIGN.test(elem.getAttribute("class") || "")) {
      copy.style.textAlign = ALIGN.exec(elem.getAttribute("class") || "")![1].toLowerCase();
    }
    if (tag === "A") {
      const href = String(elem.getAttribute("href") || "");
      if (/^https:\/\/[a-z0-9.-]+(\/[^\s"'<>]*)?$/i.test(href)) {
        (copy as HTMLAnchorElement).href = href;
        (copy as HTMLAnchorElement).target = "_blank";
        (copy as HTMLAnchorElement).rel = "noopener noreferrer";
      }
    }
    if (tag === "DIV" && (elem.getAttribute("class") || "").split(/\s+/).includes("rp-page-break")) {
      copy.className = "rv-page-break";
    }
    copySafe(elem, copy);
    target.appendChild(copy);
  });
}

const escapeAngles = (md: unknown) => String(md || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function renderMd<T extends Element>(target: T, key: string, md: string, figures?: any): T {
  target.replaceChildren();
  if (!md) return target;
  const prepared = key === ANNEX ? sectionMd(key, md, figures || {}) : escapeAngles(md);
  const html = parseMd(prepared);
  const inert = new DOMParser().parseFromString(`<!doctype html><body><div>${html}</div></body>`, "text/html");
  const root = inert.body.firstElementChild;
  if (root) copySafe(root, target);
  return target;
}

// ── labels ────────────────────────────────────────────────────────────────

const STATE_LABELS: Record<string, { icon: string; text: string }> = {
  generated: { icon: "dot", text: "Generated" },
  edited: { icon: "pencil", text: "Edited" },
  overwritten: { icon: "alert", text: "Needs decision" },
  locked: { icon: "lock", text: "Locked" },
  admin_only: { icon: "eye", text: "Admin only" },
  missing: { icon: "dot", text: "No text" },
};

const PDF_LABELS: Record<string, (built?: string) => string> = {
  current: (built) => `Up to date · built ${when(built)}`,
  building: () => "Rebuilding (includes your latest change)…",
  stale: () => "Out of date",
  failed: () => "Build failed",
  missing: () => "No client PDF yet",
  unreadable: () => "Could not be read just now",
};

const LOCK_TEXT: Record<string, string> = {
  heading: "Heading: changes only by re-calculation",
  table: "Table: changes only by re-calculation",
  image: "Figure: changes only by re-calculation",
  caption: "Caption: changes only by re-calculation",
  math: "Formula: changes only by re-calculation",
  rule: "Divider",
};

interface Edit {
  key: string;
  rev: any;
  original: Record<string, string>;
  texts: Record<string, string>;
  sigs: Record<string, string>;
  boxes: Record<string, HTMLTextAreaElement>;
  verdict: any;
  hash: string | null;
  acks: Set<string>;
  dirty: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  seq: number;
  busy: boolean;
  draftKey: string | null;
  editor?: HTMLElement;
  saveButton?: HTMLButtonElement;
  cancelButton?: HTMLButtonElement;
}

interface ApiResult {
  ok: boolean;
  status: number;
  data: any;
}

/** Starts the page on the rendered markup; returns the function that stops it. */
export function startReview(boot: ReviewBoot, deps: ReviewDeps = {}): () => void {
  const fetcher = deps.fetcher ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const $ = (id: string) => document.getElementById(id) as any;
  let stopped = false;
  const cleanups: Array<() => void> = [];

  const S = {
    state: null as any,
    sections: {} as Record<string, any>,
    view: "report",
    filter: "all",
    editing: null as Edit | null,
    previewedEtag: null as string | null,
    history: null as any,
    poll: undefined as ReturnType<typeof setTimeout> | undefined,
    live: false,
    current: null as string | null,
    liveTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    liveShow: undefined as ReturnType<typeof setTimeout> | undefined,
  };

  /* The one polite live region (saves, the PDF, the release). It is also the visible toast, so it clears itself. */
  function live(text: string) {
    const node = $("rvLive");
    if (!node) return;
    node.textContent = "";
    clearTimeout(S.liveTimer);
    clearTimeout(S.liveShow);
    S.liveShow = setTimeout(() => { node.textContent = String(text || ""); }, 30);
    S.liveTimer = setTimeout(() => { node.textContent = ""; }, LIVE_MS);
  }

  function setText(node: Element | null, text: string) {
    if (node && node.textContent !== text) node.textContent = text;
  }

  function scrollToNode(node: Element | null, smooth: boolean) {
    const scroller = $("rvScroll");
    if (!scroller || !node) return;
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const offset = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
      - ($("rvBar").offsetHeight + 12);
    if (typeof scroller.scrollTo === "function") scroller.scrollTo({ top: Math.max(0, offset), behavior: smooth && !reduce ? "smooth" : "auto" });
  }

  function focusSection(key: string) {
    const heading = document.getElementById(`rv-sec-${key}`)?.querySelector<HTMLElement>("h2");
    if (heading) heading.focus({ preventScroll: true });
  }

  function focusBar() {
    const banner = $("rvBanner");
    const target = !banner.hidden ? banner : ($("rvPreview").disabled ? $("rvTitle") : $("rvPreview"));
    target.focus({ preventScroll: true });
  }

  async function api(path: string, options?: { method?: string; body?: unknown; base?: string | null }): Promise<ApiResult> {
    const opts = options || {};
    const headers: Record<string, string> = { Accept: "application/json" };
    const init: RequestInit = { method: opts.method || "GET", headers, credentials: "same-origin" };
    if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    let response: Response;
    try {
      response = await fetcher((opts.base || boot.api) + path, init);
    } catch {
      return { ok: false, status: 0, data: { msg: "The request did not reach the server. Try again." } };
    }
    let data: any = {};
    try { data = await response.json(); } catch { data = {}; }
    return { ok: response.ok && data && data.ok !== false, status: response.status, data: data || {} };
  }

  // ── drafts (localStorage; a convenience only) ─────────────────────────────

  const draftKey = (key: string, rev: any) => `fe-review-draft:${boot.project_id}:${key}:${rev}`;

  function readDraft(key: string, rev: any): any {
    try {
      const prefix = `fe-review-draft:${boot.project_id}:${key}:`;
      const keys = [draftKey(key, rev)];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const name = window.localStorage.key(i);
        if (name && name.startsWith(prefix) && !keys.includes(name)) keys.push(name);
      }
      let best: any = null;
      keys.forEach((name) => {
        const raw = window.localStorage.getItem(name);
        const draft = raw ? JSON.parse(raw) : null;
        if (!draft || typeof draft !== "object" || !draft.texts) return;
        draft.storageKey = name;
        if (name === draftKey(key, rev)) { best = draft; return; }
        if (!best || (best.storageKey !== draftKey(key, rev) && String(draft.at || "") > String(best.at || ""))) best = draft;
      });
      return best;
    } catch { return null; }
  }

  function unmatchedDraft(section: any, draft: any): string[] {
    const sigs = new Set((section.blocks || []).filter((b: any) => b.editable).map((b: any) => b.sig));
    return Object.keys(draft.texts || {})
      .filter((id) => draft.sigs && !sigs.has(draft.sigs[id]))
      .map((id) => draft.texts[id])
      .filter((text) => typeof text === "string" && text.trim());
  }

  function writeDraft(key: string, rev: any, texts: Record<string, string>, sigs: Record<string, string>) {
    try {
      window.localStorage.setItem(draftKey(key, rev), JSON.stringify({ texts, sigs, at: new Date().toISOString() }));
    } catch { /* storage full or blocked: the draft lives in the page only */ }
  }

  function dropDraft(key: string, rev: any) {
    try { window.localStorage.removeItem(draftKey(key, rev)); } catch { /* nothing to drop */ }
  }

  // ── the release bar ───────────────────────────────────────────────────────

  function renderBar() {
    const st = S.state;
    if (!st) return;
    const chips = $("rvChips");
    const firstDecision = st.sections.find((s: any) => s.state === "overwritten");
    const chipSig = JSON.stringify([st.counts.edited, st.counts.needs_decision, firstDecision && firstDecision.key, st.regenerating]);
    if (chips.dataset.sig !== chipSig) {
      const hadFocus = chips.contains(document.activeElement);
      chips.dataset.sig = chipSig;
      chips.replaceChildren();
      if (st.counts.edited) {
        chips.appendChild(el("li", { class: "rv-chip" }, icon("pencil"),
          `${st.counts.edited} section${st.counts.edited === 1 ? "" : "s"} edited`));
      }
      if (st.counts.needs_decision) {
        const key = firstDecision && firstDecision.key;
        chips.appendChild(el("li", { class: "rv-chip-action" }, el("button", {
          type: "button",
          class: "rv-chip-btn",
          onclick: () => key && goTo(key, true),
        }, icon("alert"), `${st.counts.needs_decision} section${st.counts.needs_decision === 1 ? " needs" : "s need"} a decision`)));
      }
      if (st.regenerating) {
        chips.appendChild(el("li", { class: "rv-chip rv-chip-warn" }, icon("clock"),
          st.regenerating === "stale" ? "A regeneration did not finish" : "A regeneration is running"));
      }
      if (hadFocus) (chips.querySelector("button") || $("rvTitle")).focus({ preventScroll: true });
    }

    const pdf = st.pdf || {};
    const isOrder = st.kind === "order";
    document.querySelector("#rvPdf .rv-pdf-label")!.textContent = isOrder ? "Customer PDF" : "Report PDF";
    $("rvPreview").textContent = isOrder ? "Preview customer PDF" : "Preview the PDF";
    const pdfBox = $("rvPdf");
    const pdfClass = `rv-pdf rv-pdf-${pdf.state || "missing"}`;
    if (pdfBox.className !== pdfClass) pdfBox.className = pdfClass;
    pdfBox.setAttribute("aria-busy", pdf.state === "building" ? "true" : "false");
    setText($("rvPdfState"), (PDF_LABELS[pdf.state] || PDF_LABELS.missing)(pdf.built_at));
    const rebuild = $("rvRebuild");
    rebuild.hidden = !(st.report_completed && ["stale", "failed", "unreadable", "current"].includes(pdf.state));
    setText(rebuild, pdf.state === "failed" ? "Try again" : (pdf.state === "current" ? "Rebuild now" : "Rebuild"));
    $("rvPreview").disabled = pdf.state !== "current" || !st.report_completed;

    const problems = $("rvProblems");
    const lines = ((st.release && st.release.problems) || []).map(String);
    if (problems.dataset.lines !== JSON.stringify(lines)) {
      problems.dataset.lines = JSON.stringify(lines);
      problems.replaceChildren(...lines.map((text: string) => el("li", {}, icon("alert"), text)));
    }

    const release = st.release || {};
    const done = isOrder ? release.released : release.approved;
    const button = $("rvRelease");
    button.textContent = isOrder
      ? (done ? "Release again…" : "Release to customer…")
      : (done ? "Approve again…" : "Approve report…");
    let why = "";
    if (!release.can_release) why = isOrder ? "Resolve the points below before you release." : "Resolve the points below before you approve.";
    else if (!S.previewedEtag) why = isOrder ? "Preview the customer PDF first." : "Preview the PDF first.";
    else if (S.previewedEtag !== pdf.etag) why = "The PDF changed since you previewed it; preview again.";
    button.disabled = Boolean(why);
    setText($("rvWhy"), why);

    const banner = $("rvBanner");
    banner.hidden = !done;
    if (isOrder && done) {
      banner.textContent = `Released on ${release.released_on}: changes reach the customer only when you release again.`;
    } else if (!isOrder && done) {
      banner.textContent = release.changed_since
        ? `Approved on ${release.approved_on}; changed since. Approve again to record the current version.`
        : `Approved internally on ${release.approved_on}${release.approved_by ? ` by ${release.approved_by}` : ""}. Nothing is sent to anyone.`;
    }
    const more = $("rvMore");
    more.hidden = !done;
    $("rvWithdraw").textContent = isOrder ? "Withdraw release…" : "Withdraw approval…";

    const notice = $("rvNotice");
    let text = "";
    if (!st.report_completed) text = `The report is not completed yet (${st.report_status}). Review it once it is completed.`;
    else if (!(st.switches && st.switches.edit)) {
      text = isOrder
        ? "Editing is switched off: you can read the report, preview the customer PDF and release it here, as on the order page."
        : "Editing is switched off: you can read the report, preview the PDF and approve it here.";
      if (st.counts.needs_decision && st.can_decide) text += " A section a regeneration rewrote can still keep its regenerated text.";
    } else if (st.regenerating === "running") text = "The report is being regenerated. Editing resumes when it has finished.";
    notice.hidden = !text;
    setText(notice, text);
    sizeBar();
  }

  function sizeBar() {
    const bar = $("rvBar");
    if (bar) document.documentElement.style.setProperty("--rv-bar-h", `${bar.offsetHeight}px`);
  }

  // ── the rail ──────────────────────────────────────────────────────────────

  function sectionList(): any[] {
    return (boot.report_keys || []).map((key) => S.sections[key]).filter(Boolean);
  }

  function visible(section: any) {
    if (S.filter === "edited") return section.state === "edited";
    if (S.filter === "decide") return section.state === "overwritten";
    return true;
  }

  function stateText(section: any) {
    const label = STATE_LABELS[section.state] || STATE_LABELS.generated;
    if ((section.state === "edited" || section.state === "overwritten") && section.edited_by_name) {
      return `${label.text} · by ${section.edited_by_name}${section.edited_at ? ` · ${when(section.edited_at)}` : ""}`;
    }
    return label.text;
  }

  function renderRail() {
    const rail = $("rvRail");
    rail.replaceChildren();
    const jump = $("rvJump") as HTMLSelectElement;
    jump.replaceChildren();
    sectionList().forEach((section) => {
      const label = STATE_LABELS[section.state] || STATE_LABELS.generated;
      const item = el("li", { class: `rv-rail-item rv-state-${section.state}`, hidden: !visible(section) },
        el("a", { href: `#rv-sec-${section.key}`, dataset: { key: section.key }, onclick: (event: Event) => {
          event.preventDefault();
          goTo(section.key, true);
        } },
        el("span", { class: "rv-rail-name", text: section.title }),
        el("span", { class: "rv-rail-state" }, icon(label.icon), label.text)));
      if (S.current === section.key) item.classList.add("is-current");
      rail.appendChild(item);
      if (visible(section)) jump.appendChild(el("option", { value: section.key, text: `${section.title} (${label.text})` }));
    });
    if (!jump.options.length) jump.appendChild(el("option", { value: "", disabled: true, text: "No section matches" }));
    jump.value = S.current && Array.from(jump.options).some((o) => o.value === S.current) ? S.current : jump.options[0].value;
  }

  function goTo(key: string, focus: boolean) {
    const card = $(`rv-sec-${key}`);
    if (!card) return;
    S.current = key;
    scrollToNode(card, true);
    if (focus) {
      const heading = card.querySelector("h2");
      if (heading) heading.focus({ preventScroll: true });
    }
    document.querySelectorAll(".rv-rail-item").forEach((item) => {
      const a = item.querySelector("a");
      item.classList.toggle("is-current", !!a && a.dataset.key === key);
    });
    $("rvJump").value = key;
  }

  // ── the document ──────────────────────────────────────────────────────────

  function canEdit(section: any) {
    return Boolean(S.state && S.state.can_edit && section.editable && ["generated", "edited", "overwritten"].includes(section.state));
  }

  function renderDocument() {
    const host = $("rvSections");
    host.setAttribute("aria-busy", "false");
    host.replaceChildren();
    if (S.view === "changes") return renderChanges(host);
    sectionList().forEach((section) => host.appendChild(sectionCard(section)));
  }

  function changeList(items: any[]) {
    const list = el("ul", { class: "rv-change-list" });
    (items || []).forEach((item) => {
      const line = el("li", {});
      if (item.heading_path && item.heading_path.length) line.appendChild(el("span", { class: "rv-where", text: item.heading_path.join(" › ") }));
      line.appendChild(renderDiff(el("p", {}), item.diff));
      list.appendChild(line);
    });
    return list;
  }

  function sectionCard(section: any) {
    const label = STATE_LABELS[section.state] || STATE_LABELS.generated;
    const actions = el("div", { class: "rv-card-actions" });
    if (canEdit(section) && section.state !== "overwritten") {
      actions.appendChild(el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => startEdit(section.key) }, icon("pencil"), "Edit"));
    }
    if (section.state === "edited" && S.state && S.state.can_edit) {
      actions.appendChild(el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => restoreVersion(section.key, "generated") }, "Revert to generated text"));
    }
    if (section.state === "edited" || section.state === "overwritten") {
      actions.appendChild(el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => showHistory(section.key) }, "History"));
    }
    const card = el("section", {
      class: `rv-card rv-card-${section.state}`,
      id: `rv-sec-${section.key}`,
      "aria-labelledby": `rv-h-${section.key}`,
      dataset: { key: section.key },
      hidden: !visible(section),
    },
    el("header", { class: "rv-card-head" },
      el("h2", { id: `rv-h-${section.key}`, tabindex: "-1", text: section.title }),
      el("span", { class: `rv-state rv-state-${section.state}` }, icon(label.icon), stateText(section)),
      actions));
    if (section.key === ANNEX) {
      card.appendChild(el("p", { class: "rv-note", text: section.client_visible
        ? "Annex A is in the customer's report. It is rewritten by background jobs, so it is read-only here."
        : "Admin only: Annex A is not in the customer's report." }));
    } else if (section.state === "locked") {
      card.appendChild(el("p", { class: "rv-note", text: "The methodology is fixed text: it is read-only here." }));
    }
    if (section.state === "overwritten") card.appendChild(decisionCard(section));
    const draft = canEdit(section) ? readDraft(section.key, section.rev) : null;
    if (draft) {
      const box = el("div", { class: "rv-draft", role: "note" },
        el("p", { text: `You have an unsaved draft of this section${draft.at ? ` from ${when(draft.at)}` : ""}.` }));
      const stale = unmatchedDraft(section, draft);
      if (stale.length) {
        const list = el("ul", { class: "rv-change-list" });
        stale.forEach((text) => list.appendChild(el("li", { text })));
        box.appendChild(el("details", {},
          el("summary", { text: `${stale.length} drafted paragraph${stale.length === 1 ? "" : "s"} no longer match the text (someone changed them): copy what you need` }),
          list));
      }
      box.appendChild(el("div", { class: "rv-row" },
        el("button", { type: "button", class: "btn-primary rv-btn", onclick: () => startEdit(section.key, draft) }, "Restore draft"),
        el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => {
          try { window.localStorage.removeItem(draft.storageKey); } catch { /* nothing to drop */ }
          refreshCard(section.key);
          focusSection(section.key);
          live("The draft was discarded.");
        } }, "Discard draft")));
      card.appendChild(box);
    }
    const body = el("div", { class: "rv-body", id: `rv-body-${section.key}` });
    if (section.md) renderMd(body, section.key, section.md, section.figures);
    else body.appendChild(el("p", { class: "rv-muted", text: "This section has no text in the report." }));
    card.appendChild(body);
    return card;
  }

  function refreshCard(key: string) {
    const old = $(`rv-sec-${key}`);
    const section = S.sections[key];
    if (!old || !section) return;
    if (S.view === "changes") return renderDocument();
    old.replaceWith(sectionCard(section));
  }

  function decisionCard(section: any) {
    const over = section.overwritten || {};
    const box = el("div", { class: "rv-decision", role: "group", "aria-label": "Decision needed" },
      el("p", { class: "rv-decision-lead" }, icon("alert"),
        "A regeneration rewrote this section after it was edited. Decide what it says before the report goes out."));
    const mine = over.your_changes || [];
    if (mine.length) {
      box.appendChild(el("p", { class: "rv-muted", text: "Your edit, against the text generated then:" }));
      box.appendChild(changeList(mine));
    }
    box.appendChild(el("p", { class: "rv-muted", text: "The regenerated text is shown below." }));
    const row = el("div", { class: "rv-row" });
    if (canEdit(section)) {
      row.appendChild(el("button", { type: "button", class: "btn-primary rv-btn", onclick: () => startEdit(section.key, null, over.seed || {}) }, "Edit again"));
    }
    if (S.state && S.state.can_decide && section.editable) {
      row.appendChild(el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => dismissSection(section.key) }, "Keep the regenerated text"));
    }
    box.appendChild(row);
    return box;
  }

  function renderChanges(host: HTMLElement) {
    const changed = sectionList().filter((s) => s.state === "edited" || s.state === "overwritten");
    if (!changed.length) {
      host.appendChild(el("p", { class: "rv-empty", text: "No section has been changed on this page." }));
      return;
    }
    changed.forEach((section) => {
      const card = el("section", { class: `rv-card rv-card-${section.state}`, id: `rv-sec-${section.key}`, "aria-labelledby": `rv-h-${section.key}`, dataset: { key: section.key } },
        el("header", { class: "rv-card-head" },
          el("h2", { id: `rv-h-${section.key}`, tabindex: "-1", text: section.title }),
          el("span", { class: `rv-state rv-state-${section.state}` }, icon((STATE_LABELS[section.state] || {}).icon), stateText(section))));
      if (section.state === "overwritten") {
        card.appendChild(decisionCard(section));
      } else {
        card.appendChild(changeList(section.changes || []));
        if (S.state && S.state.can_edit) {
          card.appendChild(el("div", { class: "rv-row" },
            el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => restoreVersion(section.key, "generated") }, "Revert to generated text"),
            el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => showHistory(section.key) }, "History")));
        }
      }
      host.appendChild(card);
    });
  }

  // ── editing ───────────────────────────────────────────────────────────────

  function startEdit(key: string, draft?: any, seed?: Record<string, string>) {
    if (S.editing && S.editing.key !== key) {
      if (S.editing.dirty && !window.confirm("You have unsaved changes in another section. Leave them?")) return;
      stopEdit(true);
    }
    const section = S.sections[key];
    if (!section || !canEdit(section)) return;
    if (S.view !== "report") setView("report");
    const card = $(`rv-sec-${key}`);
    const body = $(`rv-body-${key}`);
    if (!card || !body) return;
    if (!draft) draft = readDraft(key, section.rev);
    const notice = card.querySelector(".rv-draft");
    if (notice) {
      const stale = notice.querySelector("details");
      if (stale) notice.replaceChildren(el("p", { text: "Your draft is open below." }), stale);
      else notice.remove();
    }
    const edit: Edit = { key, rev: section.rev, original: {}, texts: {}, sigs: {}, boxes: {}, verdict: null, hash: null, acks: new Set(), dirty: false, timer: undefined, seq: 0, busy: false, draftKey: draft ? draft.storageKey : null };
    const editor = el("div", { class: "rv-editor", id: `rv-editor-${key}` });
    let ordinal = 0;
    (section.blocks || []).forEach((block: any) => {
      if (block.editable) {
        ordinal += 1;
        const original = block.text || "";
        let text = original;
        if (draft && draft.texts && draft.sigs && draft.sigs[block.id] === block.sig && typeof draft.texts[block.id] === "string") text = draft.texts[block.id];
        else if (seed && typeof seed[block.id] === "string") text = seed[block.id];
        edit.original[block.id] = original;
        edit.texts[block.id] = text;
        edit.sigs[block.id] = block.sig;
        const where = (block.heading_path || []).slice(-1)[0] || section.title;
        const id = `rv-ta-${key}-${block.id}`;
        const box = el("textarea", { id, class: "rv-textarea", rows: "3", spellcheck: "true", dataset: { block: block.id } }) as HTMLTextAreaElement;
        box.value = text;
        box.addEventListener("input", () => onType(edit, block.id, box));
        edit.boxes[block.id] = box;
        editor.appendChild(el("div", { class: "rv-block rv-block-edit" },
          el("label", { for: id, text: `${where}, paragraph ${ordinal}` }), box));
      } else {
        const lockText = LOCK_TEXT[block.kind] || "Locked: changes only by re-calculation";
        const shown = el("div", { class: "rv-block-locked-body" });
        if (block.kind === "image") shown.appendChild(el("p", { class: "rv-figure-alt", text: block.alt ? `Figure: ${block.alt}` : "Figure" }));
        else if (block.kind !== "rule") renderMd(shown, key, block.text || "", null);
        editor.appendChild(el("div", { class: `rv-block rv-block-locked rv-kind-${block.kind}` },
          el("p", { class: "rv-lock" }, icon("lock"), lockText), shown));
      }
    });
    const verdict = el("div", { class: "rv-verdict", id: `rv-verdict-${key}`, "aria-live": "polite" });
    const conflictNode = el("p", { class: "rv-conflict", id: `rv-conflict-${key}`, role: "alert", hidden: true });
    const save = el("button", { type: "button", class: "btn-primary rv-btn", id: `rv-save-${key}`, disabled: true, onclick: () => saveEdit(edit) }, "Save") as HTMLButtonElement;
    const cancel = el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => cancelEdit() }, "Cancel") as HTMLButtonElement;
    editor.appendChild(verdict);
    editor.appendChild(conflictNode);
    editor.appendChild(el("div", { class: "rv-row rv-editor-actions" }, save, cancel,
      el("span", { class: "rv-hint", text: "Ctrl + Enter saves · Esc cancels" })));
    editor.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); if (!save.disabled) void saveEdit(edit); }
      if (event.key === "Escape") { event.preventDefault(); if (!edit.busy) cancelEdit(); }
    });
    edit.editor = editor;
    edit.saveButton = save;
    edit.cancelButton = cancel;
    body.replaceWith(editor);
    S.editing = edit;
    Object.values(edit.boxes).forEach(autosize);
    edit.dirty = Object.keys(edit.texts).some((id) => edit.texts[id] !== edit.original[id]);
    renderVerdict(edit);
    if (edit.dirty) scheduleCheck(edit, 0);
    const first = editor.querySelector("textarea");
    if (first) first.focus();
    card.classList.add("is-editing");
  }

  function autosize(box: HTMLTextAreaElement) {
    box.style.height = "auto";
    box.style.height = `${Math.max(box.scrollHeight + 2, 64)}px`;
  }

  function changedBlocks(edit: Edit) {
    return Object.keys(edit.texts)
      .filter((id) => edit.texts[id] !== edit.original[id])
      .map((id) => ({ block_id: id, base_sig: edit.sigs[id], text: edit.texts[id] }));
  }

  function onType(edit: Edit, blockId: string, box: HTMLTextAreaElement) {
    edit.texts[blockId] = box.value;
    autosize(box);
    edit.dirty = changedBlocks(edit).length > 0;
    if (edit.dirty) writeDraft(edit.key, edit.rev, edit.texts, edit.sigs);
    else dropDraft(edit.key, edit.rev);
    edit.verdict = null;
    edit.hash = null;
    renderVerdict(edit, "checking");
    scheduleCheck(edit, CHECK_DELAY_MS);
  }

  function scheduleCheck(edit: Edit, delay: number) {
    clearTimeout(edit.timer);
    edit.timer = setTimeout(() => void runCheck(edit), delay);
  }

  async function runCheck(edit: Edit) {
    const changes = changedBlocks(edit);
    if (!changes.length) {
      edit.verdict = null;
      renderVerdict(edit);
      return;
    }
    const seq = ++edit.seq;
    const result = await api("/check", { method: "POST", body: { section: edit.key, rev: edit.rev, changes } });
    if (stopped || S.editing !== edit || seq !== edit.seq) return;
    if (!result.ok) {
      edit.verdict = null;
      if (result.data && result.data.code === "SECTION_CHANGED") return conflict(edit);
      renderVerdict(edit, "error", result.data.msg || "The check could not run. Keep typing or try again.");
      return;
    }
    edit.verdict = result.data.verdict;
    edit.hash = result.data.verdict_hash;
    ((edit.verdict && edit.verdict.acked) || []).forEach((id: string) => edit.acks.add(id));
    renderVerdict(edit);
  }

  function renderVerdict(edit: Edit, mode?: "checking" | "error", message?: string) {
    const box = $(`rv-verdict-${edit.key}`);
    const save = $(`rv-save-${edit.key}`);
    if (!box || !save) return;
    const changes = changedBlocks(edit);
    const shown = !changes.length ? "none" : (mode || (edit.verdict ? "verdict" : "none"));
    if (shown === "checking" && box.dataset.shown === "checking") {
      save.disabled = true;
      return;
    }
    box.dataset.shown = shown;
    box.replaceChildren();
    box.className = "rv-verdict";
    let ready = false;
    if (!changes.length) {
      box.appendChild(el("p", { class: "rv-muted", text: "No changes yet." }));
    } else if (mode === "checking") {
      box.classList.add("is-checking");
      box.appendChild(el("p", {}, icon("clock"), "Checking the figures…"));
    } else if (mode === "error") {
      box.classList.add("is-block");
      box.appendChild(el("p", {}, icon("alert"), message || ""));
    } else if (edit.verdict) {
      const verdict = edit.verdict;
      const items: any[] = verdict.items || [];
      if (verdict.level === "PASS") {
        box.classList.add("is-pass");
        box.appendChild(el("p", { class: "rv-verdict-lead" }, icon("check"), "Figures unchanged"));
        ready = true;
      } else if (verdict.level === "BLOCK") {
        box.classList.add("is-block");
        const blocking = items.filter((i) => i.level === "BLOCK");
        const figures = blocking.some((i) => /^R|STALE|LOCKED/.test(i.rule));
        box.appendChild(el("p", { class: "rv-verdict-lead" }, icon("cross"),
          figures ? "This change cannot be saved:" : "This change cannot be saved: a report paragraph cannot hold it."));
        const list = el("ul", { class: "rv-items" });
        blocking.forEach((item) => list.appendChild(el("li", { text: item.message })));
        box.appendChild(list);
        if (figures && !blocking.some((i) => /re-calculation/.test(i.message || ""))) {
          box.appendChild(el("p", { class: "rv-muted", text: "Figures change only by a re-calculation." }));
        }
      } else {
        box.classList.add("is-confirm");
        box.appendChild(el("p", { class: "rv-verdict-lead" }, icon("alert"), "Check these before you save:"));
        const list = el("ul", { class: "rv-items" });
        items.filter((i) => i.level === "CONFIRM").forEach((item) => {
          const id = `rv-ack-${edit.key}-${item.id}`;
          const tick = el("input", { type: "checkbox", id, dataset: { item: item.id } }) as HTMLInputElement;
          tick.checked = edit.acks.has(item.id);
          tick.addEventListener("change", () => {
            if (tick.checked) edit.acks.add(item.id); else edit.acks.delete(item.id);
            syncTicks(edit);
          });
          list.appendChild(el("li", {}, tick, el("label", { for: id }, item.message,
            item.source ? el("span", { class: "rv-source", text: ` ${item.source}` }) : null)));
        });
        box.appendChild(list);
        box.appendChild(el("p", { class: "rv-muted rv-tick-hint", id: `rv-tickhint-${edit.key}` }));
        ready = ticksDone(edit);
      }
      const notes = items.filter((i) => i.level === "PASS" && i.message);
      if (notes.length) {
        const list = el("ul", { class: "rv-items rv-notes" });
        notes.forEach((item) => list.appendChild(el("li", { text: item.message })));
        box.appendChild(list);
      }
    }
    save.disabled = !(ready && edit.hash && !edit.busy);
    if (edit.verdict && edit.verdict.level === "CONFIRM") syncTicks(edit);
  }

  function ticksDone(edit: Edit) {
    return ((edit.verdict && edit.verdict.items) || []).filter((i: any) => i.level === "CONFIRM").every((i: any) => edit.acks.has(i.id));
  }

  function syncTicks(edit: Edit) {
    const save = $(`rv-save-${edit.key}`);
    const hint = $(`rv-tickhint-${edit.key}`);
    const done = ticksDone(edit);
    if (save) save.disabled = !(done && edit.hash && !edit.busy);
    if (hint) {
      hint.hidden = done;
      setText(hint, done ? "" : "Tick each item to save.");
    }
  }

  function conflict(edit: Edit, text?: string) {
    const node = $(`rv-conflict-${edit.key}`);
    if (!node) return;
    node.hidden = false;
    node.replaceChildren(
      text || "Someone else changed this section. Your text is kept below; reload the section to compare.",
      " ",
      el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => reloadAfterConflict(edit) }, "Reload the section"));
    $(`rv-save-${edit.key}`).disabled = true;
  }

  async function reloadAfterConflict(edit: Edit) {
    writeDraft(edit.key, edit.rev, edit.texts, edit.sigs);
    stopEdit(true);
    await Promise.all([loadState(true), loadSection(edit.key)]);
    if (stopped) return;
    focusSection(edit.key);
    live("The section was reloaded. Your draft is kept: restore it to compare.");
  }

  function setSaving(edit: Edit, on: boolean) {
    edit.busy = on;
    Object.values(edit.boxes).forEach((box) => { box.readOnly = on; });
    if (edit.editor) edit.editor.setAttribute("aria-busy", on ? "true" : "false");
    if (edit.saveButton) edit.saveButton.textContent = on ? "Saving…" : "Save";
    if (edit.cancelButton) edit.cancelButton.disabled = on;
  }

  async function saveEdit(edit: Edit) {
    if (!edit.hash || edit.busy) return;
    const changes = changedBlocks(edit);
    setSaving(edit, true);
    renderVerdict(edit);
    live("Saving…");
    const result = await api(`/sections/${encodeURIComponent(edit.key)}`, {
      method: "POST",
      body: { rev: edit.rev, changes, verdict_hash: edit.hash, acks: Array.from(edit.acks) },
    });
    if (stopped) return;
    setSaving(edit, false);
    if (result.ok) {
      dropDraft(edit.key, edit.rev);
      if (edit.draftKey) { try { window.localStorage.removeItem(edit.draftKey); } catch { /* gone */ } }
      if (JSON.stringify(changedBlocks(edit)) !== JSON.stringify(changes)) writeDraft(edit.key, result.data.rev, edit.texts, edit.sigs);
      stopEdit(true);
      live(result.data.msg || "Saved.");
      await Promise.all([loadState(), loadSection(edit.key), loadHistory()]);
      if (!stopped) focusSection(edit.key);
      return;
    }
    const code = result.data.code;
    if (result.data.verdict) {
      edit.verdict = result.data.verdict;
      edit.hash = result.data.verdict.hash;
      (edit.verdict.acked || []).forEach((id: string) => edit.acks.add(id));
      renderVerdict(edit);
    }
    if (["SECTION_CHANGED", "SAVING", "REGENERATING", "SAVE_TIMED_OUT"].includes(code)) {
      writeDraft(edit.key, edit.rev, edit.texts, edit.sigs);
      return conflict(edit, result.data.msg);
    }
    if (!result.data.verdict) renderVerdict(edit, "error", result.data.msg || "That did not save. Try again.");
    live(result.data.msg || "That did not save.");
  }

  function cancelEdit() {
    const edit = S.editing;
    if (!edit) return;
    if (edit.dirty && !window.confirm("Stop editing? Your changes stay as a draft you can restore.")) return;
    stopEdit(false);
  }

  function stopEdit(silent: boolean) {
    const edit = S.editing;
    if (!edit) return;
    clearTimeout(edit.timer);
    S.editing = null;
    refreshCard(edit.key);
    if (!silent) {
      const heading = document.getElementById(`rv-sec-${edit.key}`)?.querySelector<HTMLElement>("h2");
      if (heading) heading.focus();
    }
  }

  // ── decisions, restores, history ──────────────────────────────────────────

  async function dismissSection(key: string) {
    const section = S.sections[key];
    const ok = await ask({
      title: "Keep the regenerated text?",
      text: `${section.title} keeps the text the regeneration wrote. Your earlier edit stays in History.`,
      confirm: "Keep the regenerated text",
    });
    if (!ok) return;
    const result = await api(`/sections/${encodeURIComponent(key)}/dismiss`, { method: "POST", body: { rev: section.rev } });
    if (stopped) return;
    live(result.data.msg || (result.ok ? "Done." : "That did not work."));
    await Promise.all([loadState(), loadSection(key), loadHistory()]);
    if (!stopped) focusSection(key);
  }

  async function restoreVersion(key: string, editId: string) {
    const section = S.sections[key];
    if (!section) return;
    const first = await api(`/sections/${encodeURIComponent(key)}/restore`, { method: "POST", body: { rev: section.rev, edit_id: editId } });
    if (stopped) return;
    if (first.ok) { await afterChange(key, first.data.msg); return; }
    const verdict = first.data.verdict;
    if (!verdict || first.data.code !== "VERDICT_CHANGED") {
      await ask({ title: "This version cannot be restored", text: first.data.msg || "That did not work.", confirm: "Close", cancel: false });
      return;
    }
    const acks = new Set<string>(verdict.acked || []);
    const body = el("div", {});
    body.appendChild(el("p", { text: editId === "generated"
      ? `${section.title} goes back to the text as it was generated. Your edits stay in History.`
      : `${section.title} goes back to this earlier version, as a new edit.` }));
    const confirms = (verdict.items || []).filter((i: any) => i.level === "CONFIRM");
    if (confirms.length) {
      body.appendChild(el("p", { text: "Check these before you restore:" }));
      const list = el("ul", { class: "rv-items" });
      confirms.forEach((item: any) => {
        const id = `rv-rack-${item.id}`;
        const tick = el("input", { type: "checkbox", id }) as HTMLInputElement;
        tick.checked = acks.has(item.id);
        tick.addEventListener("change", () => { if (tick.checked) acks.add(item.id); else acks.delete(item.id); });
        list.appendChild(el("li", {}, tick, el("label", { for: id }, item.message, item.source ? el("span", { class: "rv-source", text: ` ${item.source}` }) : null)));
      });
      body.appendChild(list);
    }
    const ok = await ask({
      title: editId === "generated" ? "Revert to the generated text?" : "Restore this version?",
      node: body,
      confirm: editId === "generated" ? "Revert" : "Restore",
      validate: () => (confirms.every((i: any) => acks.has(i.id)) ? "" : "Tick each item first."),
    });
    if (!ok) return;
    const second = await api(`/sections/${encodeURIComponent(key)}/restore`, {
      method: "POST",
      body: { rev: section.rev, edit_id: editId, verdict_hash: verdict.hash, acks: Array.from(acks) },
    });
    if (stopped) return;
    if (!second.ok) {
      await ask({ title: "This version was not restored", text: second.data.msg || "That did not work.", confirm: "Close", cancel: false });
      return;
    }
    await afterChange(key, second.data.msg);
  }

  async function afterChange(key: string, msg?: string) {
    live(msg || "Done.");
    await Promise.all([loadState(), loadSection(key), loadHistory()]);
    if (!stopped) focusSection(key);
  }

  function showHistory(key: string) {
    const side = $("rvSide");
    side.dataset.focus = key || "";
    renderHistory();
    const heading = $("rvSideTitle");
    heading.setAttribute("tabindex", "-1");
    if (window.getComputedStyle(side).position === "sticky") side.scrollTop = 0;
    else scrollToNode(side, true);
    heading.focus({ preventScroll: true });
  }

  const EDIT_STATES: Record<string, string> = { active: "In the report", replaced: "Replaced after a regeneration", dismissed: "Dismissed", superseded: "Replaced by a re-calculation" };

  function renderHistory() {
    const host = $("rvHistory");
    host.replaceChildren();
    const hist = S.history;
    if (!hist) { host.appendChild(el("p", { class: "rv-muted", text: "History could not be read." })); return; }
    const focus = $("rvSide").dataset.focus || "";
    const edits = (hist.edits || []).filter((e: any) => !focus || e.section_key === focus);
    if (focus) {
      host.appendChild(el("p", { class: "rv-history-filter" },
        `Edits of ${(S.sections[focus] || {}).title || focus}. `,
        el("button", { type: "button", class: "rv-link", onclick: () => { $("rvSide").dataset.focus = ""; renderHistory(); } }, "Show all")));
    }
    host.appendChild(el("h3", { text: "Edits" }));
    if (!edits.length) host.appendChild(el("p", { class: "rv-muted", text: "No edits yet." }));
    const list = el("ol", { class: "rv-history-list" });
    edits.forEach((edit: any) => {
      const item = el("li", { class: `rv-history-item is-${edit.state}` },
        el("p", { class: "rv-history-head" }, el("strong", { text: edit.section_title }), ` · ${edit.origin} by ${edit.author_name || "an admin"} · ${when(edit.at)}`),
        el("p", { class: "rv-muted", text: EDIT_STATES[edit.state] || edit.state }));
      (edit.changes || []).slice(0, 3).forEach((change: any) => item.appendChild(change.diff
        ? renderDiff(el("p", { class: "rv-history-diff" }), change.diff)
        : pairDiff(el("p", { class: "rv-history-diff" }), change.before, change.after)));
      if (edit.restorable && S.state && S.state.can_edit) {
        item.appendChild(el("button", { type: "button", class: "btn-outline rv-btn", onclick: () => restoreVersion(edit.section_key, edit.edit_id) }, "Restore this version"));
      }
      list.appendChild(item);
    });
    host.appendChild(list);
    if (!focus) {
      const rfp = S.state && S.state.kind === "rfp";
      host.appendChild(el("h3", { text: rfp ? "Approvals" : "Releases" }));
      const steps: any[] = hist.steps || [];
      if (!steps.length) host.appendChild(el("p", { class: "rv-muted", text: rfp ? "Not approved yet." : "Not released yet." }));
      const stepList = el("ul", { class: "rv-history-list" });
      steps.forEach((step) => stepList.appendChild(el("li", { text: `${step.label} on ${step.on}${step.by ? ` by ${step.by}` : ""}${step.withdrawn ? " (withdrawn)" : ""}` })));
      host.appendChild(stepList);
      host.appendChild(el("h3", { text: "Activity" }));
      const events = el("ul", { class: "rv-history-list rv-events" });
      const all: any[] = hist.events || [];
      all.slice(0, 30).forEach((event) => events.appendChild(el("li", {
        text: `${when(event.at)} · ${event.label}${event.section_title ? ` · ${event.section_title}` : ""}${event.actor_name ? ` · ${event.actor_name}` : ""}`,
      })));
      if (!all.length) host.appendChild(el("p", { class: "rv-muted", text: "Nothing yet." }));
      host.appendChild(events);
    }
  }

  // ── dialogs ───────────────────────────────────────────────────────────────

  interface AskOptions {
    title?: string;
    text?: string;
    node?: Node;
    input?: { label: string; required?: string };
    confirm?: string;
    cancel?: false;
    validate?: () => string;
  }

  function ask(options: AskOptions): Promise<any> {
    const dialog = $("rvDialog") as HTMLDialogElement;
    $("rvDialogTitle").textContent = options.title || "";
    const body = $("rvDialogBody");
    body.replaceChildren();
    if (options.node) body.appendChild(options.node);
    if (options.text) body.appendChild(el("p", { text: options.text }));
    const inputBox = $("rvDialogInput");
    const input = $("rvDialogText") as HTMLTextAreaElement;
    inputBox.hidden = !options.input;
    input.value = "";
    if (options.input) $("rvDialogLabel").textContent = options.input.label;
    $("rvDialogError").textContent = "";
    const okButton = $("rvDialogOk") as HTMLButtonElement;
    const cancelButton = $("rvDialogCancel") as HTMLButtonElement;
    okButton.textContent = options.confirm || "OK";
    cancelButton.hidden = options.cancel === false;
    return new Promise((resolve) => {
      function finish(value: any) {
        okButton.onclick = null;
        cancelButton.onclick = null;
        dialog.onclose = null;
        if (dialog.open) {
          if (typeof dialog.close === "function") dialog.close();
          else dialog.removeAttribute("open");
        }
        resolve(value);
      }
      okButton.onclick = () => {
        const value = input.value.trim();
        if (options.input && options.input.required && !value) {
          $("rvDialogError").textContent = options.input.required;
          return;
        }
        const problem = options.validate ? options.validate() : "";
        if (problem) { $("rvDialogError").textContent = problem; return; }
        finish(options.input ? { value } : (options.cancel === false ? false : true));
      };
      cancelButton.onclick = () => finish(null);
      dialog.onclose = () => finish(null);
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      (options.input ? input : okButton).focus();
    });
  }

  function showKeys() {
    const keys = $("rvKeys") as HTMLDialogElement;
    if (typeof keys.showModal === "function") keys.showModal();
    else keys.setAttribute("open", "");
  }

  // ── preview, release, approval ────────────────────────────────────────────

  async function preview() {
    const win = window.open("", "_blank");
    const result = await api("/preview");
    if (stopped) return;
    if (!result.ok) {
      if (win) win.close();
      live(result.data.msg || "The PDF could not be opened.");
      S.previewedEtag = null;
      renderBar();
      return;
    }
    if (!win) {
      live("Your browser blocked the new tab. Allow pop-ups for this page, then preview again.");
      return;
    }
    S.previewedEtag = result.data.etag;
    try { win.opener = null; } catch { /* already cut off */ }
    win.location.href = result.data.url;
    renderBar();
    live("The PDF opened in a new tab.");
  }

  async function releaseOrApprove() {
    const st = S.state;
    if (!st || !S.previewedEtag || S.previewedEtag !== st.pdf.etag) return;
    const built = when(st.pdf.built_at);
    const edited = st.counts.edited;
    const scope = edited ? `, with edits in ${edited} section${edited === 1 ? "" : "s"}` : "";
    let answer;
    if (st.kind === "order") {
      const mail = st.release.emails_on ? " They receive an email now." : " Automated emails are off, so they are not emailed yet.";
      answer = await ask({
        title: `Release ${st.ref}?`,
        text: `The customer gets the PDF built ${built}${scope}.${mail}`,
        input: { label: "Note for the release history (optional)" },
        confirm: st.release.released ? "Release again" : "Release to customer",
      });
      if (!answer) return;
      const result = await api("", { base: boot.order_api, method: "POST", body: { action: "release", pdf_etag: S.previewedEtag, note: answer.value || null } });
      if (stopped) return;
      live(result.data.msg || (result.ok ? "Released." : "That did not work."));
    } else {
      answer = await ask({
        title: "Approve this report?",
        text: `This records the PDF built ${built}${scope} as approved by Green Earth. Nothing is sent to anyone.`,
        input: { label: "Note for the approval history (optional)" },
        confirm: st.release.approved ? "Approve again" : "Approve report",
      });
      if (!answer) return;
      const result = await api("/approve", { method: "POST", body: { pdf_etag: S.previewedEtag, note: answer.value || null } });
      if (stopped) return;
      live(result.data.msg || (result.ok ? "Approved." : "That did not work."));
    }
    S.previewedEtag = null;
    await Promise.all([loadState(), loadHistory()]);
    if (!stopped) focusBar();
  }

  async function withdraw() {
    const st = S.state;
    if (!st) return;
    const isOrder = st.kind === "order";
    const answer = await ask({
      title: isOrder ? `Withdraw the release of ${st.ref}?` : "Withdraw the approval?",
      text: isOrder ? "The customer loses access to the report at once." : "The approval is recorded as withdrawn. Nothing is sent to anyone.",
      input: { label: "Reason", required: "Say why." },
      confirm: isOrder ? "Withdraw release" : "Withdraw approval",
    });
    if (!answer) return;
    const result = isOrder
      ? await api("", { base: boot.order_api, method: "POST", body: { action: "unrelease", reason: answer.value } })
      : await api("/withdraw-approval", { method: "POST", body: { reason: answer.value } });
    if (stopped) return;
    live(result.data.msg || (result.ok ? "Withdrawn." : "That did not work."));
    $("rvMore").open = false;
    await Promise.all([loadState(), loadHistory()]);
    if (!stopped) focusBar();
  }

  async function rebuild() {
    const result = await api("/rebuild-pdf", { method: "POST", body: {} });
    if (stopped) return;
    live(result.data.msg || (result.ok ? "Rebuilding." : "That did not work."));
    await loadState();
  }

  // ── loading ───────────────────────────────────────────────────────────────

  async function loadState(full?: boolean) {
    const result = await api(full ? "?full=1" : "");
    if (stopped) return;
    if (!result.ok) {
      $("rvNotice").hidden = false;
      $("rvNotice").textContent = result.data.msg || "The review could not be read. Reload the page.";
      return;
    }
    const before = S.state && S.state.pdf ? S.state.pdf.state : null;
    S.state = result.data;
    (S.state.sections || []).forEach((summary: any) => {
      const known = S.sections[summary.key];
      const empty = known && typeof known.md === "string" && !known.md;
      S.sections[summary.key] = Object.assign(known || {}, summary);
      if (empty) Object.assign(S.sections[summary.key], { state: "missing", editable: false });
    });
    renderBar();
    renderRail();
    if (before === "building" && S.state.pdf.state === "current") live("The PDF is up to date.");
    schedulePoll();
  }

  function schedulePoll() {
    clearTimeout(S.poll);
    S.poll = undefined;
    if (!stopped && S.state && S.state.pdf && S.state.pdf.state === "building") {
      S.poll = setTimeout(() => void loadState(), S.live ? LIVE_POLL_MS : POLL_MS);
    }
  }

  function followProject() {
    if (!boot.project_id || !deps.subscribe) return;
    try {
      const stop = deps.subscribe("project:" + boot.project_id, () => { if (S.state) void loadState(); }, {
        onState: (state) => {
          const was = S.live;
          S.live = state === "live";
          if (was !== S.live) schedulePoll();
        },
      });
      cleanups.push(stop);
    } catch { /* polls as before */ }
  }

  async function loadSections() {
    const result = await api("/sections");
    if (stopped) return;
    if (!result.ok) {
      $("rvSections").replaceChildren(el("p", { class: "rv-empty", text: result.data.msg || "The report could not be read." }));
      return;
    }
    (result.data.sections || []).forEach((section: any) => { S.sections[section.key] = section; });
    renderRail();
    renderDocument();
  }

  async function loadSection(key: string) {
    const result = await api(`/sections/${encodeURIComponent(key)}`);
    if (stopped || !result.ok) return;
    S.sections[key] = result.data.section;
    renderRail();
    refreshCard(key);
  }

  async function loadHistory() {
    const result = await api("/history");
    if (stopped) return;
    S.history = result.ok ? result.data : null;
    renderHistory();
  }

  function setView(view: string) {
    if (S.editing && S.editing.dirty && !window.confirm("Leave the section you are editing? Your changes stay as a draft.")) return;
    if (S.editing) stopEdit(true);
    S.view = view;
    document.querySelectorAll<HTMLElement>(".rv-view").forEach((button) => button.setAttribute("aria-pressed", button.dataset.view === view ? "true" : "false"));
    renderDocument();
  }

  function setFilter(filter: string) {
    S.filter = filter;
    document.querySelectorAll<HTMLElement>(".rv-filter").forEach((b) => b.setAttribute("aria-pressed", b.dataset.filter === filter ? "true" : "false"));
    renderRail();
    document.querySelectorAll<HTMLElement>(".rv-card").forEach((card) => {
      const section = S.sections[card.dataset.key || ""];
      card.hidden = section ? !visible(section) : false;
    });
  }

  function nearestSection(step: number): string | null {
    const cards = Array.from(document.querySelectorAll<HTMLElement>(".rv-card")).filter((c) => !c.hidden);
    if (!cards.length) return null;
    const index = cards.findIndex((c) => c.dataset.key === S.current);
    const next = index < 0 ? (step > 0 ? 0 : cards.length - 1) : Math.min(cards.length - 1, Math.max(0, index + step));
    return cards[next].dataset.key || null;
  }

  function sectionInView(): string | null {
    const box = $("rvScroll").getBoundingClientRect();
    const top = box.top + $("rvBar").offsetHeight;
    const shown = (card: Element) => {
      const r = card.getBoundingClientRect();
      return Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, top));
    };
    const cards = Array.from(document.querySelectorAll<HTMLElement>(".rv-card")).filter((c) => !c.hidden);
    const current = cards.find((c) => c.dataset.key === S.current);
    if (current && shown(current) >= (box.bottom - top) * 0.4) return current.dataset.key || null;
    let best: { key: string; h: number } | null = null;
    cards.forEach((card) => { const h = shown(card); if (h > 0 && (!best || h > best.h)) best = { key: card.dataset.key || "", h }; });
    return best ? (best as { key: string }).key : null;
  }

  const typing = (target: any) => target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

  // ── wiring (removed again by the returned stop function) ──────────────────

  function on<K extends keyof DocumentEventMap>(target: Document, type: K, fn: (e: DocumentEventMap[K]) => void): void;
  function on(target: EventTarget, type: string, fn: (e: any) => void): void;
  function on(target: EventTarget, type: string, fn: (e: any) => void) {
    target.addEventListener(type, fn);
    cleanups.push(() => target.removeEventListener(type, fn));
  }

  on(document, "keydown", (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (typing(event.target) || document.querySelector("dialog[open]")) return;
    if (event.key === "j" || event.key === "J") { const key = nearestSection(1); if (key) { event.preventDefault(); goTo(key, true); } }
    else if (event.key === "k" || event.key === "K") { const key = nearestSection(-1); if (key) { event.preventDefault(); goTo(key, true); } }
    else if (event.key === "e" || event.key === "E") {
      const key = sectionInView();
      if (key && S.sections[key] && canEdit(S.sections[key])) { event.preventDefault(); S.current = key; startEdit(key); }
    }
    else if (event.key === "?") { event.preventDefault(); showKeys(); }
  });

  on(window, "beforeunload", (event: BeforeUnloadEvent) => {
    if (S.editing && S.editing.dirty) { event.preventDefault(); event.returnValue = ""; }
  });

  on($("rvPreview"), "click", () => void preview());
  on($("rvRelease"), "click", () => void releaseOrApprove());
  on($("rvRebuild"), "click", () => void rebuild());
  on($("rvWithdraw"), "click", () => void withdraw());
  on($("rvKeysBtn"), "click", showKeys);
  on($("rvJump"), "change", (event: Event) => goTo((event.target as HTMLSelectElement).value, false));
  on($("rvJump"), "keydown", (event: KeyboardEvent) => {
    const value = (event.target as HTMLSelectElement).value;
    if (event.key === "Enter" && value) { event.preventDefault(); goTo(value, true); }
  });
  document.querySelectorAll<HTMLElement>(".rv-view").forEach((tab) => on(tab, "click", () => setView(tab.dataset.view || "report")));
  document.querySelectorAll<HTMLElement>(".rv-filter").forEach((b) => on(b, "click", () => setFilter(b.dataset.filter || "all")));
  on(document, "focusin", (event: FocusEvent) => {
    const target = event.target as Element | null;
    const card = target && typeof target.closest === "function" ? target.closest<HTMLElement>(".rv-card") : null;
    if (card && card.dataset.key) S.current = card.dataset.key;
  });
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(sizeBar);
    ro.observe($("rvBar"));
    cleanups.push(() => ro.disconnect());
  }

  void (async function start() {
    await loadState(true);
    if (stopped) return;
    followProject();
    await Promise.all([loadSections(), loadHistory()]);
  })();

  return function stop() {
    stopped = true;
    clearTimeout(S.poll);
    clearTimeout(S.liveTimer);
    clearTimeout(S.liveShow);
    if (S.editing) clearTimeout(S.editing.timer);
    cleanups.splice(0).forEach((fn) => {
      try { fn(); } catch { /* already gone */ }
    });
  };
}
