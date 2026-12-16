import { useId } from "react";
import {
  type CarbonPoint,
  donutSegments,
  formatNumber,
  formatPct,
  formatTonnes,
  niceScale,
  markedYears,
} from "@/lib/dashboard";

/**
 * The dashboard's charts, drawn as SVG with no chart library. Sizes and positions are SVG attributes and colours
 * come from dashboard.css classes: the pages' CSP allows no inline style. Each chart names itself (role="img" and
 * a label), and the figures it draws are also in text beside or below it, so nothing is only in the picture.
 */

// ── Eligibility by area ───────────────────────────────────────────────────────────────────────────────────────

const R = 52;
const CIRCUMFERENCE = 2 * Math.PI * R;

export function EligibilityDonut({ eligible, notEligible, notAssessed }: { eligible: number; notEligible: number; notAssessed: number }) {
  const total = eligible + notEligible + notAssessed;
  const parts = [
    { key: "eligible", label: "Eligible", value: eligible },
    { key: "not-eligible", label: "Not eligible", value: notEligible },
    { key: "not-assessed", label: "Not assessed yet", value: notAssessed },
  ];
  const segments = donutSegments(
    parts.map((p) => p.value),
    CIRCUMFERENCE,
  );
  const share = total > 0 ? (eligible / total) * 100 : 0;

  return (
    <div className="dash-donut">
      <svg viewBox="0 0 140 140" className="dash-donut-svg" role="img" aria-label={`${formatPct(share)} of the assessed area is eligible`}>
        <circle className="dash-donut-track" cx="70" cy="70" r={R} />
        {total > 0 &&
          parts.map((p, i) =>
            segments[i].dash > 0 ? (
              <circle
                key={p.key}
                className={`dash-donut-seg is-${p.key}`}
                cx="70"
                cy="70"
                r={R}
                strokeDasharray={`${segments[i].dash} ${segments[i].gap}`}
                strokeDashoffset={segments[i].offset}
                transform="rotate(-90 70 70)"
              />
            ) : null,
          )}
        <text x="70" y="68" className="dash-donut-value" textAnchor="middle">
          {formatPct(share)}
        </text>
        <text x="70" y="88" className="dash-donut-caption" textAnchor="middle">
          eligible
        </text>
      </svg>
      <ul className="dash-legend">
        {parts.map((p) => (
          <li key={p.key}>
            <span className={`dash-swatch is-${p.key}`} aria-hidden="true" />
            <span className="dash-legend-label">{p.label}</span>
            <span className="dash-legend-value">{formatNumber(p.value)} ha</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Projects by country ───────────────────────────────────────────────────────────────────────────────────────

const ROW = 40;
const LABEL_W = 132;
const BAR_W = 400 - LABEL_W - 36;

export function CountryBars({ rows }: { rows: { country: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  const height = rows.length * ROW;
  return (
    <svg
      viewBox={`0 0 400 ${height}`}
      className="dash-bars"
      role="img"
      aria-label={rows.map((r) => `${r.country}: ${r.count} ${r.count === 1 ? "project" : "projects"}`).join("; ")}
    >
      {rows.map((r, i) => {
        const y = i * ROW;
        const w = Math.max(4, (r.count / max) * BAR_W);
        return (
          <g key={r.country}>
            <text x={LABEL_W - 12} y={y + 24} className="dash-bars-label" textAnchor="end">
              {r.country.length > 18 ? `${r.country.slice(0, 17)}…` : r.country}
            </text>
            <rect x={LABEL_W} y={y + 8} width={BAR_W} height="24" rx="6" className="dash-bars-track" />
            <rect x={LABEL_W} y={y + 8} width={w} height="24" rx="6" className="dash-bars-bar" />
            <text x={LABEL_W + w + 8} y={y + 25} className="dash-bars-value">
              {r.count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ── Carbon over the crediting period ──────────────────────────────────────────────────────────────────────────

const W = 760;
const H = 300;
const PAD = { left: 64, right: 20, top: 16, bottom: 40 };

export function CarbonChart({ points }: { points: CarbonPoint[] }) {
  const titleId = useId();
  const { top, step } = niceScale(Math.max(...points.map((p) => p.high), 0));
  const lastYear = points[points.length - 1]?.year ?? 1;
  const firstYear = points[0]?.year ?? 1;
  const span = Math.max(lastYear - firstYear, 1);
  const x = (year: number) => PAD.left + ((year - firstYear) / span) * (W - PAD.left - PAD.right);
  const y = (t: number) => H - PAD.bottom - (t / top) * (H - PAD.top - PAD.bottom);

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.year).toFixed(1)},${y(p.avg).toFixed(1)}`).join(" ");
  const band =
    points.map((p, i) => `${i ? "L" : "M"}${x(p.year).toFixed(1)},${y(p.high).toFixed(1)}`).join(" ") +
    " " +
    [...points]
      .reverse()
      .map((p) => `L${x(p.year).toFixed(1)},${y(p.low).toFixed(1)}`)
      .join(" ") +
    " Z";
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const marked = markedYears(points, 8);
  const listed = markedYears(points, 5);
  const last = points[points.length - 1];

  return (
    <figure className="dash-carbon">
      <svg viewBox={`0 0 ${W} ${H}`} className="dash-carbon-svg" role="img" aria-labelledby={titleId}>
        <title id={titleId}>
          {`Cumulative carbon removal, from ${formatTonnes(points[0]?.avg ?? 0)} tCO2e in year ${firstYear} to ${formatTonnes(last?.avg ?? 0)} tCO2e in year ${lastYear} (range ${formatTonnes(last?.low ?? 0)} to ${formatTonnes(last?.high ?? 0)}).`}
        </title>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="dash-gridline" />
            <text x={PAD.left - 10} y={y(t) + 4} className="dash-axis" textAnchor="end">
              {formatTonnes(t)}
            </text>
          </g>
        ))}
        {marked.map((p) => (
          <text key={p.year} x={x(p.year)} y={H - PAD.bottom + 24} className="dash-axis" textAnchor="middle">
            {`Yr ${p.year}`}
          </text>
        ))}
        <path d={band} className="dash-carbon-band" />
        <path d={line} className="dash-carbon-line" />
        {marked.map((p) => (
          <circle key={p.year} cx={x(p.year)} cy={y(p.avg)} r="4.5" className="dash-carbon-dot" />
        ))}
      </svg>
      <figcaption className="dash-legend is-inline">
        <span>
          <span className="dash-swatch is-line" aria-hidden="true" /> Expected (average)
        </span>
        <span>
          <span className="dash-swatch is-band" aria-hidden="true" /> Low to high estimate
        </span>
      </figcaption>
      <div className="dash-table-wrap">
        <table className="dash-table is-years">
          <caption className="fe-visually-hidden">Cumulative carbon removal by project year, in tonnes CO2e</caption>
          <thead>
            <tr>
              <th scope="col">Project year</th>
              {listed.map((p) => (
                <th key={p.year} scope="col">
                  {p.year}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">
                <span className="dash-swatch is-line" aria-hidden="true" /> Expected
              </th>
              {listed.map((p) => (
                <td key={p.year}>{formatTonnes(p.avg)}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">
                <span className="dash-swatch is-band" aria-hidden="true" /> Range
              </th>
              {listed.map((p) => (
                <td key={p.year}>
                  {formatTonnes(p.low)}–{formatTonnes(p.high)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </figure>
  );
}
