import { parsePyJson } from "@/lib/pyjson";
import type { HTMLElement as ParsedElement } from "node-html-parser";
import { readProjectData, type ProjectData } from "@/components/project/data";
import { bodyHtml, collectMd } from "@/lib/report/render";

/**
 * The print-ready report (templates/report_print.html, its inline script): the cover, the legal notice, the contents
 * and the report body, numbered and arranged for print. A port, step by step, with one change: the report markup
 * of src/lib/report/render.ts carries classes where the original's had style attributes (this app's CSP refuses
 * them), so the one step that read a style attribute (captionTables) reads the class.
 */

export interface Colophon {
  version?: string;
  note?: string;
  run_id?: string;
  boundary_hash?: string;
  generated?: string;
}

export interface PrintData {
  project: ProjectData;
  /** window.COMPARABLES_BANNER: a string, true, or "" (pages.py comparables_banner). */
  banner: string | boolean;
  layoutNotice: string;
  methodsNotice: string;
  colophon: Colophon;
}

/** A `window.NAME = <json>;` line of the page's inline scripts, or undefined. */
function readWindowValue(root: ParsedElement, name: string): unknown {
  const re = new RegExp(`^\\s*window\\.${name}\\s*=\\s*(.*?);\\s*$`, "m");
  for (const s of root.querySelectorAll("script")) {
    const m = re.exec(s.textContent);
    if (m) {
      try {
        return parsePyJson(m[1]);
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** What the backend's /project/{id}/print renders into its page (pages.py report_print_page), or null. */
export function readPrintData(root: ParsedElement): PrintData | null {
  const project = readProjectData(root);
  if (!project || typeof project !== "object") return null;
  const banner = readWindowValue(root, "COMPARABLES_BANNER");
  const layout = readWindowValue(root, "LAYOUT_NOTICE");
  const methods = readWindowValue(root, "METHODS_NOTICE");
  const colophon = readWindowValue(root, "COLOPHON");
  return {
    project,
    banner: typeof banner === "string" || banner === true ? banner : "",
    layoutNotice: typeof layout === "string" ? layout : "",
    methodsNotice: typeof methods === "string" ? methods : "",
    colophon: colophon && typeof colophon === "object" && !Array.isArray(colophon) ? (colophon as Colophon) : {},
  };
}

export const esc = (s: unknown) =>
  String(s == null ? "—" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The banners above the contents (or the report): methods, layout, Annex A. Admin copies only. */
export function bannerHtml(data: PrintData): string {
  const proj = data.project;
  const isAdmin = proj.viewer_audience === "admin";
  const hasAnnex = !!collectMd(proj).comparables_report_md;
  const srv = data.banner;
  let banner = "";
  if (hasAnnex) {
    const dflt = "Admin copy. Annex A (What works in similar landscapes) is not shown to this client: "
      + "their copy of the report does not contain it.";
    if (typeof srv === "string" && srv.trim()) banner = srv.trim();
    else if (srv === true) banner = dflt;
    else if (proj.viewer_audience === "admin" && proj.comparables_client_visible !== true) banner = dflt;
  }
  const layoutNotice = isAdmin ? data.layoutNotice.trim() : "";
  const methodsNotice = isAdmin ? data.methodsNotice.trim() : "";
  return (methodsNotice ? `<div class="rp-cmp-banner" role="note">${esc(methodsNotice)}</div>` : "")
    + (layoutNotice ? `<div class="rp-cmp-banner" role="note">${esc(layoutNotice)}</div>` : "")
    + (banner ? `<div class="rp-cmp-banner" role="note">${esc(banner)}</div>` : "");
}

// ── Figures of the main sections (see the original's comment: legend maps, descriptions, orphans, table captions) ──
const CAPTION = "(?:<figcaption([^>]*)>((?:(?!<\\/figcaption>)[\\s\\S])*)<\\/figcaption>)?";
const FIGURE = () => new RegExp(`<figure\\b[^>]*><img src="([^"]*)" alt="([^"]*)"[^>]*\\/?>${CAPTION}<\\/figure>`, "g");
const FIGURE_THEN_DESCRIPTION = () => new RegExp(
  `(<figure\\b[^>]*><img [^>]*\\/?>)${CAPTION}<\\/figure>\\s*<p><em>\\s*Figure\\s*:\\s*((?:(?!<\\/p>)[\\s\\S])*?)<\\/em><\\/p>`,
  "g");
const DESCRIPTION = /^\s*<p><em>\s*Figure\s*:\s*((?:(?!<\/p>)[\s\S])*?)<\/em><\/p>/;
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const MIN_MAP_PX = 400;

/** Width and height of a PNG data URI, read from its IHDR chunk (bytes 16 to 23); null for anything else. */
export function pngSize(src: string): { w: number; h: number } | null {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/]{32})/.exec(src || "");
  if (!m) return null;
  const bytes: number[] = [];
  for (let i = 0; i < 32; i += 4) {
    let n = 0;
    for (let k = 0; k < 4; k += 1) n = n * 64 + B64.indexOf(m[1][i + k]);
    bytes.push(Math.floor(n / 65536) % 256, Math.floor(n / 256) % 256, n % 256);
  }
  const u32 = (o: number) => ((bytes[o] * 256 + bytes[o + 1]) * 256 + bytes[o + 2]) * 256 + bytes[o + 3];
  return { w: u32(16), h: u32(20) };
}

interface Fig { m: string; src: string; alt: string; at: number; end: number }
function figuresIn(html: string): Fig[] {
  const out: Fig[] = [];
  html.replace(FIGURE(), (m: string, src: string, alt: string, _attrs: string, _cap: string, at: number) => {
    out.push({ m, src, alt: alt.trim(), at, end: at + m.length });
    return m;
  });
  return out;
}

export function mergeLegendMaps(html: string): string {
  const figs = figuresIn(html);
  const edits: Array<[number, number, string]> = [];
  figs.forEach((fig, i) => {
    const name = /^(.+?)\s+legend$/i.exec(fig.alt);
    const size = pngSize(fig.src);
    if (!name || !size || size.w < MIN_MAP_PX || size.h < MIN_MAP_PX) return;
    const prev = figs[i - 1];
    const from = prev ? prev.end : 0;
    const before = html.slice(from, fig.at);
    const head = /<h4>[^<]*<\/h4>\s*$/.exec(before);
    const start = head ? from + head.index : fig.at;
    const desc = DESCRIPTION.exec(html.slice(fig.end));
    const end = fig.end + (desc ? desc[0].length : 0);
    const mapName = `${name[1]} Map`;
    if (prev && prev.alt.toLowerCase() === mapName.toLowerCase() && !/<h[1-3][\s>]/.test(before)) {
      edits.push([prev.at, prev.end, prev.m.replace(prev.src, fig.src)]);
      edits.push([start, end, ""]);
    } else {
      const renamed = fig.m.replace(`alt="${fig.alt}"`, `alt="${mapName}"`)
        .replace(/(<figcaption[^>]*>)[\s\S]*?(<\/figcaption>)/, `$1${mapName}$2`);
      const caption = `<p><em>Figure: ${name[1]} map, with its classification legend.</em></p>`;
      edits.push([start, end, (head ? `<h4>${mapName}</h4>\n` : "") + renamed + "\n" + caption]);
    }
  });
  edits.sort((a, b) => b[0] - a[0]).forEach(([s, e, r]) => { html = html.slice(0, s) + r + html.slice(e); });
  return html;
}

export function mergeDescriptions(html: string): string {
  return html.replace(FIGURE_THEN_DESCRIPTION(),
    (_m: string, img: string, attrs: string | undefined, _caption: string, desc: string) => `${img}<figcaption${attrs || ""}>${desc.trim()}</figcaption></figure>`);
}

export function dropOrphans(html: string): string {
  html = html.replace(/<p><em>\s*Figure\s*:(?:(?!<\/p>)[\s\S])*?<\/em><\/p>\n?/g, "");
  return html.replace(/<h4>[^<]*<\/h4>\n?(?=\s*(?:<hr[^>]*>\s*)*(?:<h[1-4][\s>]|$))/g, "");
}

/** The original matched the renderer's `<div style="overflow-x:auto…">`; this app's renderer writes the class. */
export function captionTables(html: string): string {
  return html.replace(/<h4>([^<]+)<\/h4>\s*(?:<hr[^>]*>\s*)*(<div class="rr-table-wrap"><table>)/g,
    (_m: string, title: string, table: string) => `<p><strong>Table 0.</strong> ${title.trim()}</p>\n${table}`);
}

export function figureTitles(html: string): string {
  return html.replace(/<h4>[^<]*<\/h4>\s*((?:<hr[^>]*>\s*)*<figure\b)/g, "$1");
}

/** Sections, tables and figures numbered again in reading order (main 1, 2, 3; Annex A.1, A.2). */
export function numberReport(html: string): string {
  const annexAt = html.search(/<h2[^>]*>\s*Annex\s+[A-Z]\./);
  let main = annexAt >= 0 ? html.slice(0, annexAt) : html;
  let annex = annexAt >= 0 ? html.slice(annexAt) : "";
  main = figureTitles(captionTables(dropOrphans(mergeDescriptions(mergeLegendMaps(main)))));
  let h2 = 0, h3 = 0;
  let major: string | null = null;
  main = main.replace(/<h([23])>(\d+(?:\.\d+)*)\.?\s+([\s\S]*?)<\/h\1>/g, (_m: string, level: string, num: string, text: string) => {
    const own = num.split(".")[0];
    if (level === "2" || !h2 || own !== major) { h2 += 1; h3 = 0; major = own; return `<h2>${h2}. ${text}</h2>`; }
    h3 += 1;
    return `<h3>${h2}.${h3} ${text}</h3>`;
  });
  let table = 0;
  main = main.replace(/<strong>Table\s+\d+\.<\/strong>/g, () => `<strong>Table ${++table}.</strong>`);
  let figure = 0;
  main = main.replace(/<figcaption([^>]*)>([\s\S]*?)<\/figcaption>/g, (m: string, attrs: string, text: string) => {
    if (/^\s*Figure\s+\d/i.test(text)) return m;
    return `<figcaption${attrs}><span class="fig-no">Figure ${++figure}.</span> ${text}</figcaption>`;
  });
  let annexTable = 0;
  annex = annex.replace(/<strong>Table\s+A\.\d+\.<\/strong>/g, () => `<strong>Table A.${++annexTable}.</strong>`);
  annex = annex.replace(/(<figcaption[^>]*>)(Figure\s+A\.\d+\.)/g, '$1<span class="fig-no">$2</span>');
  annex = annex.replace(/<h4>(A\.\d+\.\d+\s)/g, '<h4 class="rp-profile">$1');
  return main + annex;
}

const SUB_DIGITS = "₀₁₂₃₄₅₆₇₈₉";
const SUP_CHARS: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "−" };
/** Unicode sub- and superscript digits as <sub>/<sup>, in text only (¹ ² ³ alone stay). */
export function setScripts(html: string): string {
  return html.replace(/>([^<]+)</g, (_m: string, text: string) => ">" + text
    .replace(/[₀-₉]+/g, (s) => `<sub>${Array.from(s, (c) => SUB_DIGITS.indexOf(c)).join("")}</sub>`)
    .replace(/[⁰¹²³⁴-⁹⁺⁻]+/g, (s) => (/[⁰⁴-⁹⁺⁻]/.test(s) ? `<sup>${Array.from(s, (c) => SUP_CHARS[c]).join("")}</sup>` : s))
    + "<");
}

export interface TocEntry { id: string; level: number; text: string; annex: boolean }

/** Ids on the section headings, and a page break before every main section but the first. */
export function anchorHeadings(html: string): { html: string; toc: TocEntry[] } {
  let n = 0, h2 = 0;
  const toc: TocEntry[] = [];
  const out = html.replace(/<h([234])((?:\s+class="[^"]*")?)>([\s\S]*?)<\/h\1>/g, (m: string, level: string, cls: string, text: string) => {
    if (level === "4" && !/\brp-profile\b/.test(cls)) return m;
    const id = `rp-h-${++n}`;
    const plain = text.replace(/<[^>]+>/g, "").trim();
    const annex = /^(Annex\s+[A-Z]\.|[A-Z]\.\d)/.test(plain);
    toc.push({ id, level: Number(level), text: plain, annex });
    let classes = (cls.match(/class="([^"]*)"/) || [])[1] || "";
    if (level === "2" && h2++ > 0) classes = (classes + " rp-h2-break").trim();
    return `<h${level} id="${id}"${classes ? ` class="${classes}"` : ""}>${text}</h${level}>`;
  });
  return { html: out, toc };
}

export function tocHtml(entries: TocEntry[]): string {
  if (entries.length < 3) return "";
  const items = entries.map((e) => {
    const cls = `toc-l${e.level}${e.annex && e.level === 2 ? " toc-annex" : ""}`;
    return `<li class="${cls}"><a href="#${e.id}"><span class="toc-text">${e.text}</span>`
      + `<span class="toc-dots"></span><span class="toc-page" data-toc="${e.id}"></span></a></li>`;
  }).join("");
  return `<nav class="toc" aria-label="Contents"><div class="toc-title">Contents</div>`
    + `<ol>${items}</ol></nav>`;
}

/** The FE crosshair of the cover; its style="display: block;" is the class rp-crosshair (ported/report_print.css). */
export const CROSSHAIR = '\uFEFF<svg preserveAspectRatio="none" overflow="visible" class="rp-crosshair" width="102.4" height="102.4" viewBox="0 0 102.4 102.4" fill="none" xmlns="http://www.w3.org/2000/svg"> <g id="FE Logo / Symbol"> <path id="Sheet 3" d="M12.5305 76.9752C8.66807 75.0619 8.66358 73.1397 12.5171 71.2084L37.3356 58.8126C41.1891 56.8814 45.047 56.8724 48.9095 58.7857L73.7011 71.1006C77.5635 73.0139 77.568 74.9361 73.7145 76.8674L43.1158 92.16L12.5305 76.9752Z" fill="url(#paint0_linear_0_416)" fill-opacity="0.92"/> <path id="Sheen" d="M12.5305 76.9752C8.66807 75.0619 8.66358 73.1397 12.5171 71.2084L37.3356 58.8126C41.1891 56.8814 45.047 56.8724 48.9095 58.7857L73.7011 71.1006C77.5635 73.0139 77.568 74.9361 73.7145 76.8674L43.1158 92.16L12.5305 76.9752Z" fill="url(#paint1_linear_0_416)"/> <path id="Sheet 2" d="M12.5305 58.9204C8.66807 57.0072 8.66358 55.0849 12.5171 53.1537L45.4198 36.7158C49.2733 34.7846 53.1312 34.7756 56.9937 36.6888L81.7853 49.0038C85.6477 50.9171 85.6522 52.8393 81.7987 54.7705L43.1158 74.1053L12.5305 58.9204Z" fill="url(#paint2_linear_0_416)" fill-opacity="0.92"/> <path id="Sheen_2" d="M12.5305 58.9204C8.66807 57.0072 8.66358 55.0849 12.5171 53.1537L45.4198 36.7158C49.2733 34.7846 53.1312 34.7756 56.9937 36.6888L81.7853 49.0038C85.6477 50.9171 85.6522 52.8393 81.7987 54.7705L43.1158 74.1053L12.5305 58.9204Z" fill="url(#paint3_linear_0_416)"/> <path id="Sheet 1" d="M12.5305 40.8657C8.66807 38.9524 8.66358 37.0302 12.5171 35.0989L54.8514 13.9453C58.7048 12.014 62.5628 12.0051 66.4253 13.9183L91.2168 26.2333C95.0793 28.1465 95.0838 30.0688 91.2303 32L43.1158 56.0505L12.5305 40.8657Z" fill="url(#paint4_linear_0_416)" fill-opacity="0.92"/> <path id="Sheen_3" d="M12.5305 40.8657C8.66807 38.9524 8.66358 37.0302 12.5171 35.0989L54.8514 13.9453C58.7048 12.014 62.5628 12.0051 66.4253 13.9183L91.2168 26.2333C95.0793 28.1465 95.0838 30.0688 91.2303 32L43.1158 56.0505L12.5305 40.8657Z" fill="url(#paint5_linear_0_416)"/> </g> <defs> <linearGradient id="paint0_linear_0_416" x1="19.1976" y1="79.7305" x2="39.5406" y2="40.5842" gradientUnits="userSpaceOnUse"> <stop stop-color="#E9B23A"/> <stop offset="1" stop-color="#F6D35E"/> </linearGradient> <linearGradient id="paint1_linear_0_416" x1="43.1158" y1="57.3574" x2="43.1158" y2="92.16" gradientUnits="userSpaceOnUse"> <stop stop-color="white" stop-opacity="0.32"/> <stop offset="0.5" stop-color="white" stop-opacity="0"/> </linearGradient> <linearGradient id="paint2_linear_0_416" x1="20.3525" y1="60.2322" x2="43.0049" y2="16.4635" gradientUnits="userSpaceOnUse"> <stop stop-color="#E46F25"/> <stop offset="1" stop-color="#F49A3C"/> </linearGradient> <linearGradient id="paint3_linear_0_416" x1="47.1579" y1="35.2606" x2="47.1579" y2="74.1053" gradientUnits="userSpaceOnUse"> <stop stop-color="white" stop-opacity="0.32"/> <stop offset="0.5" stop-color="white" stop-opacity="0"/> </linearGradient> <linearGradient id="paint4_linear_0_416" x1="21.6998" y1="40.4932" x2="47.0466" y2="-8.66749" gradientUnits="userSpaceOnUse"> <stop stop-color="#C8381E"/> <stop offset="1" stop-color="#EE5A2A"/> </linearGradient> <linearGradient id="paint5_linear_0_416" x1="51.8737" y1="12.4901" x2="51.8737" y2="56.0505" gradientUnits="userSpaceOnUse"> <stop stop-color="white" stop-opacity="0.32"/> <stop offset="0.5" stop-color="white" stop-opacity="0"/> </linearGradient> </defs> </svg>';

/** Contour lines behind the cover: a drawing, the same for every report. */
export function contours(): string {
  const rings: string[] = [];
  for (let i = 0; i < 11; i++) {
    const r = 16 + i * 8.2;
    const pts: string[] = [];
    for (let k = 0; k <= 72; k++) {
      const t = (k / 72) * Math.PI * 2;
      const wobble = 1 + 0.07 * Math.sin(3 * t + i * 0.7) + 0.045 * Math.cos(5 * t - i * 0.4);
      pts.push(`${(100 + r * wobble * Math.cos(t)).toFixed(1)},${(100 + r * 0.86 * wobble * Math.sin(t)).toFixed(1)}`);
    }
    rings.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="rgba(255,255,255,${(0.11 - i * 0.006).toFixed(3)})" stroke-width="0.6"/>`);
  }
  return `<svg class="cover-contours" viewBox="0 0 200 200" aria-hidden="true">${rings.join("")}</svg>`;
}

/** The date the analyses were completed (Comparables left out), as "3 December 2026"; today when none is known. */
export function studyDate(project: ProjectData, now: Date = new Date()): string {
  let best = "";
  (project.analysis || []).forEach((a) => {
    if (!a || a.type === "Comparables") return;
    const d = String(a.completed_at || a.updated_at || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > best) best = d;
  });
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" };
  if (!best) return now.toLocaleDateString("en-GB", opts);
  const [y, m, d] = best.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", opts);
}

export function area(project: ProjectData): string | null {
  const ha = Number(project.total_hectares);
  if (isFinite(ha) && ha > 0) return `${Math.round(ha).toLocaleString("en-GB")} ha`;
  return project.project_size || null;
}

export function colophonHtml(c: Colophon): string {
  const rows = ([
    ["App version", c.version],
    ["Record", c.note],
    ["Report run", c.run_id],
    ["Boundary hash", c.boundary_hash],
    ["Analyses completed", c.generated],
  ] as Array<[string, unknown]>).filter(([, v]) => v);
  if (!rows.length) return "";
  return `<aside class="colophon"><h4>Report record</h4><p>${rows.map(([k, v]) => `${esc(k)}: ${esc(v)}`).join(" · ")}</p></aside>`;
}

export function coverHtml(proj: ProjectData, now?: Date): string {
  const isAdmin = proj.viewer_audience === "admin";
  const meta = ([
    ["Country", proj.country],
    ["Area", area(proj)],
    ["Study date", studyDate(proj, now)],
    ["Project type", proj.project_type],
    ["Prepared for", proj.full_name || proj.company_name],
    ["Contact", proj.contact_display || proj.email],
  ] as Array<[string, unknown]>).filter(([, v]) => v != null && String(v).trim() !== "");
  const subtitle = [proj.project_type, proj.country].filter(Boolean).map(esc).join(" · ");
  return `
        <section class="cover">
          ${contours()}
          <div class="cover-top">
            <div class="brand"><span class="brand-tile">${CROSSHAIR}</span><span class="brand-word">feasibility<span>.earth</span></span></div>
            ${isAdmin ? '<span class="cover-badge">Internal review copy</span>' : ""}
          </div>
          <div class="cover-main">
            <div class="cover-eyebrow">Feasibility study</div>
            <div class="cover-title">${esc(proj.project_name || "Project Report")}</div>
            ${subtitle ? `<div class="cover-sub">${subtitle}</div>` : ""}
          </div>
          <dl class="cover-meta">${meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
          <div class="cover-foot"><span>Prepared by <strong>Feasibility.Earth</strong>, a Green Earth Group NV platform</span><span>www.feasibility.earth</span></div>
        </section>`;
}

export const LEGAL_HTML = `
        <section class="rp-legal" id="rp-legal">
          <h2>Important notice</h2>
          <ol>
            <li><strong>A screening estimate.</strong> This report is a preliminary screening of a site, prepared from desk data (satellite and public datasets) and stated assumptions. It is informed by the VM0047 methodology but is not a validation, a verification, a registration or an eligibility determination under any standard or registry, and it does not state that any carbon credits exist or will be issued.</li>
            <li><strong>No advice.</strong> Nothing in this report is investment, financial, legal or tax advice, or an offer or solicitation to buy or sell carbon credits or any other instrument. Do not rely on it as the basis of an investment decision.</li>
            <li><strong>Limits of the data.</strong> The datasets are modelled or satellite-derived, at the resolution and for the dates stated in each section, and have not been checked on the ground. Projections, and the deductions that take them from gross to net, rest on the assumptions stated in the report; they are not measurements and can change when field data, project documents or the data sources change.</li>
            <li><strong>Sources.</strong> Standards, methodologies and registries are named only as sources. Their names do not mean that any of them has reviewed, approved or endorsed this report or the project.</li>
            <li><strong>Prepared by</strong> Feasibility.Earth, a Green Earth Group NV platform. To the extent the law allows, Green Earth Group NV accepts no liability for decisions taken on the basis of this report.</li>
          </ol>
        </section>`;

export const EMPTY_HTML = `<div class="rp-empty"><h2>No report generated yet</h2><p>Generate the report for this project first, then download it here.</p></div>`;

const cssString = (s: string) => '"' + String(s).replace(/[\\"]/g, "\\$&").replace(/[\r\n]+/g, " ") + '"';

/** The page rules the original added as a <style> (the footer's project name; on an admin copy, the header). */
export function pageRules(proj: ProjectData): string {
  let rules = `@page { @bottom-left { content: ${cssString("Feasibility.Earth · " + (proj.project_name || "Feasibility study"))}; } }`;
  if (proj.viewer_audience === "admin") {
    rules += ` @page { @top-right { content: ${cssString("Internal review copy · not for the client")}; font-family: 'Raleway', system-ui, sans-serif; font-size: 7pt; font-weight: 700; color: #8F2A12; } }`;
  }
  return rules;
}

export type BuiltReport =
  | { empty: true }
  | { empty: false; html: string; toc: TocEntry[]; rules: string; title: string };

/** The whole document, as the original's script writes it into #rpDoc. */
export function buildReport(data: PrintData, now?: Date): BuiltReport {
  const proj = data.project;
  const body = bodyHtml(proj);
  if (!body || !body.trim()) return { empty: true };
  const banners = bannerHtml(data);
  const numbered = anchorHeadings(numberReport(body));
  const contents = setScripts(tocHtml(numbered.toc));
  const html = `
        ${coverHtml(proj, now)}
        ${LEGAL_HTML}
        ${contents ? `<div class="rp-front">${banners}${contents}</div>` : ""}
        <div class="report-body">${contents ? "" : banners}${setScripts(numbered.html)}${colophonHtml(data.colophon)}</div>`;
  return { empty: false, html, toc: numbered.toc, rules: pageRules(proj), title: (proj.project_name || "Feasibility Report") + " — Feasibility.Earth report" };
}

/** The headings as text (entities decoded), as the PDF outline titles them (window.ReportToc.entries). */
export function tocEntries(toc: TocEntry[]): TocEntry[] {
  const text = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  return toc.map((e) => ({ id: e.id, level: e.level, annex: e.annex, text: text(e.text) }));
}

/** window.ReportToc.setPages: the contents' page numbers, filled in by the PDF renderer. */
export function setTocPages(root: ParentNode, pages: Record<string, unknown> | null | undefined): number {
  let set = 0;
  root.querySelectorAll(".toc-page[data-toc]").forEach((el) => {
    const p = pages && pages[el.getAttribute("data-toc") || ""];
    if (Number.isInteger(p) && (p as number) > 0) { el.textContent = String(p); set += 1; }
  });
  return set;
}

/**
 * The report body's blocks arranged for print (the original's second half): a table and its caption kept together,
 * long tables allowed to break, a lead-in kept with its list, a heading kept with the block after it.
 */
export function arrange(reportBody: Element): void {
  const doc = reportBody.ownerDocument;
  const isEl = (n: Node | null): n is Element => !!n && n.nodeType === 1;
  const isTableBlock = (n: Node | null): n is Element => isEl(n)
    && (n.tagName === "TABLE" || (n.tagName === "DIV" && !!n.querySelector(":scope > table")));
  const isCaptionStart = (n: Node | null): n is Element => isEl(n) && /^(P|STRONG|B)$/.test(n.tagName)
    && /^Table\s+[A-Z0-9][A-Z0-9.]*\b/.test((n.textContent || "").trim());
  const INLINE = /^(STRONG|B|EM|I|SPAN|A|CODE|SUB|SUP|BR)$/;
  const LONG_ROWS = 8;
  const tableOf = (n: Element) => (n.tagName === "TABLE" ? n : n.querySelector(":scope > table"));
  const isLongTable = (n: Element | null) => !!n && n.nodeType === 1 && !!n.classList && n.classList.contains("rp-long");

  Array.from(reportBody.querySelectorAll("table")).forEach((t) => {
    if (t.querySelectorAll(":scope > tbody > tr").length >= LONG_ROWS) t.classList.add("rp-long");
  });
  Array.from(reportBody.childNodes).forEach((start) => {
    if (start.parentNode !== reportBody || !isCaptionStart(start)) return;
    const run: Node[] = [start];
    let n = start.nextSibling;
    while (n && !isTableBlock(n)) {
      if (isEl(n) && (start.tagName === "P" || !INLINE.test(n.tagName))) return;
      run.push(n);
      n = n.nextSibling;
    }
    if (!n) return;
    const keep = doc.createElement("div");
    keep.className = isLongTable(tableOf(n as Element)) ? "rp-keep rp-keep-long" : "rp-keep";
    reportBody.insertBefore(keep, start);
    run.forEach((x) => keep.appendChild(x));
    keep.appendChild(n);
  });

  const elementAfter = (n: Node): Element | null => { let x = n.nextSibling; while (x && x.nodeType !== 1) x = x.nextSibling; return x as Element | null; };

  const isLeadIn = (p: Element) => {
    const text = (p.textContent || "").trim();
    if (/:$/.test(text)) return true;
    const only = p.children.length === 1 ? p.firstElementChild : null;
    return !!only && only.tagName === "STRONG" && (only.textContent || "").trim() === text;
  };
  Array.from(reportBody.children).forEach((p) => {
    if (p.tagName !== "P" || p.parentNode !== reportBody || !isLeadIn(p)) return;
    const list = elementAfter(p);
    if (!list || !/^(UL|OL)$/.test(list.tagName)) return;
    const wrap = doc.createElement("div");
    wrap.className = "rp-keep-head";
    reportBody.insertBefore(wrap, p);
    wrap.appendChild(p);
    const items = Array.from(list.children);
    if (items.length <= 4) { wrap.appendChild(list); return; }
    const head = list.cloneNode(false) as Element;
    items.slice(0, 2).forEach((li) => head.appendChild(li));
    head.classList.add("rp-list-head");
    list.classList.add("rp-list-rest");
    if (list.tagName === "OL") list.setAttribute("start", String((Number(list.getAttribute("start")) || 1) + 2));
    wrap.appendChild(head);
  });

  const SHORT_NOTE = 300;
  const isWhole = (n: Element | null) => !!n && n.nodeType === 1 && (n.tagName === "FIGURE"
    || (n.classList.contains("rp-keep") && !n.classList.contains("rp-keep-long"))
    || (isTableBlock(n) && !isLongTable(tableOf(n))));
  Array.from(reportBody.children).forEach((h) => {
    if (!/^H[2-4]$/.test(h.tagName) || h.parentNode !== reportBody) return;
    let next = elementAfter(h);
    if (!next || /^H[1-4]$/.test(next.tagName) || next.classList.contains("rp-page-break")) return;
    const wrap = doc.createElement("div");
    wrap.className = "rp-keep-head";
    const breakBefore = h.classList.contains("rp-h2-break");
    h.classList.remove("rp-h2-break");
    if (isTableBlock(next) && isLongTable(tableOf(next))) {
      const keep = doc.createElement("div");
      keep.className = "rp-keep rp-keep-long";
      reportBody.insertBefore(keep, next);
      keep.appendChild(next);
      next = keep;
    }
    if (next.classList.contains("rp-keep-long")) {
      if (breakBefore) next.classList.add("rp-h2-break");
      next.insertBefore(h, next.firstChild);
      return;
    }
    if (breakBefore) wrap.classList.add("rp-h2-break");
    reportBody.insertBefore(wrap, h);
    wrap.appendChild(h);
    wrap.appendChild(next);
    const after = elementAfter(wrap);
    if (next.tagName === "P" && (next.textContent || "").trim().length < SHORT_NOTE && isWhole(after)) wrap.appendChild(after!);
  });
}
