import type { HTMLElement, Node } from "node-html-parser";

/**
 * The admin panels the backend renders server-side into /project/{id} (templates/components/order_admin_panel.html,
 * project_zones_panel.html, net_screen_panel.html). Each reader returns null when its panel is not on the page.
 * Values are read as text only; the components print them as React text (escaped), as the templates did.
 */

/** One run of inline content: plain text, or an element the template prints inside a line. */
export interface Inline {
  tag: "text" | "span" | "strong" | "a";
  text: string;
  className?: string;
  href?: string;
  title?: string;
}

export interface Fact {
  term: string;
  className: string;
  parts: Inline[];
}

export interface PanelAction {
  kind: "link" | "button";
  text: string;
  className: string;
  id?: string;
  href?: string;
  target?: string;
  action?: string;
  decision?: string;
  methodChoice?: boolean;
  disabled?: boolean;
}

export interface OrderMethod {
  warn: boolean;
  legacy: boolean;
  facts: Fact[][];
  chips: string;
  warnings: { className: string; strong: string; text: string }[];
  notes: string[];
  drift: { warn: boolean; parts: Inline[] } | null;
  rules: { className: string; cells: Inline[][] }[];
  guards: string[];
  hasDetails: boolean;
}

export interface ReviewMethod {
  needed: boolean;
  intro: Inline[];
  notes: string[];
  options: { value: string; label: string }[];
  keyLabel: string;
  noteLabel: string;
  noteMin: number;
}

export interface OrderAdminData {
  error: boolean;
  orderId: string;
  ref: string;
  emailsOn: boolean;
  pdfEtag: string | null;
  chip: { className: string; text: string };
  facts: Fact[][];
  submissions: { earlier: { href: string; ref: string; rest: string }[]; none: string; lead: Inline[] | null } | null;
  area: { warn: boolean; parts: Inline[] };
  method: OrderMethod | null;
  release: { lines: string[]; history: string[]; checklist: string[]; problems: string; actions: PanelAction[] };
  fixes: { notes: string[]; review: ReviewMethod | null; actions: PanelAction[]; emailsOffNote: string };
}

export interface ZonesData {
  projectId: string;
  chip: { text: string; warn: boolean };
  summary: string;
}

export interface NetScreenData {
  projectId: string;
}

const squash = (s: string) => s.replace(/\s+/g, " ");
const text = (el: HTMLElement | null | undefined) => squash(el?.textContent ?? "").trim();
const isEl = (n: Node): n is HTMLElement => n.nodeType === 1;
const children = (el: HTMLElement | null | undefined) => (el ? el.childNodes.filter(isEl) : []);
const direct = (el: HTMLElement | null | undefined, tag: string) => children(el).filter((c) => c.tagName === tag.toUpperCase());

/** The inline content of an element: its text and the spans, strongs and links in it. */
export function readInline(el: HTMLElement | null | undefined): Inline[] {
  if (!el) return [];
  const out: Inline[] = [];
  for (const n of el.childNodes) {
    if (!isEl(n)) {
      const t = squash(n.textContent);
      if (t) out.push({ tag: "text", text: t });
      continue;
    }
    const tag = n.tagName.toLowerCase();
    const part: Inline = { tag: tag === "strong" || tag === "a" ? tag : "span", text: squash(n.textContent) };
    const cls = n.getAttribute("class");
    if (cls) part.className = cls;
    if (tag === "a") part.href = n.getAttribute("href") ?? "";
    const title = n.getAttribute("title");
    if (title) part.title = title;
    out.push(part);
  }
  if (out.length) {
    out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, "") };
    const last = out.length - 1;
    out[last] = { ...out[last], text: out[last].text.replace(/\s+$/, "") };
  }
  return out.filter((p) => p.text || p.tag !== "text");
}

function readFacts(dl: HTMLElement): Fact[] {
  const facts: Fact[] = [];
  let term = "";
  for (const c of children(dl)) {
    if (c.tagName === "DT") term = text(c);
    else if (c.tagName === "DD") facts.push({ term, className: c.getAttribute("class") ?? "", parts: readInline(c) });
  }
  return facts;
}

function readActions(box: HTMLElement | null | undefined): PanelAction[] {
  return children(box).map((c) => {
    const base = { text: text(c), className: c.getAttribute("class") ?? "" };
    if (c.tagName === "A") {
      const a: PanelAction = { kind: "link", ...base, href: c.getAttribute("href") ?? "" };
      if (c.id) a.id = c.id;
      const target = c.getAttribute("target");
      if (target) a.target = target;
      return a;
    }
    const b: PanelAction = { kind: "button", ...base, action: c.getAttribute("data-oa-action") ?? "", disabled: c.hasAttribute("disabled") };
    const decision = c.getAttribute("data-decision");
    if (decision) b.decision = decision;
    if (c.getAttribute("data-method-choice") === "1") b.methodChoice = true;
    return b;
  });
}

function readMethod(sec: HTMLElement | null): OrderMethod | null {
  if (!sec) return null;
  const grid = direct(sec, "div").find((d) => d.classList.contains("oa-grid"));
  const details = sec.querySelector(".oa-method-details");
  const legacy = !grid && !details && !sec.querySelector(".oa-drift");
  const drift = sec.querySelector(".oa-drift");
  return {
    warn: sec.classList.contains("is-warn"),
    legacy,
    facts: direct(grid, "dl").map(readFacts),
    chips: text(sec.querySelector(".oa-chips")),
    warnings: sec.querySelectorAll(".oa-method-warnings > li").map((li) => {
      const strong = li.querySelector("strong");
      return { className: li.getAttribute("class") ?? "", strong: text(strong), text: squash(li.textContent.slice(li.textContent.indexOf(strong?.textContent ?? "") + (strong?.textContent.length ?? 0))).trim() };
    }),
    notes: direct(sec, "p").filter((p) => p.classList.contains("oa-note")).map(text),
    drift: drift ? { warn: drift.classList.contains("is-warn"), parts: readInline(drift) } : null,
    rules: sec.querySelectorAll(".oa-rules tbody tr").map((tr) => ({ className: tr.getAttribute("class") ?? "", cells: direct(tr, "td").map(readInline) })),
    guards: sec.querySelectorAll(".oa-guards > li").map(text),
    hasDetails: !!details,
  };
}

function readReview(box: HTMLElement | null): ReviewMethod | null {
  if (!box) return null;
  const select = box.querySelector("#oaMethodKey");
  const note = box.querySelector("#oaMethodNote");
  return {
    needed: !!select,
    intro: readInline(direct(box, "p")[0]),
    notes: box.querySelectorAll(".oa-review-notes > li").map(text),
    options: select ? select.querySelectorAll("option").filter((o) => o.getAttribute("value")).map((o) => ({ value: o.getAttribute("value") ?? "", label: text(o) })) : [],
    keyLabel: text(box.querySelector('label[for="oaMethodKey"]')),
    noteLabel: text(box.querySelector('label[for="oaMethodNote"]')),
    noteMin: parseInt(note?.getAttribute("data-min") || "10", 10),
  };
}

/** The "Customer order" panel (order_admin_panel.html), or null when the page has none. */
export function readOrderAdmin(root: HTMLElement): OrderAdminData | null {
  const panel = root.querySelector("section.oa-panel");
  if (!panel) return null;
  const empty: OrderAdminData = {
    error: true,
    orderId: "",
    ref: "",
    emailsOn: false,
    pdfEtag: null,
    chip: { className: "", text: "" },
    facts: [],
    submissions: null,
    area: { warn: false, parts: [] },
    method: null,
    release: { lines: [], history: [], checklist: [], problems: "", actions: [] },
    fixes: { notes: [], review: null, actions: [], emailsOffNote: "" },
  };
  if (panel.id !== "orderAdmin") return empty;
  const chip = panel.querySelector(".oa-head .oa-chip");
  const subs = panel.querySelector(".oa-submissions");
  const area = panel.querySelector(".oa-area");
  const release = panel.querySelector(".oa-release");
  const more = panel.querySelector(".oa-more");
  const lead = subs ? direct(subs, "p").find((p) => p.querySelector("a")) : undefined;
  const moreNotes = direct(more, "p").filter((p) => p.classList.contains("oa-note")).map(text);
  const emailsOffNote = moreNotes.find((n) => n.startsWith("Automated emails are off")) ?? "";
  return {
    error: false,
    orderId: panel.getAttribute("data-order-id") ?? "",
    ref: panel.getAttribute("data-ref") ?? "",
    emailsOn: panel.getAttribute("data-emails-on") === "1",
    pdfEtag: panel.getAttribute("data-pdf-etag") || null,
    chip: { className: chip?.getAttribute("class") ?? "oa-chip", text: text(chip) },
    facts: direct(direct(panel, "div").find((d) => d.classList.contains("oa-grid")), "dl").map(readFacts),
    submissions: subs
      ? {
          earlier: subs.querySelectorAll(".oa-earlier > li").map((li) => {
            const a = li.querySelector("a");
            return { href: a?.getAttribute("href") ?? "", ref: text(a), rest: squash(li.textContent.slice((a?.textContent ?? "").length + li.textContent.indexOf(a?.textContent ?? ""))).trimEnd() };
          }),
          none: text(direct(subs, "p").find((p) => !p.querySelector("a"))),
          lead: lead ? readInline(lead) : null,
        }
      : null,
    area: { warn: !!area?.classList.contains("is-warn"), parts: readInline(area) },
    method: readMethod(panel.querySelector("#oaMethod")),
    release: {
      lines: direct(release, "p").filter((p) => !p.classList.contains("oa-warn")).map(text),
      history: release?.querySelectorAll(".oa-history > li").map(text) ?? [],
      checklist: release?.querySelectorAll(".oa-checklist li").map(text) ?? [],
      problems: text(direct(release, "p").find((p) => p.classList.contains("oa-warn"))),
      actions: readActions(release?.querySelector(".oa-actions")),
    },
    fixes: {
      notes: moreNotes.filter((n) => n !== emailsOffNote),
      review: readReview(panel.querySelector("#oaReviewMethod")),
      actions: readActions(more?.querySelector(".oa-actions")),
      emailsOffNote,
    },
  };
}

/** The "Treatment areas" panel (project_zones_panel.html), or null. */
export function readZones(root: HTMLElement): ZonesData | null {
  const panel = root.querySelector("#projectZones");
  if (!panel) return null;
  const chip = panel.querySelector(".pz-head .pz-chip");
  return {
    projectId: panel.getAttribute("data-project-id") ?? "",
    chip: { text: text(chip), warn: !!chip?.classList.contains("pz-chip-warn") },
    summary: text(panel.querySelector(".pz-summary")),
  };
}

/** The "Net screening deductions" panel (net_screen_panel.html), or null. */
export function readNetScreen(root: HTMLElement): NetScreenData | null {
  const panel = root.querySelector("#netScreen");
  return panel ? { projectId: panel.getAttribute("data-project-id") ?? "" } : null;
}
