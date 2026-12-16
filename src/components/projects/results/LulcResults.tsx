"use client";

/**
 * The land use / land cover results: what covers the land in the latest year, how each type has moved over the years,
 * the change between the first and last year, and each year's breakdown. Ported from the old page's pop-up
 * (project_detail_lulc_result.js); same sections, in the same order.
 *
 * Each land-cover type keeps its own colour (public/static/css/results-lulc.css, `is-lulc-<type>`); a type with no
 * colour of its own borrows one of the shared tones, so the series stay distinct.
 */
import { useState } from "react";
import {
  DataTable,
  Note,
  ResultSection,
  Stats,
  TONES,
  Tag,
  arr,
  fixed,
  ha,
  n,
  num,
  obj,
  str,
  type ResultProps,
} from "./Primitives";

// ── Reading the document ──────────────────────────────────────────────────────────────────────────────────────

interface CoverClass {
  label: string;
  areaHa: number | null;
  pct: number | null;
}

interface Change {
  label: string;
  startHa: number | null;
  endHa: number | null;
  changeHa: number | null;
  changePct: number | null;
  gain: boolean | null;
}

function coverClasses(v: unknown): CoverClass[] {
  const out: CoverClass[] = [];
  for (const raw of arr(v)) {
    const c = obj(raw);
    const label = str(c.label);
    if (!label) continue;
    out.push({ label, areaHa: n(c.area_ha), pct: n(c.pct) });
  }
  return out;
}

function changes(v: unknown): Change[] {
  return Object.entries(obj(v))
    .map(([label, raw]) => {
      const c = obj(raw);
      const changeHa = n(c.change_ha);
      const direction = str(c.direction).toLowerCase();
      const gain = direction === "gain" ? true : direction === "loss" ? false : changeHa === null || changeHa === 0 ? null : changeHa > 0;
      return { label: label.trim() || "—", startHa: n(c.start_ha), endHa: n(c.end_ha), changeHa, changePct: n(c.change_pct), gain };
    })
    .sort((a, b) => Math.abs(b.changeHa ?? 0) - Math.abs(a.changeHa ?? 0));
}

/** A year as text ("2024"), or "" when it is not one. */
const yearText = (v: unknown): string => {
  const t = typeof v === "number" && Number.isFinite(v) ? String(v) : str(v);
  return /^\d{4}$/.test(t) ? t : "";
};

// ── Colours ───────────────────────────────────────────────────────────────────────────────────────────────────

/** The land-cover types with a colour of their own in results-lulc.css (Dynamic World and Esri class names). */
const OWN_COLOUR: Record<string, string> = {
  water: "water",
  trees: "trees",
  grass: "grass",
  "flooded vegetation": "flooded",
  crops: "crops",
  "shrub and scrub": "shrub",
  "shrub scrub": "shrub",
  shrub: "shrub",
  "built area": "built",
  built: "built",
  "bare ground": "bare",
  bare: "bare",
  "snow and ice": "snow",
  "snow ice": "snow",
  clouds: "clouds",
  rangeland: "rangeland",
};

/** A class name for each label: its own colour, or the next shared tone (in the order the labels first appear). */
function colourClasses(labels: string[]): (label: string) => string {
  const map = new Map<string, string>();
  let spare = 0;
  for (const label of labels) {
    if (map.has(label)) continue;
    const key = label
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z]+/g, " ")
      .trim();
    const own = OWN_COLOUR[key];
    map.set(label, own ? `is-lulc-${own}` : `is-${TONES[spare++ % TONES.length]}`);
  }
  return (label) => map.get(label) ?? "is-grey";
}

// ── Formats ───────────────────────────────────────────────────────────────────────────────────────────────────

const fmtPct1 = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "+19 ha" / "−23 ha"; "—" when not a number. */
function signedHa(v: number | null): string {
  if (v === null) return "—";
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v), "ha")}`;
}

/** "+3,332.6%" / "−9.8%"; "—" when not a number. */
function signedPct(v: number | null): string {
  if (v === null) return "—";
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtPct1.format(Math.abs(v))}%`;
}

// ── Local charts (the shared ones take a tone; land cover needs a colour per type) ───────────────────────────

/** One bar per land-cover type, as a share of the whole area (0–100%). */
function CoverBars({ rows, colour, dp }: { rows: CoverClass[]; colour: (label: string) => string; dp: number }) {
  return (
    <ul className="rs-barlist rs-lulc-bars">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`}>
          <span className="rs-barlist-label">
            <span className={`rs-swatch ${colour(r.label)}`} aria-hidden="true" /> {r.label}
          </span>
          <svg className="rs-barlist-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y="0" width="100" height="8" rx="2" className="rs-track" />
            <rect x="0" y="0" width={Math.max(0, Math.min(100, r.pct ?? 0))} height="8" rx="2" className={`rs-fill ${colour(r.label)}`} />
          </svg>
          <span className="rs-barlist-value">
            {fixed(r.pct, dp, "%")} <span className="rs-lulc-ha">{ha(r.areaHa)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const W = 640;
const H = 220;
const PAD = { top: 12, right: 12, bottom: 28, left: 48 };

/** Each type's share of the area (%) over the years, on a fixed 0–100% axis as the old page drew it. */
function TrendChart({ years, lines, colour }: { years: string[]; lines: { label: string; values: number[] }[]; colour: (label: string) => string }) {
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (years.length <= 1 ? iw / 2 : (i / (years.length - 1)) * iw);
  const y = (v: number) => PAD.top + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;
  const every = Math.max(1, Math.ceil(years.length / 10));
  return (
    <figure className="rs-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Share of the area under each land-cover type, year by year" className="rs-chart-svg">
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className={t === 0 ? "rs-axis-zero" : "rs-grid"} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="rs-axis">
              {t}%
            </text>
          </g>
        ))}
        {lines.map((l) => (
          <path
            key={l.label}
            d={l.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}
            className={`rs-line ${colour(l.label)}`}
          >
            <title>{l.label}</title>
          </path>
        ))}
        {years.map((year, i) =>
          i % every === 0 || i === years.length - 1 ? (
            <text key={year} x={x(i)} y={H - 8} textAnchor="middle" className="rs-axis">
              {year}
            </text>
          ) : null,
        )}
      </svg>
      <ul className="rs-legend">
        {lines.map((l) => (
          <li key={l.label}>
            <span className={`rs-swatch ${colour(l.label)}`} aria-hidden="true" />
            {l.label}
          </li>
        ))}
      </ul>
      <figcaption className="rs-unit">% of the area</figcaption>
    </figure>
  );
}

// ── The view ──────────────────────────────────────────────────────────────────────────────────────────────────

export function LulcResults({ doc }: ResultProps) {
  const result = obj(doc.result);
  const stats = obj(result.lulc_stats);
  const timeSeries = obj(result.lulc_time_series);
  const latest = coverClasses(stats.classes);
  const dominant = obj(stats.dominant_class);
  const changeRows = changes(timeSeries.change);

  const seriesMap = obj(timeSeries.series);
  const seriesYears = Object.keys(seriesMap).sort((a, b) => (Number(a) || 0) - (Number(b) || 0) || a.localeCompare(b));
  const yearClasses = new Map(seriesYears.map((y) => [y, coverClasses(obj(seriesMap[y]).classes)] as const));
  const firstYear = seriesYears[0] ?? "";
  const lastYear = seriesYears[seriesYears.length - 1] ?? "";

  const allLabels = [...latest.map((c) => c.label), ...seriesYears.flatMap((y) => (yearClasses.get(y) ?? []).map((c) => c.label))];
  const colour = colourClasses(allLabels);
  const trendLabels = [...new Set(seriesYears.flatMap((y) => (yearClasses.get(y) ?? []).map((c) => c.label)))];
  const trendLines = trendLabels.map((label) => ({
    label,
    values: seriesYears.map((y) => (yearClasses.get(y) ?? []).find((c) => c.label === label)?.pct ?? 0),
  }));

  const [picked, setPicked] = useState<string | null>(null);
  const shownYear = picked && yearClasses.has(picked) ? picked : lastYear;
  const shownClasses = yearClasses.get(shownYear);

  const year = yearText(stats.year);
  const between = firstYear && lastYear ? `, ${firstYear} to ${lastYear}` : "";

  return (
    <div className="rs-results">
      <ResultSection title={year ? `Land cover in ${year}` : "Land cover"}>
        <Stats
          items={[
            { label: "Main land cover", value: str(dominant.label, "—"), note: n(dominant.pct) !== null ? `${fixed(dominant.pct, 1, "%")} of the area` : undefined },
            { label: "Total area", value: ha(stats.total_area_ha) },
            { label: "Land-cover types", value: String(latest.length), note: "found on the site" },
          ]}
        />
        {latest.length ? <CoverBars rows={latest} colour={colour} dp={1} /> : <Note>No land-cover figures in this analysis.</Note>}
      </ResultSection>

      {seriesYears.length > 1 && (
        <ResultSection title={`How land cover has changed, ${firstYear}–${lastYear}`}>
          <TrendChart years={seriesYears} lines={trendLines} colour={colour} />
        </ResultSection>
      )}

      {changeRows.length > 0 && (
        <ResultSection title={`Change in land cover${between}`}>
          <DataTable
            caption={`Change in each land-cover type${between}`}
            rowKey={(r, i) => `${r.label}-${i}`}
            rows={changeRows}
            columns={[
              { label: "Land cover", cell: (r) => r.label },
              { label: firstYear ? `${firstYear} (ha)` : "Start (ha)", cell: (r) => ha(r.startHa), numeric: true },
              { label: lastYear ? `${lastYear} (ha)` : "End (ha)", cell: (r) => ha(r.endHa), numeric: true },
              { label: "Change (ha)", cell: (r) => signedHa(r.changeHa), numeric: true },
              { label: "Change (%)", cell: (r) => signedPct(r.changePct), numeric: true },
              {
                label: "Direction",
                cell: (r) => (r.gain === null ? "—" : r.gain ? <Tag tone="green">↑ Gain</Tag> : <Tag tone="orange">↓ Loss</Tag>),
              },
            ]}
          />
        </ResultSection>
      )}

      {seriesYears.length > 0 && (
        <ResultSection title="Land cover year by year">
          <div className="rs-lulc-years" role="group" aria-label="Choose a year">
            {seriesYears.map((y) => (
              <button key={y} type="button" className="rs-lulc-year" aria-pressed={y === shownYear} onClick={() => setPicked(y)}>
                {y}
              </button>
            ))}
          </div>
          {shownClasses && shownClasses.length ? (
            <CoverBars rows={shownClasses} colour={colour} dp={2} />
          ) : (
            <Note>No figures for {shownYear}.</Note>
          )}
        </ResultSection>
      )}
    </div>
  );
}
