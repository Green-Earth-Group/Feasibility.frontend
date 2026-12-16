/**
 * Building blocks for the analysis results on the project page (public/static/css/results.css). Charts are plain SVG
 * drawn from attributes and classes: the pages' CSP allows no inline style, so no chart library is used.
 *
 * Colours are tones (class names), never hex values in the markup:
 *   teal (eligible, done, the main series) · orange (excluded, loss) · amber (in between) · blue (water, rain)
 *   · green (forest, growth) · grey (other) · ink (text-coloured lines).
 */
import type { ReactNode } from "react";

export type Tone = "teal" | "orange" | "amber" | "blue" | "green" | "grey" | "ink" | "violet";
export const TONES: readonly Tone[] = ["teal", "orange", "amber", "blue", "green", "grey", "violet", "ink"];

// ── Number formats ─────────────────────────────────────────────────────────────────────────────────────────────

const fmt0 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const fmt2 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/** A finite number, or null. */
export function n(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** "1,235" (no decimals), "7.5" below 10, "0.42" below 1; "—" when not a number. Optional unit after a space. */
export function num(v: unknown, unit = ""): string {
  const x = n(v);
  if (x === null) return "—";
  const a = Math.abs(x);
  const s = a >= 10 ? fmt0.format(x) : a >= 1 ? fmt1.format(x) : fmt2.format(x);
  return unit ? `${s} ${unit}` : s;
}

/** Exactly `dp` decimals: fixed(3.567, 1, "°") → "3.6°". */
export function fixed(v: unknown, dp: number, unit = ""): string {
  const x = n(v);
  return x === null ? "—" : `${x.toFixed(dp)}${unit}`;
}

export function pct(v: unknown, dp = 1): string {
  return fixed(v, dp, "%");
}

export function ha(v: unknown): string {
  return num(v, "ha");
}

// ── Layout ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** A titled block inside a result. */
export function ResultSection({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <section className="rs-section">
      <h3 className="rs-title">{title}</h3>
      {sub && <p className="rs-sub">{sub}</p>}
      {children}
    </section>
  );
}

/** A row of figures: label, value, optional note. */
export function Stats({ items }: { items: { label: string; value: string; note?: string; tone?: Tone }[] }) {
  return (
    <dl className="rs-stats">
      {items.map((s) => (
        <div key={s.label} className={s.tone ? `is-${s.tone}` : undefined}>
          <dt>{s.label}</dt>
          <dd className="rs-stat-value">{s.value}</dd>
          {s.note && <dd className="rs-stat-note">{s.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** A short plain-language note under a block. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="rs-note">{children}</p>;
}

/** Two blocks side by side (one column on small screens). */
export function Columns({ children }: { children: ReactNode }) {
  return <div className="rs-columns">{children}</div>;
}

// ── Charts ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** A legend: one swatch per series. */
export function Legend({ items }: { items: { label: string; tone: Tone; dashed?: boolean }[] }) {
  return (
    <ul className="rs-legend">
      {items.map((i) => (
        <li key={i.label}>
          <span className={`rs-swatch is-${i.tone}${i.dashed ? " is-dashed" : ""}`} aria-hidden="true" />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Horizontal bars, one per row, each as a share of the largest (or of `max`). The value is written beside it. */
export function BarList({
  rows,
  max,
}: {
  rows: { label: string; value: number; display?: string; tone?: Tone }[];
  max?: number;
}) {
  const top = max ?? Math.max(0, ...rows.map((r) => r.value));
  return (
    <ul className="rs-barlist">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="rs-barlist-label">{r.label}</span>
          <svg className="rs-barlist-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y="0" width="100" height="8" rx="2" className="rs-track" />
            <rect x="0" y="0" width={top > 0 ? Math.max(0, Math.min(100, (r.value / top) * 100)) : 0} height="8" rx="2" className={`rs-fill is-${r.tone ?? "teal"}`} />
          </svg>
          <span className="rs-barlist-value">{r.display ?? num(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** One bar split into parts (a share of a whole), with a legend. */
export function SplitBar({ parts }: { parts: { label: string; value: number; display?: string; tone: Tone }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  let x = 0;
  return (
    <div className="rs-split">
      <svg className="rs-split-bar" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label={parts.map((p) => `${p.label} ${p.display ?? num(p.value)}`).join(", ")}>
        {parts.map((p) => {
          const w = total > 0 ? (Math.max(0, p.value) / total) * 100 : 0;
          const rect = <rect key={p.label} x={x} y="0" width={w} height="10" className={`rs-fill is-${p.tone}`} />;
          x += w;
          return rect;
        })}
      </svg>
      <ul className="rs-legend is-values">
        {parts.map((p) => (
          <li key={p.label}>
            <span className={`rs-swatch is-${p.tone}`} aria-hidden="true" />
            {p.label}
            <strong>{p.display ?? num(p.value)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

const W = 640;
const H = 220;
const PAD = { top: 12, right: 12, bottom: 28, left: 48 };

function niceTop(max: number): { top: number; step: number } {
  if (!(max > 0)) return { top: 1, step: 0.25 };
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  return { top: step * Math.ceil(max / step), step };
}

function niceBounds(min: number, max: number): { lo: number; hi: number; step: number } {
  if (min >= 0) {
    const { top, step } = niceTop(max);
    return { lo: 0, hi: top, step };
  }
  const span = max - min || 1;
  const { step } = niceTop(span);
  return { lo: Math.floor(min / step) * step, hi: Math.ceil(max / step) * step, step };
}

function ticks(lo: number, hi: number, step: number): number[] {
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 1e6; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

/** Which x labels to print so they never crowd: at most `most`, always the last. */
function labelEvery(count: number, most = 10): number {
  return Math.max(1, Math.ceil(count / most));
}

export interface Series {
  name: string;
  values: (number | null)[];
  tone: Tone;
  dashed?: boolean;
}

/** Vertical bars: one group per label, one bar per series. `stacked` piles the series instead. */
export function ColumnChart({ labels, series, unit, stacked, title }: { labels: string[]; series: Series[]; unit?: string; stacked?: boolean; title: string }) {
  const totals = labels.map((_, i) =>
    stacked ? series.reduce((s, se) => s + Math.max(0, se.values[i] ?? 0), 0) : Math.max(0, ...series.map((se) => se.values[i] ?? 0)),
  );
  const mins = labels.map((_, i) => Math.min(0, ...series.map((se) => se.values[i] ?? 0)));
  const { lo, hi, step } = niceBounds(Math.min(0, ...mins), Math.max(0, ...totals));
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const band = iw / Math.max(1, labels.length);
  const gap = Math.min(10, band * 0.2);
  const barW = stacked ? band - gap : (band - gap) / Math.max(1, series.length);
  const every = labelEvery(labels.length);
  return (
    <figure className="rs-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="rs-chart-svg">
        {ticks(lo, hi, step).map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className={t === 0 ? "rs-axis-zero" : "rs-grid"} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="rs-axis">
              {num(t)}
            </text>
          </g>
        ))}
        {labels.map((label, i) => {
          let base = 0;
          return (
            <g key={label + i}>
              {series.map((se, k) => {
                const v = se.values[i];
                if (v === null || v === undefined) return null;
                const x = PAD.left + i * band + gap / 2 + (stacked ? 0 : k * barW);
                const from = stacked ? base : 0;
                const to = stacked ? base + Math.max(0, v) : v;
                if (stacked) base = to;
                const top = y(Math.max(from, to));
                const h = Math.abs(y(from) - y(to));
                return (
                  <rect key={se.name} x={x} y={top} width={Math.max(1, barW - (stacked ? 0 : 1))} height={Math.max(0, h)} className={`rs-fill is-${se.tone}`}>
                    <title>{`${label} · ${se.name}: ${num(v, unit)}`}</title>
                  </rect>
                );
              })}
              {i % every === 0 && (
                <text x={PAD.left + i * band + band / 2} y={H - 8} textAnchor="middle" className="rs-axis">
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {series.length > 1 && <Legend items={series.map((s) => ({ label: s.name, tone: s.tone }))} />}
      {unit && <figcaption className="rs-unit">{unit}</figcaption>}
    </figure>
  );
}

/** Lines over labelled x positions; `band` shades between two series (e.g. low and high). */
export function LineChart({
  labels,
  series,
  unit,
  band,
  title,
}: {
  labels: string[];
  series: Series[];
  unit?: string;
  band?: { low: (number | null)[]; high: (number | null)[]; tone: Tone };
  title: string;
}) {
  const all = [...series.flatMap((s) => s.values), ...(band ? [...band.low, ...band.high] : [])].filter((v): v is number => v !== null && Number.isFinite(v));
  const { lo, hi, step } = niceBounds(Math.min(0, ...all), Math.max(0, ...all));
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (labels.length <= 1 ? iw / 2 : (i / (labels.length - 1)) * iw);
  const y = (v: number) => PAD.top + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const path = (values: (number | null)[]) => {
    let d = "";
    let pen = false;
    values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const area = band
    ? (() => {
        const pts = labels.map((_, i) => [band.low[i], band.high[i]] as const);
        const top = pts.map(([, h], i) => (h === null ? null : `${x(i).toFixed(1)},${y(h).toFixed(1)}`)).filter(Boolean);
        const bottom = pts
          .map(([l], i) => (l === null ? null : `${x(i).toFixed(1)},${y(l).toFixed(1)}`))
          .filter(Boolean)
          .reverse();
        return top.length && bottom.length ? `M${top.join("L")}L${bottom.join("L")}Z` : "";
      })()
    : "";
  const every = labelEvery(labels.length);
  return (
    <figure className="rs-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="rs-chart-svg">
        {ticks(lo, hi, step).map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className={t === 0 ? "rs-axis-zero" : "rs-grid"} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="rs-axis">
              {num(t)}
            </text>
          </g>
        ))}
        {area && <path d={area} className={`rs-band is-${band!.tone}`} />}
        {series.map((s) => (
          <path key={s.name} d={path(s.values)} className={`rs-line is-${s.tone}${s.dashed ? " is-dashed" : ""}`} />
        ))}
        {labels.map((label, i) =>
          i % every === 0 || i === labels.length - 1 ? (
            <text key={label + i} x={x(i)} y={H - 8} textAnchor="middle" className="rs-axis">
              {label}
            </text>
          ) : null,
        )}
      </svg>
      {series.length > 1 && <Legend items={series.map((s) => ({ label: s.name, tone: s.tone, dashed: s.dashed }))} />}
      {unit && <figcaption className="rs-unit">{unit}</figcaption>}
    </figure>
  );
}

/** A ring split into parts (the old page's doughnuts), with a legend of values. */
export function Donut({ parts, title, centre }: { parts: { label: string; value: number; display?: string; tone: Tone }[]; title: string; centre?: string }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const r = 15.915; // circumference 100
  let offset = 25;
  return (
    <div className="rs-donut">
      <svg viewBox="0 0 42 42" role="img" aria-label={title} className="rs-donut-svg">
        <circle cx="21" cy="21" r={r} className="rs-donut-track" />
        {parts.map((p) => {
          const len = total > 0 ? (Math.max(0, p.value) / total) * 100 : 0;
          const seg = <circle key={p.label} cx="21" cy="21" r={r} className={`rs-donut-seg is-${p.tone}`} strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={offset} />;
          offset -= len;
          return seg;
        })}
        {centre && (
          <text x="21" y="22.5" textAnchor="middle" className="rs-donut-centre">
            {centre}
          </text>
        )}
      </svg>
      <ul className="rs-legend is-values is-column">
        {parts.map((p) => (
          <li key={p.label}>
            <span className={`rs-swatch is-${p.tone}`} aria-hidden="true" />
            {p.label}
            <strong>{p.display ?? num(p.value)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Tables ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Column<T> {
  label: string;
  cell: (row: T) => ReactNode;
  numeric?: boolean;
}

export function DataTable<T>({ columns, rows, caption, rowKey }: { columns: Column<T>[]; rows: T[]; caption?: string; rowKey: (row: T, i: number) => string }) {
  return (
    <div className="rs-table-wrap">
      <table className="rs-table">
        {caption && <caption className="fe-visually-hidden">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} scope="col" className={c.numeric ? "is-num" : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey(row, i)}>
              {columns.map((c) => (
                <td key={c.label} className={c.numeric ? "is-num" : undefined}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A small coloured label (a class, a verdict). */
export function Tag({ tone = "grey", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`rs-tag is-${tone}`}>{children}</span>;
}

// ── Reading the analysis documents ────────────────────────────────────────────────────────────────────────────

export type Json = Record<string, unknown>;
export const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown, fallback = ""): string => (typeof v === "string" && v.trim() ? v.trim() : fallback);

/** What every analysis's results component takes: its newest document, as the API sent it. */
export interface ResultProps {
  doc: Json;
}
