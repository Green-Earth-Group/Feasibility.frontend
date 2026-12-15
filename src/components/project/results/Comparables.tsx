"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fragment, useState, type ReactNode } from "react";
import type { AnalysisDoc, ProjectData } from "../data";
import { LINK_HOSTS } from "@/lib/report/render";
import { list, num, obj, roundLikeReport } from "../format";

/**
 * "Similar Projects" results (static/js/project_detail_comparables_result.js buildHTML, the Species modal hooks
 * shortlistBadge / alsoPlantedHTML, and the admin actions). The original builds escaped HTML strings; here every
 * registry string is a React text node, so nothing is injected as HTML. Markup and class names are the original's
 * (their CSS is in public/static/css/project.css).
 */

const STATUS_LABELS: Record<string, string> = {
  human_verified: "verified by our team",
  registry_record: "registry record",
  auto_verified: "extracted from registry documents, automatically verified",
  computed: "computed from the values shown",
};
const STATUS_SHORT: Record<string, string> = { human_verified: "verified", registry_record: "registry", auto_verified: "auto-verified", computed: "computed" };
const OUTCOME_LEAD: Record<string, string> = {
  ok: "Registered projects in landscapes like this site, and what their registry documents report.",
  thin: "Few of these projects report data on any one topic yet, so treat every figure below as indicative.",
  no_comparables: "No registered project in our registry index is similar enough to this site to compare with.",
  registry_unavailable: "The registry index could not be read, so no comparison was made.",
};
const MATCH_LABELS: Record<string, string> = { full_landscape: "Full landscape", climate_ecology_only: "Climate and ecology only", index_fallback: "Ecoregion and biome" };
const MATCH_HELP: Record<string, string> = {
  full_landscape: "Compared on climate, ecology, soil, terrain and land cover.",
  climate_ecology_only: "Only a point or a coarse location is known for this project, so it was compared on climate and ecology only.",
  index_fallback: "Landscape features were unavailable, so it was matched on ecoregion and biome, then country and distance.",
};
const SELECTED_LABELS: Record<string, string> = {
  related_fill: "Added because few primary matches passed",
  same_country_quota: "Added for the same-country quota",
  self_match: "Possibly this project itself",
};
const CATEGORY_LABELS: Record<string, string> = {
  ARR: "ARR (afforestation and reforestation)", AGROFORESTRY: "agroforestry", REDD: "REDD+", IFM: "improved forest management",
  WETLAND_BLUE: "wetland and blue carbon", GRASSLAND: "grassland", ALM_SOIL: "agricultural land (soil)",
};
const CATEGORY_SHORT: Record<string, string> = { ARR: "ARR", AGROFORESTRY: "Agroforestry", REDD: "REDD+", IFM: "IFM", WETLAND_BLUE: "Wetland", GRASSLAND: "Grassland", ALM_SOIL: "Agri. soil" };
const STRENGTH_LABELS: Record<string, string> = { none: "No data", thin: "Thin", moderate: "Moderate", good: "Good" };
const BLOCK_LABELS: Record<string, string> = { species: "Species", planting: "Planting", community: "Community", outcomes: "Outcomes", carbon: "Carbon", biomass: "Biomass" };
const SIGNAL_KINDS: [string, string, string][] = [
  ["working", "What appears to work", "+"],
  ["not_working", "What does not appear to work", "−"],
  ["risk", "Risks reported", "!"],
  ["practice", "Common practice", "•"],
];
const CARBON_STATE_LABELS: Record<string, string> = {
  compared: "Issuance compared with the projection", no_issuance: "No credits issued after the expected lag", not_due: "Issuance not due yet",
  not_comparable: "Cannot be compared", no_projection: "No projection stated",
};
const CARBON_STATE_SHORT: Record<string, string> = { compared: "Compared", no_issuance: "No issuance", not_due: "Not due yet", not_comparable: "Not comparable", no_projection: "No projection" };
const CARBON_REASON_LABELS: Record<string, string> = {
  buffer_basis_unknown: "credits issued on a basis not stated",
  issuance_records_incomplete: "issuance records incomplete",
  issuance_completeness_unknown: "issuance records not confirmed complete for this registry",
  no_projection_series: "projection not given by year",
};
const BAND_LABELS: Record<string, string> = { delivering: "Delivering", partly_delivering: "Partly delivering", under_delivering: "Under-delivering" };
const BAND_TONE: Record<string, string> = { delivering: "good", partly_delivering: "warn", under_delivering: "bad" };
const SUPPRESSED_LABELS: Record<string, string> = {
  too_few_years: "Not compared with credits issued so far: the app projection is shorter than the issuance window.",
  thin_registry: "Not compared with credits issued so far: fewer than 2 similar projects have issuance per hectare.",
};
const STAGE_LABELS: Record<string, string> = { actual: "reported to date", planned: "planned", mixed: "reported and planned", none: "no values" };
const KIND_LABELS: Record<string, string> = { facts: "project facts", ecology: "species and planting", impact: "community and benefits", outcome: "monitoring outcomes" };
const RECIPIENT_LABELS: Record<string, string> = { communities: "Communities", farmers: "Farmers", households: "Households", other: "Other" };
const PAYMENT_BASIS_LABELS: Record<string, string> = { per_tree: "per tree", per_ha: "per hectare", per_credit: "per credit", other: "other basis" };
const SHORTLIST_STATUS: Record<string, [string, string]> = {
  found: ["found", "In similar projects"],
  not_found: ["not-found", "Not listed"],
  no_evidence: ["no-evidence", "No evidence"],
};
const SITE_SUMMARY_FIELDS: [string, string, string][] = [
  ["biome", "Biome", "text"], ["ecoregion", "Ecoregion", "text"], ["realm", "Realm", "text"],
  ["map_mm", "Rainfall", "mm/yr"], ["mat_c", "Temperature", "°C"], ["aridity_class", "Aridity", "text"],
  ["elevation_mean_m", "Elevation", "m"], ["soc_stock_t_ha", "Soil organic carbon", "t/ha"],
  ["texture_class", "Soil texture", "text"], ["land_cover_dominant", "Land cover", "text"],
  ["treecover2000_mean_pct", "Tree cover (2000)", "%"],
];
const SPECIES_ROWS_VISIBLE = 15;
const VIS_ON = "This client can see Similar Projects and Annex A of the report.";
const VIS_OFF = "This client does not see Similar Projects or Annex A of the report.";

/* ── Pure helpers (the original's, returning text instead of escaped HTML) ── */

/** A registry link, or null. https only, an allowed host, no credentials, no port. */
export function safeUrl(u: unknown): string | null {
  if (typeof u !== "string" || !u.trim()) return null;
  let url: URL;
  try {
    url = new URL(u.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password || url.port) return null;
  if (!LINK_HOSTS.includes(url.hostname)) return null;
  return url.href;
}

/** The server-computed view for the doc, or null (never a stale one). */
export function viewOf(d: AnalysisDoc | null | undefined): Record<string, any> | null {
  const v = d?.comparables_view;
  if (!v || typeof v !== "object") return null;
  const computedAt = d?.result?.computed_at;
  if (v.computed_for && computedAt && v.computed_for !== computedAt) return null;
  return v;
}

function fmtNum(x: unknown, dp = 0): string {
  const n = num(x);
  if (n == null) return "—";
  return roundLikeReport(n, dp).toLocaleString("en", { maximumFractionDigits: dp });
}
const fmtPct01 = (x: unknown) => {
  const n = num(x);
  return n == null ? "—" : `${fmtNum(n * 100)}%`;
};
const plural = (n: unknown, one: string, many?: string) => `${fmtNum(n)} ${n === 1 ? one : many || `${one}s`}`;
const humanise = (s: unknown) => String(s == null ? "" : s).replace(/_/g, " ");
const categoryLabel = (code: any) => CATEGORY_LABELS[code] || code || "—";
const withUnit = (value: string, unit?: string) => (!unit ? value : unit === "%" ? `${value}%` : `${value} ${unit}`);
function categoriesLabel(codes: unknown) {
  const xs = list<string>(codes);
  return xs.length ? xs.map(categoryLabel).join(", ") : "—";
}
function fmtDate(str: unknown): string {
  if (!str) return "—";
  const d = new Date(String(str));
  if (isNaN(d.getTime())) return String(str);
  return d.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
}

const Muted = ({ children }: { children: ReactNode }) => <span className="cmp-muted">{children}</span>;
const Sub = ({ children, className }: { children: ReactNode; className?: string }) => <span className={className ? `cmp-sub ${className}` : "cmp-sub"}>{children}</span>;
const join = (xs: ReactNode[], sep: ReactNode) => xs.map((x, i) => <Fragment key={i}>{i > 0 && sep}{x}</Fragment>);

type StatOpts = { unit?: string; noun?: string; scale?: number; dp?: number; compact?: boolean };
/** A Stat ({n, median, min, max}). The server sets the median only from 3 values and the range only from 2. */
function FmtStat({ st, o = {} }: { st: unknown; o?: StatOpts }) {
  const s = obj(st);
  const n = num(s.n) || 0;
  const noun = o.noun || "value";
  const scale = o.scale || 1;
  const f = (x: unknown) => fmtNum(num(x) == null ? null : num(x)! * scale, o.dp);
  const hasRange = num(s.min) != null && num(s.max) != null;
  const range = hasRange ? withUnit(`${f(s.min)}–${f(s.max)}`, o.unit) : "";
  if (!n) return o.compact ? <Muted>—</Muted> : <Muted>none reported</Muted>;
  if (num(s.median) == null && !hasRange) return <Muted>{plural(n, noun)} only</Muted>;
  if (o.compact) {
    const head = num(s.median) != null ? withUnit(f(s.median), o.unit) : range;
    const sub = num(s.median) != null && hasRange ? `${plural(n, noun)} · ${range}` : plural(n, noun);
    return <>{head}<Sub>{sub}</Sub></>;
  }
  if (num(s.median) != null) return <>median {withUnit(f(s.median), o.unit)} <Muted>({plural(n, noun)}{hasRange ? `, range ${range}` : ""})</Muted></>;
  return <>{range} <Muted>({plural(n, noun)})</Muted></>;
}
const stat = (st: unknown, o?: StatOpts) => <FmtStat st={st} o={o} />;

function countItems(items: unknown, render?: (v: any) => ReactNode): ReactNode {
  const xs = list<any>(items);
  if (!xs.length) return <Muted>none reported</Muted>;
  return join(xs.map((it) => <>{render ? render(it.value) : humanise(it.value)} <Muted>({fmtNum(it.n_projects)})</Muted></>), ", ");
}

const Chip = ({ tone, title, children }: { tone?: string; title?: string; children: ReactNode }) => (
  <span className={`cmp-chip cmp-chip--${tone || "muted"}`} title={title || undefined}>{children}</span>
);
const Tag = ({ tone, title, children }: { tone?: string; title?: string; children: ReactNode }) => (
  <span className={`cmp-tag cmp-tag--${tone || "muted"}`} title={title}>{children}</span>
);
function StatusTag({ status }: { status: string }) {
  if (!status || !STATUS_SHORT[status]) return null;
  return <span className={`cmp-status cmp-status--${status}`} title={STATUS_LABELS[status]}>{STATUS_SHORT[status]}</span>;
}

const Sec = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section className="modal-section cmp-section" aria-labelledby={`cmp-h-${id}`}>
    <h3 className="modal-section-title cmp-h" id={`cmp-h-${id}`}>{title}</h3>
    {children}
  </section>
);

type Header = { label: string; num?: boolean };
/** The first cell is a row header. Scrolls sideways on narrow screens. */
function CmpTable({ caption, headers, rows }: { caption: string; headers: Header[]; rows: ReactNode[][] }) {
  if (!rows.length) return null;
  return (
    <div className="cmp-table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table className="modal-table cmp-table">
        <caption>{caption}</caption>
        <thead><tr>{headers.map((h, i) => <th key={i} scope="col" className={h.num ? "cmp-num" : undefined}>{h.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, j) => (
            <tr key={j}>{r.map((c, i) => (i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i} className={headers[i]?.num ? "cmp-num" : undefined}>{c}</td>))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Tile = { label: string; value: ReactNode; sub?: ReactNode };
const StatGrid = ({ tiles }: { tiles: Tile[] }) => (
  <div className="cmp-stat-grid">
    {tiles.map((t, i) => (
      <div key={i} className="result-stat cmp-stat">
        <div className="result-stat-label">{t.label}</div>
        <div className="cmp-stat-value">{t.value}</div>
        {t.sub ? <div className="result-stat-sub">{t.sub}</div> : null}
      </div>
    ))}
  </div>
);

function messagesFor(r: Record<string, any>, block: string): ReactNode {
  const ms = list<any>(r.messages).filter((m) => m && m.block === block);
  if (!ms.length) return null;
  return <div className="cmp-msgs">{ms.map((m, i) => <p key={i} className="cmp-note">{m.text}</p>)}</div>;
}
const blockOk = (b: any) => b && (b.state === "ok" || b.state === "thin");
function nameIndex(r: Record<string, any>) {
  const idx: Record<string, string> = {};
  list<any>(r.comparables).forEach((c) => { if (c && c.project_key) idx[c.project_key] = c.name; });
  return idx;
}
function ProjectLink({ name, url }: { name: unknown; url: unknown }) {
  const safe = safeUrl(url);
  const label = String(name || "—");
  if (!safe) return <>{label}</>;
  return <a className="cmp-link" href={safe} target="_blank" rel="noopener noreferrer">{label}<span className="cmp-sr"> (opens the registry page in a new tab)</span></a>;
}
const CategoryShort = ({ code }: { code: any }) => <span title={CATEGORY_LABELS[code] || code || ""}>{CATEGORY_SHORT[code] || code || "—"}</span>;

/** The project counts the server disclosed (signals.disclosure), never recounted from the rows. */
export function disclosedCounts(r: Record<string, any>) {
  const d = obj(r.disclosure);
  return {
    listed: num(d.n_listed) != null ? num(d.n_listed)! : list(r.comparables).length,
    inAggregates: num(d.n_in_aggregates) || 0,
    sameCountry: num(d.n_same_country),
    sameRealm: num(d.n_same_realm) || 0,
    iso: (r.query && r.query.site_country_iso3) || "",
  };
}

/* ── Panel sections ── */

type Fetcher = typeof fetch;
function errorText(json: any, fallback: string) {
  const det = json && json.detail;
  return (det && det.message) || (typeof det === "string" ? det : null) || (json && json.msg) || fallback;
}

function AdminSection({ project, fetcher }: { project: ProjectData; fetcher?: Fetcher }) {
  const [on, setOn] = useState(project.comparables_client_visible === true);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const doFetch = fetcher ?? ((...a: Parameters<Fetcher>) => fetch(...a));
  const headers = { "Content-Type": "application/json" }; // signed in by the httpOnly cookie (FET-34)

  async function toggle() {
    const turnOn = !on;
    const note = window.prompt(
      (turnOn ? "Show Similar Projects to this client." : "Hide Similar Projects from this client.") +
        "\n\nThe client's stored report PDF is re-rendered automatically." +
        "\n\nNote for the change history (10 to 500 characters):",
      "",
    );
    if (note == null) return;
    const text = note.trim();
    if (text.length < 10 || text.length > 500) { setStatus("Not changed: the note must be 10 to 500 characters."); return; }
    let confirmTerms = false;
    if (turnOn) {
      confirmTerms = window.confirm("Confirm that showing named registry projects, and figures taken from their " +
        "registry documents, to this client is allowed under the registries' terms of use.");
      if (!confirmTerms) { setStatus("Not changed: the registries' terms of use were not confirmed."); return; }
    }
    setBusy(true);
    setStatus("Saving…");
    try {
      const res = await doFetch(`/api/admin/comparables/visibility/projects/${encodeURIComponent(project._id)}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ visible: turnOn, note: text, confirm_registry_terms: confirmTerms }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(errorText(json, "The change could not be saved."));
      project.comparables_client_visible = turnOn;
      setOn(turnOn);
      const republishError = json?.data?.republish_error;
      setStatus(republishError ? String(republishError) : "Saved. The client's report PDF is being re-rendered.");
    } catch (err) {
      setStatus((err as Error).message || "The change could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function rerun() {
    if (!window.confirm("Re-run the similar-projects analysis? When it finishes, Annex A is rebuilt. " +
      "The client report is not regenerated and no email is sent.")) return;
    setBusy(true);
    setStatus("Queuing…");
    try {
      const res = await doFetch("/api/analysis/add-comparables", { method: "POST", headers, body: JSON.stringify({ project_id: project._id, rerun: true }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(errorText(json, "The analysis could not be queued."));
      setStatus("Queued. This page reloads to follow its progress.");
      setTimeout(() => location.reload(), 1500);
    } catch (err) {
      setStatus((err as Error).message || "The analysis could not be queued.");
      setBusy(false);
    }
  }

  return (
    <div className="cmp-admin" role="region" aria-label="Admin preview">
      <div className="cmp-admin-main">
        <p className="cmp-admin-text">
          <strong>Admin preview.</strong> <span data-cmp-vis-text="">{on ? VIS_ON : VIS_OFF}</span>
        </p>
        <div className="cmp-admin-actions">
          <button type="button" className="cmp-toggle" aria-pressed={on ? "true" : "false"} disabled={busy} onClick={toggle}>
            <span className="cmp-toggle-track" aria-hidden="true"><span className="cmp-toggle-knob" /></span>
            Show to this client
          </button>
          <button type="button" className="cmp-linkbtn" disabled={busy} onClick={rerun}>Re-run analysis</button>
        </div>
      </div>
      <p className="cmp-admin-hint">Changing this re-renders the client&apos;s stored report PDF automatically.
        Turning it on asks you to confirm the registries&apos; terms of use.</p>
      <p className="cmp-admin-status" role="status" aria-live="polite">{status}</p>
    </div>
  );
}

function OutcomeSection({ r }: { r: Record<string, any> }) {
  const tone = r.outcome === "ok" ? "good" : r.outcome === "thin" ? "warn" : "muted";
  const label = ({ ok: "Evidence found", thin: "Thin evidence", no_comparables: "No similar projects", registry_unavailable: "Registry unavailable" } as Record<string, string>)[r.outcome] || humanise(r.outcome);
  return (
    <>
      <div className="cmp-lead">
        <Chip tone={tone}>{label}</Chip>
        <p>{OUTCOME_LEAD[r.outcome] || ""}</p>
      </div>
      {messagesFor(r, "comparables")}
    </>
  );
}

function HowSection({ r }: { r: Record<string, any> }) {
  const q = obj(r.query);
  const cats = obj(q.categories);
  const g = obj(r.site?.geometry);
  const th = obj(q.thresholds);
  const snap = obj(r.registry_snapshot);
  const lines: ReactNode[] = [];
  lines.push(
    <li><strong>Project types compared:</strong> {categoriesLabel(cats.primary)}{list(cats.related).length ? `; related: ${categoriesLabel(cats.related)}` : ""}
      {cats.ambiguous ? <> <Muted>(this project type maps to more than one registry category)</Muted></> : null}
      {cats.inferred ? <> <Muted>(inferred: the project type has no direct registry category)</Muted></> : null}.</li>,
  );
  if (r.method === "index_fallback") {
    lines.push(<li><strong>Method:</strong> {MATCH_HELP.index_fallback}</li>);
  } else {
    lines.push(
      <li><strong>Method:</strong> landscape similarity over climate, ecology, soil, terrain and land cover, from the same Earth Engine datasets for this
        site and every registered project. A project is listed when its similarity is at least {fmtPct01(th.min_similarity)} ({fmtPct01(th.climate_only_min_similarity)} when only
        climate and ecology could be compared). Distance is not a filter.</li>,
    );
  }
  if (num(snap.candidates_primary) != null) {
    lines.push(<li><strong>Compared with:</strong> {plural(snap.candidates_primary, "registered project")} of the primary type{num(snap.candidates_related) ? ` and ${plural(snap.candidates_related, "related project")}` : ""}.</li>);
  }
  if (num(g.n_polygons) != null) {
    const parts = num(g.n_polygons)! > 1
      ? <>{fmtNum(g.n_polygons)} polygons in the boundary file, merged into one site of {fmtNum(g.area_ha_dissolved)} ha <Muted>(the parts add up to {fmtNum(g.area_ha_parts_sum)} ha; the largest is {fmtNum(g.area_ha_largest)} ha)</Muted></>
      : <>one polygon of {fmtNum(g.area_ha_dissolved)} ha</>;
    lines.push(<li><strong>Site:</strong> {parts}.</li>);
  }
  const blocks = obj(r.aggregates);
  const chips = Object.keys(BLOCK_LABELS).map((k) => {
    const b = obj(blocks[k]);
    if (!b.state) return null;
    if (b.state === "not_applicable") return <Chip key={k} tone="muted">{BLOCK_LABELS[k]}: not applicable</Chip>;
    const st = b.strength || "none";
    const tone = st === "good" ? "good" : st === "moderate" ? "info" : st === "thin" ? "warn" : "muted";
    return (
      <Chip key={k} tone={tone} title={`${BLOCK_LABELS[k]}: projects with data out of the projects considered`}>
        {BLOCK_LABELS[k]}: {STRENGTH_LABELS[st] || st} · {fmtNum(b.n_projects_with_data || 0)} of {fmtNum(b.n_projects_considered || 0)}
      </Chip>
    );
  }).filter(Boolean);
  return (
    <Sec id="how" title="How this site was compared">
      <ul className="cmp-list">{lines.map((l, i) => <Fragment key={i}>{l}</Fragment>)}</ul>
      {messagesFor(r, "landscape")}
      {chips.length > 0 && (
        <>
          <div className="cmp-chips" aria-label="Evidence strength by topic">{chips}</div>
          <p className="cmp-muted cmp-small">Evidence strength counts the projects with data: thin is 1–2, moderate 3–5, good 6 or more.</p>
        </>
      )}
    </Sec>
  );
}

function SignalsSection({ r }: { r: Record<string, any> }) {
  const sig = list<any>(r.signals);
  const groups = SIGNAL_KINDS.map(([kind, title, mark]) => {
    const xs = sig.filter((s) => s && s.kind === kind);
    if (!xs.length) return null;
    return (
      <div key={kind} className={`cmp-signal-group cmp-signal-group--${kind}`}>
        <h4 className="cmp-subhead"><span className="cmp-signal-mark" aria-hidden="true">{mark}</span>{title}</h4>
        <ul className="cmp-signal-list">
          {xs.map((s, i) => (
            <li key={i}><span className="cmp-kn" title="projects with this finding, of the projects with data">{fmtNum(s.k)} of {fmtNum(s.n)}</span> <span>{s.text}</span></li>
          ))}
        </ul>
      </div>
    );
  }).filter(Boolean);
  const body = groups.length ? groups : messagesFor(r, "signals") || <p className="cmp-note">No pattern is reported by at least 2 of these projects yet.</p>;
  return (
    <Sec id="signals" title="What appears to work, and what does not">
      {body}
      <p className="cmp-muted cmp-small">Each line counts projects (&quot;k of n&quot;); it describes what these projects report, not a prediction for this site.</p>
    </Sec>
  );
}

function ComparableFlags({ c }: { c: Record<string, any> }) {
  const out: ReactNode[] = [];
  if (c.possible_same_project) out.push(<Tag tone="warn">Possibly this project; not counted</Tag>);
  if (c.duplicate_of) out.push(<Tag tone="warn">Listed twice in the registry; not counted</Tag>);
  if (c.category_match === "related") out.push(<Tag tone="info">Related type: {categoryLabel(c.nb_category)}</Tag>);
  if (c.match_basis && c.match_basis !== "full_landscape") {
    out.push(<Tag tone="info" title={MATCH_HELP[c.match_basis] || ""}>Compared on {String(MATCH_LABELS[c.match_basis] || c.match_basis).toLowerCase()}</Tag>);
  }
  if (c.selected_by && SELECTED_LABELS[c.selected_by] && c.selected_by !== "self_match") out.push(<Tag tone="muted">{SELECTED_LABELS[c.selected_by]}</Tag>);
  if (c.grouped_or_programmatic) out.push(<Tag tone="muted">Grouped or programme project</Tag>);
  if (c.place_basis === "registry_point") out.push(<Tag tone="muted">Location from a registry point</Tag>);
  if (!c.dossier) out.push(<Tag tone="muted">Details not read yet</Tag>);
  return <>{join(out, " ")}</>;
}

function ProjectsSection({ r }: { r: Record<string, any> }) {
  const comps = list<any>(r.comparables);
  if (r.outcome === "no_comparables") {
    const near = list<any>(r.closest);
    if (!near.length) return null;
    const rows = near.map((c) => [
      <><ProjectLink name={c.name} url={c.public_url} />{list(c.reasons).length ? <Sub>{list(c.reasons).join("; ")}</Sub> : null}</>,
      <CategoryShort key="t" code={c.nb_category} />,
      c.country_iso3 || "—",
      c.similarity != null ? fmtPct01(c.similarity) : "—",
      c.distance_km != null ? `${fmtNum(c.distance_km)} km` : "—",
    ]);
    return (
      <Sec id="closest" title="Closest registered projects (weak matches)">
        <p className="cmp-note">These are below the similarity threshold. They are listed for context only and are not used anywhere else.</p>
        <CmpTable caption="Closest registered projects, below the similarity threshold"
          headers={[{ label: "Project and why it is close" }, { label: "Type" }, { label: "Country" }, { label: "Similarity", num: true }, { label: "Distance", num: true }]} rows={rows} />
      </Sec>
    );
  }
  if (!comps.length) return null;
  const rows = comps.map((c) => {
    const sim = c.similarity != null
      ? fmtPct01(c.similarity)
      : <span className="cmp-muted" title="Index score: ecoregion, biome, country and distance">index{c.fallback_score != null ? ` ${fmtNum(c.fallback_score, 2)}` : ""}</span>;
    const reg = [c.registry, c.registry_id].filter(Boolean).join(" ");
    const why = list(c.reasons).join("; ");
    return [
      <>
        <span className="cmp-rank">{fmtNum(c.rank)}</span> <ProjectLink name={c.name} url={c.public_url} />{" "}
        {reg ? <Sub>{reg}{c.status_norm ? ` · ${humanise(c.status_norm)}` : ""}</Sub> : null}{" "}
        {why ? <Sub className="cmp-why">{why}</Sub> : null}{" "}
        <div className="cmp-tags"><ComparableFlags c={c} /></div>
      </>,
      <CategoryShort key="t" code={c.nb_category} />,
      <>{c.country_iso3 || "—"}{c.same_country ? <Sub>same</Sub> : null}</>,
      sim,
      c.distance_km != null ? `${fmtNum(c.distance_km)} km` : "—",
    ];
  });
  const n = disclosedCounts(r);
  return (
    <Sec id="projects" title="Similar registered projects">
      <CmpTable caption="Similar registered projects, most similar first"
        headers={[{ label: "Project and why it is similar" }, { label: "Type" }, { label: "Country" }, { label: "Similarity", num: true }, { label: "Distance", num: true }]} rows={rows} />
      <p className="cmp-muted cmp-small">{plural(n.listed, "project")} listed ({fmtNum(n.sameCountry || 0)} in {n.iso ? n.iso : "the same country"}, {fmtNum(n.sameRealm)} in the same realm);{" "}
        {fmtNum(n.inAggregates)} counted in the summaries below. Project names link to the public registry page.</p>
    </Sec>
  );
}

function LandscapeSection({ r }: { r: Record<string, any> }) {
  const s = obj(r.site?.summary);
  const tiles: Tile[] = SITE_SUMMARY_FIELDS.filter(([k]) => s[k] != null && s[k] !== "").map(([k, label, unit]) => ({
    label,
    value: unit === "text" ? humanise(s[k]) : withUnit(fmtNum(s[k], unit === "°C" ? 1 : 0), unit),
  }));
  const row = (name: ReactNode, ls: Record<string, any>): ReactNode[] => [
    name,
    ls.map_mm != null ? `${fmtNum(ls.map_mm)} mm` : "—",
    ls.mat_c != null ? `${fmtNum(ls.mat_c, 1)} °C` : "—",
    ls.aridity_class ? humanise(ls.aridity_class) : "—",
    ls.elevation_mean_m != null ? `${fmtNum(ls.elevation_mean_m)} m` : "—",
    ls.land_cover_dominant ? humanise(ls.land_cover_dominant) : "—",
  ];
  const comps = list<any>(r.comparables).filter((c) => c && c.landscape_summary);
  const rows = comps.map((c) => row(c.name, obj(c.landscape_summary)));
  if (!tiles.length && !rows.length) return null;
  if (rows.length && tiles.length) rows.unshift(row(<strong>This site</strong>, s));
  return (
    <Sec id="landscape" title="Landscape context">
      {tiles.length > 0 && <><h4 className="cmp-subhead">This site</h4><StatGrid tiles={tiles} /></>}
      {rows.length > 0 && (
        <>
          <h4 className="cmp-subhead">This site and the similar projects</h4>
          <CmpTable caption="Landscape of this site and of each similar project"
            headers={[{ label: "Project" }, { label: "Rainfall", num: true }, { label: "Temperature", num: true }, { label: "Aridity" }, { label: "Elevation", num: true }, { label: "Land cover" }]} rows={rows} />
        </>
      )}
    </Sec>
  );
}

function speciesBasisText(r: Record<string, any>, sp: Record<string, any>) {
  const q = obj(r.query);
  const cats = obj(q.categories);
  const where = sp.basis === "same_country"
    ? `projects in the same country${q.site_country_iso3 ? ` (${q.site_country_iso3})` : ""}`
    : `projects in the same biogeographic realm${q.site_realm ? ` (${q.site_realm})` : ""}`;
  const which = sp.basis_categories === "primary_and_related" ? `${categoriesLabel(cats.primary)} and ${categoriesLabel(cats.related)}` : `${categoriesLabel(cats.primary)} only`;
  return `Counted over ${where}; ${which}.`;
}

function SpeciesPerProject({ r, sp }: { r: Record<string, any>; sp: Record<string, any> }) {
  const counted = new Set(list(sp.project_keys));
  const rows = list<any>(r.comparables).filter((c) => c && c.dossier && list(c.dossier.species_mix).length);
  if (!rows.length) return null;
  return (
    <details className="cmp-details">
      <summary>Species lists per project</summary>
      <ul className="cmp-list">
        {rows.map((c, i) => (
          <li key={i}>
            <strong>{c.name}</strong>{counted.has(c.project_key) ? null : <> <Muted>(not counted above)</Muted></>}:{" "}
            {join(list<any>(c.dossier.species_mix).map((s) => <><em className="cmp-binomial">{s.species_name}</em>{s.fact_current === false ? <Muted> (no longer in the current facts)</Muted> : null}</>), ", ")}
          </li>
        ))}
      </ul>
    </details>
  );
}

function SpeciesSection({ r }: { r: Record<string, any> }) {
  const sp = obj(r.aggregates?.species);
  if (sp.state === "not_applicable") {
    return <Sec id="species" title="Species used in similar projects">{messagesFor(r, "species") || <p className="cmp-note">Species are not compared for this project type.</p>}</Sec>;
  }
  const M = num(sp.lists_with_species) || 0;
  const items = list<any>(sp.items).filter((it) => it && it.shown);
  const hiddenCount = list(sp.items).length - items.length;
  const iso = obj(r.query).site_country_iso3;
  const row = (it: any): ReactNode[] => {
    const fns = Object.entries(obj(it.functions)).sort((a, b) => (b[1] || 0) - (a[1] || 0)).slice(0, 3).map(([k]) => humanise(k)).join(", ");
    const subs: string[] = [];
    if (num(it.n_projects_same_country)) subs.push(`${fmtNum(it.n_projects_same_country)} in ${iso || "the same country"}`);
    if (sp.basis_categories === "primary" && num(it.n_projects_related)) subs.push(`also ${plural(it.n_projects_related, "related project")}`);
    return [
      <><em className="cmp-binomial">{it.species_name}</em>{it.family ? <Sub>{it.family}</Sub> : null}</>,
      <>{fmtNum(it.n_projects)} of {fmtNum(M)}{subs.length ? <Sub>{subs.join("; ")}</Sub> : null}</>,
      stat(it.survival_pct, { unit: "%", noun: "value", compact: true }),
      stat(it.share_pct, { unit: "%", noun: "value", compact: true }),
      fns || "—",
      <StatusTag key="s" status={it.best_status} />,
    ];
  };
  const headers: Header[] = [{ label: "Species" }, { label: "Projects", num: true }, { label: "Survival" }, { label: "Share of mix" }, { label: "Uses" }, { label: "Evidence" }];
  const first = items.slice(0, SPECIES_ROWS_VISIBLE).map(row);
  const rest = items.slice(SPECIES_ROWS_VISIBLE).map(row);
  const header = (
    <>
      <p className="cmp-note">{speciesBasisText(r, sp)} {plural(M, "project")} {M === 1 ? "lists" : "list"} species ({fmtNum(sp.lists_read || 0)} read{num(sp.lists_not_read) ? `, ${fmtNum(sp.lists_not_read)} not read yet` : ""}).</p>
      {messagesFor(r, "species")}
    </>
  );
  if (!items.length) {
    return (
      <Sec id="species" title="Species used in similar projects">
        {header}
        {M ? <p className="cmp-note">No species is listed by at least 2 of these projects yet.</p> : null}
        <SpeciesPerProject r={r} sp={sp} />
      </Sec>
    );
  }
  const mixUses = obj(sp.multipurpose_mixes);
  const withUses = num(mixUses.with_uses);
  const uses = Object.entries(mixUses).filter(([k]) => k.startsWith("use:"));
  const usesNote = withUses
    ? ` ${fmtNum(mixUses.multipurpose || 0)} of ${plural(withUses, "mix", "mixes")} that report uses combine at least two` +
      `${uses.length ? ` (uses: ${uses.map(([k, n]) => `${humanise(k.slice(4))} ${fmtNum(n)}`).join(", ")})` : ""}.`
    : "";
  return (
    <Sec id="species" title="Species used in similar projects">
      {header}
      <CmpTable caption={`Species listed by at least 2 similar projects (of ${M} lists)`} headers={headers} rows={first} />
      {rest.length > 0 && (
        <details className="cmp-details">
          <summary>{plural(rest.length, "more species", "more species")}</summary>
          <CmpTable caption="More species listed by at least 2 similar projects" headers={headers} rows={rest} />
        </details>
      )}
      {hiddenCount > 0 && <p className="cmp-muted cmp-small">{plural(hiddenCount, "species", "species")} listed by only one project {hiddenCount === 1 ? "is" : "are"} not shown here.</p>}
      <p className="cmp-muted cmp-small">Planting mix size: {stat(sp.mix_size, { unit: "species", noun: "list", dp: 0 })}.{usesNote}</p>
      <SpeciesPerProject r={r} sp={sp} />
    </Sec>
  );
}

function AlsoPlantedList({ v }: { v: Record<string, any> | null }) {
  const xs = list<any>(v?.also_planted);
  if (!xs.length) return null;
  return (
    <ul className="cmp-also-list">
      {xs.map((a, i) => (
        <li key={i}>
          <em className="cmp-binomial">{a.species_name}</em>{" "}
          <Muted>· {fmtNum(a.n_projects)} of {fmtNum(a.of)} similar projects{list(a.functions).length ? ` · ${list(a.functions).map(humanise).join(", ")}` : ""}</Muted>{" "}
          {a.in_app_pool ? <Tag tone="info">In this site&apos;s species pool</Tag> : null}
        </li>
      ))}
    </ul>
  );
}

function ShortlistSection({ r, v }: { r: Record<string, any>; v: Record<string, any> | null }) {
  if (r.outcome === "no_comparables") return null;
  const rows = list<any>(v?.shortlist).map((s) => {
    const [cls, label] = SHORTLIST_STATUS[s.status] || ["no-evidence", humanise(s.status)];
    return [
      <>{s.rank != null ? <><span className="cmp-rank">{fmtNum(s.rank)}</span> </> : null}<em className="cmp-binomial">{s.species}</em></>,
      <span key="b" className={`cmp-badge cmp-badge--${cls}`}>{label}</span>,
      s.text,
    ];
  });
  const hasAlso = list(v?.also_planted).length > 0;
  if (!rows.length && !hasAlso) {
    return (
      <Sec id="shortlist" title="Your species shortlist, cross-checked">
        {messagesFor(r, "shortlist") || <p className="cmp-note">The cross-check appears once the Species Selection analysis has completed.</p>}
      </Sec>
    );
  }
  return (
    <Sec id="shortlist" title="Your species shortlist, cross-checked">
      {messagesFor(r, "shortlist")}
      <CmpTable caption="The site's species shortlist against the similar projects' species lists"
        headers={[{ label: "Shortlisted species" }, { label: "Status" }, { label: "In similar projects" }]} rows={rows} />
      {hasAlso && <><h4 className="cmp-subhead">Also planted in similar projects (not on your shortlist)</h4><AlsoPlantedList v={v} /></>}
    </Sec>
  );
}

function PlantingSection({ r }: { r: Record<string, any> }) {
  const b = obj(r.aggregates?.planting);
  if (b.state === "not_applicable") return null;
  return (
    <Sec id="planting" title="Planting models and density">
      {blockOk(b) ? (
        <>
          {b.basis_categories === "primary_and_related" && <p className="cmp-muted cmp-small">Includes related project types, because fewer than 2 primary projects report planting.</p>}
          <StatGrid tiles={[
            { label: "Planting models", value: countItems(b.models) },
            { label: "Density", value: stat(b.density_stems_ha, { unit: "stems/ha", noun: "project" }) },
            { label: "Expected survival", value: stat(b.expected_survival_pct, { unit: "%", noun: "project" }) },
            { label: "Planted vs planned area", value: stat(b.planted_vs_planned_pct, { unit: "%", noun: "project" }) },
          ]} />
          {messagesFor(r, "planting")}
        </>
      ) : messagesFor(r, "planting") || <p className="cmp-note">No planting data reported yet.</p>}
    </Sec>
  );
}

function countRow(label: string, cb: unknown): ReactNode[] {
  const c = obj(cb);
  return [label, stat(c.stat, { noun: "project", compact: true }), stat(c.per_1000_ha, { noun: "project", dp: 0, compact: true }), STAGE_LABELS[c.stage_basis] || c.stage_basis || "—"];
}

function CommunitySection({ r }: { r: Record<string, any> }) {
  const b = obj(r.aggregates?.community);
  if (!blockOk(b)) {
    return <Sec id="community" title="Community and benefit sharing">{messagesFor(r, "community") || <p className="cmp-note">No community data reported yet.</p>}</Sec>;
  }
  const shares = Object.entries(obj(b.benefit_share_pct)).map(([k, st]) => <>{RECIPIENT_LABELS[k] || k}: {stat(st, { unit: "%", noun: "project" })}</>);
  const pays = list<any>(b.payments).map((p) => {
    const basis = PAYMENT_BASIS_LABELS[p.basis] || humanise(p.basis || "other basis");
    return <>{basis.charAt(0).toUpperCase() + basis.slice(1)}{p.unit ? ` (${p.unit})` : ""}: {stat(p.stat, { noun: "value", dp: 2 })}</>;
  });
  const part = obj(b.participation);
  const griev = obj(b.grievance_mechanism);
  const ccb = obj(b.ccb);
  return (
    <Sec id="community" title="Community and benefit sharing">
      <CmpTable caption="Participants reported by similar projects" headers={[{ label: "Who" }, { label: "Per project" }, { label: "Per 1,000 ha" }, { label: "Basis" }]}
        rows={[countRow("Households", b.households), countRow("Farmers", b.farmers), countRow("Beneficiaries", b.beneficiaries), countRow("Jobs", b.jobs)]} />
      <StatGrid tiles={[
        { label: "Women participating", value: stat(b.women_pct, { unit: "%", noun: "project" }) },
        { label: "Benefit share", value: shares.length ? join(shares, <br />) : <Muted>none reported</Muted> },
        { label: "Payments", value: pays.length ? join(pays, <br />) : <Muted>none reported</Muted>, sub: pays.length ? "Currencies are not converted." : "" },
        {
          label: "Participation vs plan",
          value: num(part.pairs) ? `${fmtNum(part.on_track || 0)} on track, ${fmtNum(part.low || 0)} low` : <Muted>no plan to compare with</Muted>,
          sub: num(part.pairs) ? `${plural(part.pairs, "project")} with both figures` : "",
        },
        { label: "Grievance mechanism", value: `${fmtNum(griev.yes || 0)} yes, ${fmtNum(griev.no || 0)} no, ${fmtNum(griev.unknown || 0)} unknown` },
        { label: "CCB validation", value: `${fmtNum(ccb.validated || 0)} validated` },
      ]} />
      <ul className="cmp-list">
        <li><strong>Livelihood products:</strong> {countItems(b.livelihood_products)}</li>
        <li><strong>Land tenure:</strong> {countItems(b.land_tenure)}</li>
        <li><strong>Sustainable Development Goals:</strong> {countItems(b.sdgs, (x) => `SDG ${x}`)}</li>
      </ul>
      <p className="cmp-muted cmp-small">Numbers in brackets count projects.</p>
      {messagesFor(r, "community")}
    </Sec>
  );
}

function OutcomesSection({ r }: { r: Record<string, any> }) {
  const b = obj(r.aggregates?.outcomes);
  if (!blockOk(b)) {
    return <Sec id="outcomes" title="Survival and monitoring outcomes">{messagesFor(r, "outcomes") || <p className="cmp-note">No monitoring outcomes reported yet.</p>}</Sec>;
  }
  return (
    <Sec id="outcomes" title="Survival and monitoring outcomes">
      <StatGrid tiles={[
        { label: "Reported survival", value: stat(b.survival_pct, { unit: "%", noun: "project" }) },
        { label: "Reported mortality", value: stat(b.mortality_pct, { unit: "%", noun: "project" }) },
        { label: "Replanting reported", value: plural(b.replanting_reported || 0, "project") },
      ]} />
      <ul className="cmp-list">
        <li><strong>Disturbances:</strong> {countItems(b.disturbances)}</li>
        <li><strong>Monitoring findings:</strong> {countItems(b.finding_themes)}</li>
      </ul>
      {messagesFor(r, "outcomes")}
    </Sec>
  );
}

function AppCarbon({ v }: { v: Record<string, any> | null }) {
  const a = v?.app_carbon;
  if (!a) return null;
  const p = obj(a.projection);
  const i = obj(a.issued);
  const tiles: Tile[] = [];
  const appScope = a.growth_model === "ipcc_tier1" && !a.roots ? "above-ground biomass only, gross removals" : "gross removals";
  if (a.projection) {
    tiles.push({ label: `App model, first ${fmtNum(p.years)} years`, value: `${fmtNum(p.app_mean_tco2e_ha_yr, 1)} tCO₂e/ha/yr`, sub: appScope });
    tiles.push({ label: "Similar projects' projections", value: stat(p.registry, { unit: "tCO₂e/ha/yr", noun: "project", dp: 1 }), sub: "net credits after buffer and leakage" });
    if (num(p.ratio_to_median) != null) tiles.push({ label: "App vs median", value: `× ${fmtNum(p.ratio_to_median, 2)}` });
  }
  if (a.issued) {
    tiles.push({ label: `App model, first ${fmtNum(i.window_years)} years`, value: `${fmtNum(i.app_mean_tco2e_ha_yr, 1)} tCO₂e/ha/yr`, sub: appScope });
    tiles.push({ label: "Credits issued by similar projects", value: stat(i.registry, { unit: "tCO₂e/ha/yr", noun: "project", dp: 1 }) });
    if (num(i.ratio_to_median) != null) tiles.push({ label: "App vs median issued", value: `× ${fmtNum(i.ratio_to_median, 2)}` });
  }
  return (
    <div className="cmp-app-carbon">
      <h4 className="cmp-subhead">This site&apos;s carbon projection against similar projects</h4>
      <p className="cmp-note">{a.text}</p>
      {tiles.length > 0 && <StatGrid tiles={tiles} />}
      {!a.issued && SUPPRESSED_LABELS[a.issued_suppressed_reason] && <p className="cmp-muted cmp-small">{SUPPRESSED_LABELS[a.issued_suppressed_reason]}</p>}
    </div>
  );
}

function CarbonSection({ r, v }: { r: Record<string, any>; v: Record<string, any> | null }) {
  const b = obj(r.aggregates?.carbon);
  if (!blockOk(b)) {
    return (
      <Sec id="carbon" title="Carbon: projected and issued">
        {messagesFor(r, "carbon") || <p className="cmp-note">None of these projects states a carbon projection yet.</p>}
        <AppCarbon v={v} />
      </Sec>
    );
  }
  const states = Object.entries(obj(b.states)).filter(([, n]) => num(n));
  const reasons = Object.entries(obj(b.state_reasons)).filter(([, n]) => num(n)).map(([k, n]) => `${CARBON_REASON_LABELS[k] || humanise(k)} (${fmtNum(n)})`).join("; ");
  const bands = Object.entries(obj(b.bands)).filter(([, n]) => num(n));
  const pooled = num(b.pooled) != null
    ? <>{fmtPct01(b.pooled)} of projected credits issued, pooled{num(b.pooled_incl_overdue) != null ? <> <Muted>({fmtPct01(b.pooled_incl_overdue)} counting overdue projects as zero)</Muted></> : null}</>
    : <Muted>needs at least 3 compared projects</Muted>;
  const perProject = list<any>(r.comparables).filter((c) => c && c.dossier && c.dossier.carbon && c.in_aggregates).map((c) => {
    const cb = obj(c.dossier.carbon);
    const ph = obj(cb.per_ha);
    const ratio = obj(obj(cb.vs_outcome).latest_pdd).ratio;
    return [
      c.name,
      <><span title={CARBON_STATE_LABELS[cb.state] || ""}>{CARBON_STATE_SHORT[cb.state] || humanise(cb.state)}</span>{cb.state_reason ? <Sub>{CARBON_REASON_LABELS[cb.state_reason] || humanise(cb.state_reason)}</Sub> : null}</>,
      cb.delivery_band ? <><Chip tone={BAND_TONE[cb.delivery_band]}>{BAND_LABELS[cb.delivery_band] || cb.delivery_band}</Chip>{num(ratio) != null ? ` ${fmtPct01(ratio)}` : ""}</> : "—",
      cb.per_ha ? `${fmtNum(ph.expected_tco2e_ha_yr, 1)} / ${fmtNum(ph.issued_tco2e_ha_yr, 1)}` : "—",
      cb.exante_per_ha_yr ? fmtNum(obj(cb.exante_per_ha_yr).value, 1) : "—",
    ];
  });
  const curves = obj(b.growth_curves);
  const implausible = list<any>(b.implausible);
  const names = nameIndex(r);
  return (
    <Sec id="carbon" title="Carbon: projected and issued">
      <ul className="cmp-list">{states.map(([k, n]) => <li key={k}>{CARBON_STATE_LABELS[k] || humanise(k)}: <strong>{fmtNum(n)}</strong></li>)}</ul>
      {reasons && <p className="cmp-muted cmp-small">Cannot be compared: {reasons}.</p>}
      {bands.length > 0 && <div className="cmp-chips" aria-label="Delivery bands">{bands.map(([k, n]) => <Chip key={k} tone={BAND_TONE[k] || "muted"}>{BAND_LABELS[k] || humanise(k)}: {fmtNum(n)}</Chip>)}</div>}
      <StatGrid tiles={[
        { label: "Delivery (issued / projected)", value: stat(b.delivery_ratio, { unit: "%", noun: "project", scale: 100 }) },
        { label: "Pooled delivery", value: pooled },
        { label: "Projected per ha", value: stat(b.expected_tco2e_ha_yr, { unit: "tCO₂e/ha/yr", noun: "project", dp: 1 }) },
        { label: "Issued per ha", value: stat(b.issued_tco2e_ha_yr, { unit: "tCO₂e/ha/yr", noun: "project", dp: 1 }) },
        { label: "Stated in design documents", value: stat(b.exante_per_ha_yr, { unit: "tCO₂e/ha/yr", noun: "project", dp: 1 }) },
        { label: "Issuance lag", value: stat(b.lag_years, { unit: "years", noun: "project", dp: 1 }) },
      ]} />
      {(num(curves.n) ?? 0) >= 2 && (
        <p className="cmp-muted cmp-small">Growth curves ({fmtNum(curves.n)}): at age 10 {stat(curves.at_age_10_tco2e_ha, { unit: "tCO₂e/ha", noun: "curve", dp: 0 })}; at age 20{" "}
          {stat(curves.at_age_20_tco2e_ha, { unit: "tCO₂e/ha", noun: "curve", dp: 0 })}.</p>
      )}
      <CmpTable caption="Carbon per similar project (tCO₂e per hectare per year)"
        headers={[{ label: "Project" }, { label: "State" }, { label: "Delivery" }, { label: "Projected / issued", num: true }, { label: "Stated ex-ante", num: true }]} rows={perProject} />
      {implausible.length > 0 && (
        <p className="cmp-muted cmp-small">Left out as implausible: {implausible.map((x) =>
          `${names[x.project_key] || x.project_key}${x.measure ? ` (${humanise(x.measure)}${x.value != null ? ` ${fmtNum(x.value, 2)}` : ""})` : ""}`).join("; ")}.</p>
      )}
      {messagesFor(r, "carbon")}
      <AppCarbon v={v} />
    </Sec>
  );
}

function BiomassSection({ r }: { r: Record<string, any> }) {
  const b = obj(r.aggregates?.biomass);
  if (b.state === "not_applicable") return null;
  if (!blockOk(b)) {
    return <Sec id="biomass" title="Biomass parameters">{messagesFor(r, "biomass") || <p className="cmp-note">No biomass parameters reported yet.</p>}</Sec>;
  }
  const names = nameIndex(r);
  const sw = list<any>(b.species_wood_density).map((x) => [<em key="n" className="cmp-binomial">{x.species_name}</em>, stat(x.stat, { unit: "g/cm³", noun: "project", dp: 2, compact: true })]);
  const implausible = list<any>(b.implausible);
  return (
    <Sec id="biomass" title="Biomass parameters">
      <StatGrid tiles={[
        { label: "Wood density", value: stat(b.wood_density_g_cm3, { unit: "g/cm³", noun: "project", dp: 2 }) },
        { label: "Root-to-shoot ratio", value: stat(b.root_shoot_ratio, { noun: "project", dp: 2 }) },
        { label: "Carbon fraction", value: stat(b.carbon_fraction, { noun: "project", dp: 2 }) },
        { label: "Allometric equations", value: countItems(b.allometric_pools, (x) => String(x).toUpperCase()) },
      ]} />
      <CmpTable caption="Wood density stated for species in the species table" headers={[{ label: "Species" }, { label: "Wood density" }]} rows={sw} />
      {implausible.length > 0 && (
        <p className="cmp-muted cmp-small">Left out as implausible: {implausible.map((x) => `${names[x.project_key] || x.project_key} (${humanise(x.measure)} ${fmtNum(x.value, 2)})`).join("; ")}.</p>
      )}
      <p className="cmp-muted cmp-small">One median per project, then summarised across projects.</p>
      {messagesFor(r, "biomass")}
    </Sec>
  );
}

function EvidenceSection({ r, admin }: { r: Record<string, any>; admin: boolean }) {
  const d = obj(r.disclosure);
  const snap = obj(r.registry_snapshot);
  const byStatus = Object.entries(obj(d.values_by_status)).filter(([, n]) => num(n));
  const inReview = Object.entries(obj(d.values_in_review)).filter(([, n]) => num(n)).map(([k, n]) => `${humanise(k)} ${fmtNum(n)}`).join(", ");
  const kinds = (o: unknown) => Object.entries(obj(o)).filter(([, n]) => num(n)).map(([k, n]) => `${KIND_LABELS[k] || k}: ${plural(n, "project")}`).join("; ");
  const notRead = kinds(d.not_yet_extracted);
  const noDoc = kinds(d.no_document);
  const datasets = Object.values(obj(r.site?.features?.datasets)).filter((x: any) => x && x.attribution) as any[];
  const ee = obj(r.site?.earth_engine);
  const diag = obj(r.diagnostics);
  const timings = Object.entries(obj(diag.timings_ms));
  return (
    <section className="modal-section cmp-section" aria-labelledby="cmp-h-evidence">
      <details className="cmp-details cmp-evidence">
        <summary><h3 className="modal-section-title cmp-h cmp-h--inline" id="cmp-h-evidence">Evidence and limitations</h3></summary>
        <ul className="cmp-list">
          {byStatus.length > 0 && (
            <li><strong>Values used, by evidence:</strong>
              <ul className="cmp-list cmp-list--inner">
                {byStatus.map(([k, n]) => <li key={k}>{STATUS_SHORT[k] ? <StatusTag status={k} /> : k} {fmtNum(n)} <Muted>({STATUS_LABELS[k] || ""})</Muted></li>)}
              </ul>
            </li>
          )}
          {inReview && <li><strong>Still in review, not used:</strong> {inReview}{num(d.waiting_fields) ? `; ${plural(d.waiting_fields, "field")} waiting for review` : ""}.</li>}
          {notRead && <li><strong>Documents not read yet:</strong> {notRead}.</li>}
          {noDoc && <li><strong>No project document in the registry:</strong> {noDoc}.</li>}
          {(num(d.n_possible_same_project) || num(d.n_duplicates)) ? (
            <li><strong>Not counted:</strong> {plural(d.n_possible_same_project || 0, "possible match with this project itself", "possible matches with this project itself")},{" "}
              {plural(d.n_duplicates || 0, "duplicate listing")}.</li>
          ) : null}
          {num(d.n_degraded) ? <li><strong>Details could not be read</strong> for {plural(d.n_degraded, "project")}; they are not used.</li> : null}
          <li><strong>Registry index:</strong> read {fmtDate(snap.read_at)}{snap.latest_dossier_built_at ? `; newest project summary built ${fmtDate(snap.latest_dossier_built_at)}` : ""}.</li>
          <li><strong>Method:</strong> {r.method_version || "—"}; settings {r.config_version || "—"}; computed {fmtDate(r.computed_at)}.</li>
        </ul>
        {messagesFor(r, "evidence")}
        <p className="cmp-muted cmp-small">Figures come from registry records and from registry documents read automatically.
          They describe these projects, not this site, and no figure is a forecast.</p>
        {datasets.length > 0 && (
          <>
            <h4 className="cmp-subhead">Landscape data sources</h4>
            <ul className="cmp-list cmp-small">{datasets.map((x, i) => <li key={i}>{x.attribution}{x.licence ? <> <Muted>({x.licence})</Muted></> : null}</li>)}</ul>
          </>
        )}
        {admin && (r.site?.earth_engine || r.diagnostics) && (
          <>
            <h4 className="cmp-subhead">Admin diagnostics</h4>
            <ul className="cmp-list cmp-small">
              {(ee.eecu_s != null || ee.error_code) && <li>Earth Engine: {ee.eecu_s != null ? `${fmtNum(ee.eecu_s, 1)} EECU-s` : "not used"}{ee.error_code ? `, ${humanise(ee.error_code)}` : ""}</li>}
              {snap.db_name && <li>Registry database: {snap.db_name}; {fmtNum(snap.geofeatures_ok)} landscape records</li>}
              {timings.length > 0 && <li>Timings: {timings.map(([k, ms]) => `${humanise(k)} ${fmtNum(ms)} ms`).join(", ")}</li>}
              {list(diag.below_threshold_top).length > 0 && <li>Just below the threshold: {list<any>(diag.below_threshold_top).map((x) => `${x.name} ${fmtPct01(x.similarity)}`).join("; ")}</li>}
              {list(diag.degraded).length > 0 && <li>Details not readable: {list<any>(diag.degraded).map((x) => `${x.project_key} (${humanise(x.reason)})`).join("; ")}</li>}
            </ul>
          </>
        )}
      </details>
    </section>
  );
}

/** The View Results panel. `admin` is the server's viewer_audience === "admin" (the original's isAdmin()). */
export function ComparablesResults({ d, project, admin, fetcher }: { d: AnalysisDoc; project: ProjectData; admin: boolean; fetcher?: Fetcher }) {
  const r = obj(d?.result);
  const v = viewOf(d);
  const adminBox = admin ? <AdminSection project={project} fetcher={fetcher} /> : null;
  if (!r.outcome) return <>{adminBox}<p className="cmp-note">No result is stored for this analysis yet.</p></>;
  if (r.outcome === "registry_unavailable") {
    return <div className="cmp">{adminBox}<OutcomeSection r={r} /><EvidenceSection r={r} admin={admin} /></div>;
  }
  if (r.outcome === "no_comparables") {
    return (
      <div className="cmp">
        {adminBox}
        <OutcomeSection r={r} />
        <HowSection r={r} />
        <ProjectsSection r={r} />
        <LandscapeSection r={r} />
        <EvidenceSection r={r} admin={admin} />
      </div>
    );
  }
  return (
    <div className="cmp">
      {adminBox}
      <OutcomeSection r={r} />
      <HowSection r={r} />
      <SignalsSection r={r} />
      <ProjectsSection r={r} />
      <LandscapeSection r={r} />
      <SpeciesSection r={r} />
      <ShortlistSection r={r} v={v} />
      <PlantingSection r={r} />
      <CommunitySection r={r} />
      <OutcomesSection r={r} />
      <CarbonSection r={r} v={v} />
      <BiomassSection r={r} />
      <EvidenceSection r={r} admin={admin} />
    </div>
  );
}

/* ── Species modal hooks ── */

/** The Comparables view when the Species modal may show its annotations, else null (the original's annotationsOn()). */
export function annotationsView(project: ProjectData | null | undefined): Record<string, any> | null {
  if (!project?.comparables_visible) return null;
  const d = list<AnalysisDoc>(project.analysis).find((a) => a && a.type === "Comparables");
  if (!d || d.status !== "Completed") return null;
  const outcome = d.result?.outcome;
  if (outcome !== "ok" && outcome !== "thin") return null;
  return viewOf(d);
}

/** Badge for one shortlist row: the server's annotation for exactly this name. */
export function ShortlistBadge({ view, name }: { view: Record<string, any> | null; name: unknown }) {
  if (!view) return null;
  const row = list<any>(view.shortlist).find((s) => s && s.species === name);
  if (!row || !row.text) return null;
  const [cls] = SHORTLIST_STATUS[row.status] || ["no-evidence"];
  return <span className={`cmp-badge cmp-badge--${cls}`} title={`${row.text} (Similar Projects: registered projects in landscapes like this site)`}>{row.text}</span>;
}

/** "Also planted in similar projects" block for the Species modal. */
export function AlsoPlanted({ view }: { view: Record<string, any> | null }) {
  if (!view || !list(view.also_planted).length) return null;
  return (
    <div className="modal-section cmp-also" role="region" aria-labelledby="cmpAlsoTitle">
      <div className="modal-section-title" id="cmpAlsoTitle">Also planted in similar projects (not on your shortlist)</div>
      <AlsoPlantedList v={view} />
      <p className="cmp-muted cmp-small">From the Similar Projects analysis: species that registered projects in similar
        landscapes list in their planting mix. Counts are projects.</p>
    </div>
  );
}
