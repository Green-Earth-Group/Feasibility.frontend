/**
 * Shared report rendering (static/js/report_render.js): markdown → HTML and the ordered sections. The output is
 * the same markup, except that this app's CSP refuses style attributes in injected HTML, so the original's inline
 * styles are classes (public/static/css/ported/report_render.css, the same declarations).
 */
export const REPORT_MD_ORDER = [
  "intro_report_md", "methodology_report_md", "temperature_report_md", "precipitation_report_md", "slope_report_md",
  "elevation_report_md", "aspect_report_md", "eligibility_report_md", "lulc_report_md", "soil_report_md",
  "species_report_md", "carbon_seq_report_md", "conclusion_report_md", "comparables_report_md",
] as const;
const PLAIN_MD_KEYS = ["comparables_report_md"];
const FIGURE_KEYS: Record<string, string> = { comparables_report_md: "comparables_report_figures" };
export const LINK_HOSTS = ["registry.verra.org", "registry.goldstandard.org", "thereserve2.apx.com", "greentrace.ice.com", "mer.markit.com", "www.planvivo.org"];
const FIGURE_SRC = /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/;
const IMAGE_SRC = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/;

export const escHtml = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export const escapeMd = (s: unknown) => String(s ?? "").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function safeLink(url: unknown): string | null {
  const m = /^https:\/\/([a-z0-9.-]+)(\/[^\s"'<>{}|\\^`*$~]*)?$/.exec(String(url || ""));
  return m && LINK_HOSTS.includes(m[1]) ? m[0] : null;
}

type Fig = { src?: unknown; caption?: unknown };
function figureHtml(fig: Fig | undefined): string {
  if (!fig || typeof fig.src !== "string" || !FIGURE_SRC.test(fig.src)) return "";
  const caption = escHtml(String(fig.caption || "").replace(/[*`|$[\]{}\\]/g, ""));
  return `<figure class="rp-figure rr-figure"><img src="${fig.src}" alt="${caption}" class="rr-figure-img"/>${caption ? `<figcaption class="rr-caption">${caption}</figcaption>` : ""}</figure>`;
}

export function sectionMd(key: string, md: unknown, figures?: Record<string, Fig> | null): string {
  const s = escapeMd(md);
  if (!PLAIN_MD_KEYS.includes(key)) return s;
  const figs = figures && typeof figures === "object" ? figures : {};
  return s
    .replace(/!\[/g, "[")
    .replace(/^[ \t]*\{\{figure:([a-z0-9-]{1,40})\}\}[ \t]*$/gm, (_, id) => (Object.prototype.hasOwnProperty.call(figs, id) ? `\n${figureHtml(figs[id])}\n` : ""))
    .replace(/\{\{link:([^{}\s]+)\}\}([^{}\n]*?)\{\{\/link\}\}/g, (_, url, label) => {
      const href = safeLink(url);
      return href ? `<a class="rp-link" href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
    })
    .replace(/^[ \t]*\{\{pagebreak\}\}[ \t]*$/gm, '\n<div class="rp-page-break"></div>\n')
    .replace(/\{\{[^{}\n]*\}\}/g, "");
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Doc = Record<string, any>;
export function collectFigures(project: Doc | null | undefined, key = "comparables_report_md"): Record<string, Fig> {
  const proj = project || {};
  const figKey = FIGURE_KEYS[key];
  if (!figKey) return {};
  const pick = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, Fig>) : null);
  if (pick(proj[figKey])) return proj[figKey];
  for (const a of proj.analysis || []) {
    if (a && pick(a[figKey])) return a[figKey];
    if (a?.result && pick(a.result[figKey])) return a.result[figKey];
  }
  return {};
}

export function collectMd(project: Doc | null | undefined): Record<string, string> {
  const proj = project || {};
  const map: Record<string, string> = {};
  for (const key of REPORT_MD_ORDER) {
    const figures = FIGURE_KEYS[key] ? collectFigures(proj, key) : null;
    if (proj[key]) { map[key] = sectionMd(key, proj[key], figures); continue; }
    for (const a of proj.analysis || []) {
      if (a?.[key]) { map[key] = sectionMd(key, a[key], figures); break; }
      if (a?.result?.[key]) { map[key] = sectionMd(key, a.result[key], figures); break; }
    }
  }
  return map;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function combinedMd(project: Record<string, unknown>): string {
  const map = collectMd(project);
  return REPORT_MD_ORDER.filter((k) => map[k]).map((k) => map[k]).join("\n\n---\n\n");
}

const texToText = (tex: string) =>
  tex.replace(/\\left|\\right/g, "").replace(/\\times/g, "×").replace(/\\cdot/g, "·").replace(/\\exp/g, "exp").replace(/\\ln/g, "ln")
    .replace(/\\text\{([^}]*)\}/g, "$1").replace(/\\,|\;|\\!/g, " ").replace(/\s+/g, " ").trim();

export function preprocessMd(md: unknown): string {
  let h = String(md || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  h = h.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => `\n<p class="rr-formula">${texToText(tex)}</p>\n`);
  h = h.replace(/!\[([^\]]*)\]\(([^)]*)\)/g, (_, alt: string, src: string) => {
    const safeAlt = alt.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    if (IMAGE_SRC.test(src.trim())) return `![${safeAlt}](${src.trim()})`;
    return `\n<p class="rr-image-missing">${safeAlt ? `${safeAlt} — ` : ""}image unavailable</p>\n`;
  });
  return h;
}

export function applyEmphasis(h: string): string {
  return h
    .replace(/\*\*\*([\s\S]+?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(?!\s)([\s\S]+?)(?<!\s)\*/g, "<em>$1</em>");
}

const BLOCK_START = /^<\/?(?:h[1-6]|p|div|table|thead|tbody|tr|ul|ol|li|figure|hr|blockquote|pre|section|br)\b/i;
const ALIGN_CLASS: Record<string, string> = { center: "rr-al-center", right: "rr-al-right" };

export function parseMd(md: unknown): string {
  if (!md) return "";
  let h = preprocessMd(md);
  h = h.replace(/!\[([^\]]*)\]\((data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=\s]+)\)/g, (_, alt, src: string) =>
    `\n<figure class="rr-figure"><img src="${src.replace(/\s+/g, "")}" alt="${alt || ""}" class="rr-figure-img"/>${alt ? `<figcaption class="rr-caption">${alt}</figcaption>` : ""}</figure>\n`);
  h = h.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) =>
    `\n<figure class="rr-figure-url"><img src="${src}" alt="${alt || ""}" class="rr-figure-url-img"/>${alt ? `<figcaption class="rr-caption-url">${alt}</figcaption>` : ""}</figure>\n`);
  h = h.replace(/^[ \t]*[-*]{3,}[ \t]*$/gm, '<hr class="rr-hr">');
  h = h.replace(/^#### (.+)$/gm, "<h4>$1</h4>").replace(/^### (.+)$/gm, "<h3>$1</h3>").replace(/^## (.+)$/gm, "<h2>$1</h2>").replace(/^# (.+)$/gm, "<h1>$1</h1>");
  h = applyEmphasis(h);
  h = h.replace(/`(.+?)`/g, "<code>$1</code>");
  h = h.replace(/((?:^\|.+\|\n?)+)/gm, (match) => {
    const lines = match.trim().split("\n");
    const isSeparator = (r: string) => /^\|[\s\-|:]+\|$/.test(r);
    const separator = lines.find(isSeparator);
    const aligns = separator
      ? separator.split("|").slice(1, -1).map((c) => { c = c.trim(); return /^:-+:$/.test(c) ? "center" : /^-+:$/.test(c) ? "right" : ""; })
      : [];
    const rows = lines.filter((r) => !isSeparator(r));
    const body = rows.slice(1).map((r) => r.split("|").slice(1, -1).map((c) => c.trim()));
    const NUMBER = /^[−–+-]?\d[\d,]*(?:\.\d+)?\s?%?$/;
    const EMPTY = /^(?:[–—-]|n\/a)?$/i;
    (rows[0] || "").split("|").slice(1, -1).forEach((_, j) => {
      const values = body.map((cells) => cells[j] ?? "");
      if (!aligns[j] && values.some((v) => NUMBER.test(v)) && values.every((v) => NUMBER.test(v) || EMPTY.test(v))) aligns[j] = "right";
    });
    const rowHtml = (r: string, tag: string) =>
      "<tr>" + r.split("|").slice(1, -1).map((c) => c.trim()).map((c, j) => `<${tag}${aligns[j] ? ` class="${ALIGN_CLASS[aligns[j]]}"` : ""}>${c}</${tag}>`).join("") + "</tr>";
    return '<div class="rr-table-wrap"><table>' + (rows.length ? `<thead>${rowHtml(rows[0], "th")}</thead>` : "") +
      `<tbody>${rows.slice(1).map((r) => rowHtml(r, "td")).join("")}</tbody></table></div>\n\n`;
  });
  h = h.replace(/((?:^[ \t]*[-•] .+\n?)+)/gm, (m) => `<ul>${m.trim().split("\n").map((l) => `<li>${l.replace(/^[ \t]*[-•] /, "").trim()}</li>`).join("")}</ul>\n\n`);
  h = h.replace(/((?:^[ \t]*\d+\. .+\n?)+)/gm, (m) => `<ol>${m.trim().split("\n").map((l) => `<li>${l.replace(/^[ \t]*\d+\. /, "").trim()}</li>`).join("")}</ol>\n\n`);
  return h.split(/\n{2,}/).map((block) => {
    block = block.trim();
    if (!block) return "";
    return BLOCK_START.test(block) ? block : `<p>${block.replace(/\n/g, " ")}</p>`;
  }).join("\n");
}

export const bodyHtml = (project: Record<string, unknown>) => parseMd(combinedMd(project));

/**
 * The in-app report preview's own markdown styling (project_detail_project_overall.js _parseReportMd), as `rpv-`
 * classes (public/static/css/ported/report_render.css holds the original's declarations).
 */
export function parsePreviewMd(md: string): string {
  if (!md) return "";
  let h = preprocessMd(md);
  h = h.replace(/!\[([^\]]*)\]\((data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=\s]+)\)/g, (_, alt, src: string) =>
    `\n<figure class="rr-figure"><img src="${src.replace(/\s+/g, "")}" alt="${alt || ""}" class="rpv-img"/>${alt ? `<figcaption class="rr-caption">${alt}</figcaption>` : ""}</figure>\n`);
  h = h.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) =>
    `\n<figure class="rr-figure-url"><img src="${src}" alt="${alt || ""}" class="rr-figure-url-img"/>${alt ? `<figcaption class="rr-caption-url">${alt}</figcaption>` : ""}</figure>\n`);
  h = h.replace(/^[ \t]*[-*]{3,}[ \t]*$/gm, '<hr class="rr-hr">');
  h = h.replace(/^#### (.+)$/gm, '<h4 class="rpv-h4">$1</h4>').replace(/^### (.+)$/gm, '<h3 class="rpv-h3">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="rpv-h2">$1</h2>').replace(/^# (.+)$/gm, '<h1 class="rpv-h1">$1</h1>');
  h = applyEmphasis(h);
  h = h.replace(/`(.+?)`/g, '<code class="rpv-code">$1</code>');
  h = h.replace(/((?:^\|.+\|\n?)+)/gm, (match) => {
    const rows = match.trim().split("\n").filter((r) => !/^\|[\s\-|:]+\|$/.test(r));
    return '<div class="rpv-table-wrap"><table class="rpv-table">' + rows.map((r, i) => {
      const cells = r.split("|").slice(1, -1).map((c) => c.trim());
      const tag = i === 0 ? "th" : "td";
      return "<tr>" + cells.map((c) => `<${tag} class="rpv-${tag}">${c}</${tag}>`).join("") + "</tr>";
    }).join("") + "</table></div>";
  });
  h = h.replace(/((?:^[ \t]*[-•] .+\n?)+)/gm, (m) => `<ul class="rpv-list">${m.trim().split("\n").map((l) => `<li class="rpv-li">${l.replace(/^[ \t]*[-•] /, "").trim()}</li>`).join("")}</ul>`);
  h = h.replace(/((?:^[ \t]*\d+\. .+\n?)+)/gm, (m) => `<ol class="rpv-list">${m.trim().split("\n").map((l) => `<li class="rpv-li">${l.replace(/^[ \t]*\d+\. /, "").trim()}</li>`).join("")}</ol>`);
  return h.split(/\n{2,}/).map((block) => {
    block = block.trim();
    if (!block) return "";
    return /^<[a-zA-Z/]/.test(block) ? block : `<p class="rpv-p">${block.replace(/\n/g, " ")}</p>`;
  }).join("\n");
}
