import { useId } from "react";
import {
  type CarbonPoint,
  type StepKey,
  type StepState,
  type StepSummary,
  STATE_LABELS,
  STEPS,
  formatNumber,
  formatPct,
  formatTonnes,
  markedYears,
  niceScale,
} from "@/lib/dashboard";

/**
 * The overview's charts, drawn as SVG with no chart library. Sizes and positions are SVG attributes and colours
 * come from dashboard.css classes: the pages' CSP allows no inline style. Each chart names itself (role="img" with a
 * label that states its figures), and the figures are also in text beside or below it.
 */

// ── Eligibility: one bar split by area ────────────────────────────────────────────────────────────────────────

/** ``lead``: the eligible share in words above the bar; off where the page already states it. */
export function AreaSplit({ eligible, notEligible, notAssessed, lead = true }: { eligible: number; notEligible: number; notAssessed: number; lead?: boolean }) {
  const total = eligible + notEligible + notAssessed;
  const parts = [
    { key: "eligible", label: "Eligible", value: eligible },
    { key: "not-eligible", label: "Not eligible", value: notEligible },
    { key: "not-assessed", label: "Not assessed yet", value: notAssessed },
  ];
  const share = total > 0 ? (eligible / total) * 100 : 0;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((t, p) => t + p.value, 0));
  return (
    <div className="dash-split">
      {lead && (
        <p className="dash-split-lead">
          <span className="dash-split-pct">{formatPct(share)}</span> of {formatNumber(total)} ha screened is eligible
        </p>
      )}
      <svg
        viewBox="0 0 300 14"
        preserveAspectRatio="none"
        className="dash-split-bar"
        role="img"
        aria-label={parts.map((p) => `${p.label}: ${formatNumber(p.value)} ha`).join("; ")}
      >
        <rect x="0" y="0" width="300" height="14" className="dash-track" />
        {total > 0 &&
          parts.map((p, i) =>
            p.value > 0 ? (
              <rect key={p.key} x={(starts[i] / total) * 300} y="0" width={(p.value / total) * 300} height="14" className={`dash-fill is-${p.key}`} />
            ) : null,
          )}
      </svg>
      <ul className="dash-key">
        {parts.map((p) => (
          <li key={p.key}>
            <span className={`dash-swatch is-${p.key}`} aria-hidden="true" />
            {p.label}
            <strong>{formatNumber(p.value)} ha</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Study progress across the portfolio: one stacked bar per analysis step ─────────────────────────────────

const STATE_ORDER: StepState[] = ["done", "running", "failed", "not_started"];

export function StepProgress({ steps, projects }: { steps: StepSummary[]; projects: number }) {
  const total = Math.max(projects, 1);
  return (
    <ul className="dash-steps-list">
      {steps.map((s) => {
        const counts: Record<StepState, number> = { done: s.done, running: s.running, failed: s.failed, not_started: s.notStarted };
        const starts = STATE_ORDER.map((_, i) => STATE_ORDER.slice(0, i).reduce((t, st) => t + counts[st], 0));
        const said = STATE_ORDER.filter((st) => counts[st] > 0).map((st) => `${counts[st]} ${STATE_LABELS[st].toLowerCase()}`);
        return (
          <li key={s.key}>
            <span className="dash-steps-name">{s.label}</span>
            <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="dash-steps-bar" role="img" aria-label={`${s.label}: ${said.join(", ") || "no projects"}`}>
              <rect x="0" y="0" width="100" height="8" className="dash-track" />
              {STATE_ORDER.map((st, i) =>
                counts[st] > 0 && st !== "not_started" ? (
                  <rect key={st} x={(starts[i] / total) * 100} y="0" width={(counts[st] / total) * 100} height="8" className={`dash-fill is-${st}`} />
                ) : null,
              )}
            </svg>
            <span className="dash-steps-count">
              {s.done}/{projects}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function StateKey() {
  return (
    <ul className="dash-key is-small">
      {STATE_ORDER.map((st) => (
        <li key={st}>
          <span className={`dash-swatch is-${st}`} aria-hidden="true" />
          {STATE_LABELS[st]}
        </li>
      ))}
    </ul>
  );
}

// ── One project's study: seven squares ─────────────────────────────────────────────────────────────────────────

export function StepStrip({ steps }: { steps: Record<StepKey, StepState> }) {
  const done = STEPS.filter((s) => steps[s.key] === "done").length;
  return (
    <span className="dash-strip">
      <svg
        viewBox={`0 0 ${STEPS.length * 13 - 3} 10`}
        className="dash-strip-svg"
        role="img"
        aria-label={STEPS.map((s) => `${s.label}: ${STATE_LABELS[steps[s.key]].toLowerCase()}`).join("; ")}
      >
        {STEPS.map((s, i) => (
          <rect key={s.key} x={i * 13} y="0" width="10" height="10" rx="2" className={`dash-fill is-${steps[s.key]}`}>
            <title>{`${s.label}: ${STATE_LABELS[steps[s.key]]}`}</title>
          </rect>
        ))}
      </svg>
      <span className="dash-strip-count">
        {done}/{STEPS.length}
      </span>
    </span>
  );
}

// ── Carbon over the crediting period ──────────────────────────────────────────────────────────────────────────

const W = 640;
const H = 220;
const PAD = { left: 52, right: 14, top: 12, bottom: 30 };

export function CarbonChart({ points }: { points: CarbonPoint[] }) {
  const titleId = useId();
  const { top, step } = niceScale(Math.max(...points.map((p) => p.high), 0));
  const lastYear = points[points.length - 1]?.year ?? 1;
  const firstYear = points[0]?.year ?? 1;
  const span = Math.max(lastYear - firstYear, 1);
  const x = (year: number) => PAD.left + ((year - firstYear) / span) * (W - PAD.left - PAD.right);
  const y = (t: number) => H - PAD.bottom - (t / top) * (H - PAD.top - PAD.bottom);
  const path = (key: "low" | "avg" | "high") => points.map((p, i) => `${i ? "L" : "M"}${x(p.year).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
  const band = `${path("high")} ${[...points]
    .reverse()
    .map((p) => `L${x(p.year).toFixed(1)},${y(p.low).toFixed(1)}`)
    .join(" ")} Z`;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const marked = markedYears(points, 8);
  const last = points[points.length - 1];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="dash-carbon-svg" role="img" aria-labelledby={titleId}>
      <title id={titleId}>
        {`Cumulative carbon removal: ${formatTonnes(last?.avg ?? 0)} tCO2e expected by year ${lastYear}, range ${formatTonnes(last?.low ?? 0)} to ${formatTonnes(last?.high ?? 0)}.`}
      </title>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="dash-gridline" />
          <text x={PAD.left - 8} y={y(t) + 4} className="dash-axis" textAnchor="end">
            {formatTonnes(t)}
          </text>
        </g>
      ))}
      {marked.map((p) => (
        <text key={p.year} x={x(p.year)} y={H - 8} className="dash-axis" textAnchor="middle">
          {`Yr ${p.year}`}
        </text>
      ))}
      <path d={band} className="dash-carbon-band" />
      <path d={path("low")} className="dash-carbon-edge" />
      <path d={path("high")} className="dash-carbon-edge" />
      <path d={path("avg")} className="dash-carbon-line" />
      {last && <circle cx={x(last.year)} cy={y(last.avg)} r="4" className="dash-carbon-dot" />}
    </svg>
  );
}
