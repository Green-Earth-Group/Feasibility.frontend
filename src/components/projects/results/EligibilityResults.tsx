"use client";

/**
 * The eligibility analysis's results, in the order of the old page's pop-up: the eligible area, the forest in 2000,
 * how the eligible area is worked out (the waterfall), forest loss year by year, water and wetlands, and the written
 * report. Every field may be missing: nothing here throws on an odd document.
 */
import { Fragment, useState } from "react";
import { Markdown } from "@/lib/markdown";
import {
  ColumnChart,
  Note,
  ResultSection,
  SplitBar,
  Stats,
  Tag,
  ha,
  n,
  obj,
  pct,
  str,
  type Json,
  type ResultProps,
  type Series,
  type Tone,
} from "./Primitives";

// ── The waterfall ─────────────────────────────────────────────────────────────────────────────────────────────

interface Step {
  label: string;
  value: number;
  base: number;
  kind: "total" | "deduction" | "eligible";
}

const STEP_TONE: Record<Step["kind"], Tone> = { total: "grey", deduction: "orange", eligible: "teal" };

/** Whether the run took out permanent water and wetlands (a result without the field used the default: yes). */
function wetlandExcluded(s: Json): boolean {
  return s.wetland_excluded !== false;
}

function span(w: Json): string {
  const first = n(w.first_year);
  const last = n(w.last_year);
  return first !== null && last !== null ? `${first}–${last}` : "";
}

/**
 * The steps from the whole site to the eligible land, as the old page drew them: the forest in 2000, then each
 * exclusion the run stored (each pixel counted once), then what is left. A result stored before the exclusions were
 * kept gets one step for everything outside the forest; when the figures disagree (forest larger than everything not
 * eligible), one step for the land that is not eligible. Each deduction starts where the previous one ended.
 */
export function waterfallSteps(s: Json, fc: Json): Step[] {
  const total = n(s.total_area_ha) ?? 0;
  const forest = n(obj(fc.hectares).forest) ?? ((n(obj(fc.percent).forest) ?? 0) * total) / 100;
  const eligible = n(s.eligible_area_ha) ?? 0;
  const excluded = s.excluded_ha && typeof s.excluded_ha === "object" && !Array.isArray(s.excluded_ha) ? obj(s.excluded_ha) : null;
  const outside = Math.round((total - forest - eligible) * 100) / 100;
  const raw: Omit<Step, "base">[] = [{ label: "Whole site", value: total, kind: "total" }];
  if (outside < 0) {
    raw.push({ label: "Land that is not eligible", value: total - eligible, kind: "deduction" });
  } else {
    raw.push({ label: "Forest in 2000", value: forest, kind: "deduction" });
    const stored: Omit<Step, "base">[] = [];
    const win = obj(s.recent_loss_window);
    if (excluded && wetlandExcluded(s)) stored.push({ label: "Water and wetlands", value: n(excluded.water_and_wetlands) ?? 0, kind: "deduction" });
    if (excluded && win.excluded) {
      const years = span(win);
      stored.push({ label: years ? `Recent forest loss (${years})` : "Recent forest loss", value: n(excluded.recent_loss) ?? 0, kind: "deduction" });
    }
    if (excluded && excluded.built_area != null) stored.push({ label: "Built-up land", value: n(excluded.built_area) ?? 0, kind: "deduction" });
    if (excluded && excluded.steep_slope != null) {
      stored.push({ label: `Slopes over ${n(s.slope_limit_deg) ?? 30}°`, value: n(excluded.steep_slope) ?? 0, kind: "deduction" });
    }
    if (excluded && excluded.native_conversion != null) {
      const years = span(obj(s.conversion_window));
      stored.push({
        label: years ? `Natural land turned to crops or bare ground (${years})` : "Natural land turned to crops or bare ground",
        value: n(excluded.native_conversion) ?? 0,
        kind: "deduction",
      });
    }
    // Trees already standing on the land (trees in at least half of the years of the tree series), taken out last so
    // the carbon projection gives them no growth the project did not cause (feasibility-earth-app #306, Angel point 2).
    if (excluded && excluded.existing_trees != null) {
      const years = span(obj(s.tree_cover));
      stored.push({
        label: years ? `Trees already standing (${years})` : "Trees already standing",
        value: n(excluded.existing_trees) ?? 0,
        kind: "deduction",
      });
    }
    if (stored.length) raw.push(...stored);
    else if (outside > 0) raw.push({ label: "Other land taken out", value: outside, kind: "deduction" });
  }
  raw.push({ label: "Eligible land", value: eligible, kind: "eligible" });
  let level = total;
  return raw.map((step) => {
    if (step.kind !== "deduction") return { ...step, base: 0 };
    level -= step.value;
    return { ...step, base: Math.max(0, level) };
  });
}

/** Floating horizontal bars: each deduction hangs from where the one before it ended. */
function Waterfall({ steps }: { steps: Step[] }) {
  const top = Math.max(0, ...steps.map((s) => s.base + s.value));
  const pos = (v: number) => (top > 0 ? Math.max(0, Math.min(100, (v / top) * 100)) : 0);
  return (
    <ul className="rs-barlist rs-waterfall" aria-label="From the whole site to the eligible land">
      {steps.map((s, i) => (
        <li key={s.label + i}>
          <span className="rs-barlist-label">{s.label}</span>
          <svg className="rs-barlist-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y="0" width="100" height="8" rx="2" className="rs-track" />
            <rect x={pos(s.base)} y="0" width={pos(s.value)} height="8" rx="2" className={`rs-fill is-${STEP_TONE[s.kind]}`} />
          </svg>
          <span className="rs-barlist-value">{s.kind === "deduction" ? `− ${ha(s.value)}` : ha(s.value)}</span>
        </li>
      ))}
    </ul>
  );
}

// ── Forest loss ───────────────────────────────────────────────────────────────────────────────────────────────

function ForestLoss({ loss, win }: { loss: Json; win: Json }) {
  const [view, setView] = useState<"annual" | "cumulative">("annual");
  const years = Object.keys(loss).sort();
  if (!years.length) return <Note>This result has no year-by-year forest loss.</Note>;
  const annual = years.map((y) => {
    const row = obj(loss[y]);
    const v = n(row.hectares) ?? n(row.pixels) ?? 0;
    return Math.round(v * 100) / 100;
  });
  let sum = 0;
  const cumulative = annual.map((v) => Math.round((sum += v) * 100) / 100);
  const first = n(win.first_year) ?? 2015;
  const last = n(win.last_year) ?? 2024;
  const inWindow = (y: string) => Number(y) >= first && Number(y) <= last;
  const series: Series[] =
    view === "annual"
      ? [
          { name: "Earlier years", values: annual.map((v, i) => (inWindow(years[i]) ? null : v)), tone: "green" },
          { name: `Recent-loss window (${first}–${last})`, values: annual.map((v, i) => (inWindow(years[i]) ? v : null)), tone: "orange" },
        ]
      : [{ name: "Total loss so far", values: cumulative, tone: "blue" }];
  return (
    <>
      <div className="rs-switch" role="group" aria-label="Show forest loss">
        <button type="button" aria-pressed={view === "annual"} onClick={() => setView("annual")}>
          Each year
        </button>
        <button type="button" aria-pressed={view === "cumulative"} onClick={() => setView("cumulative")}>
          Running total
        </button>
      </div>
      <ColumnChart
        labels={years}
        series={series}
        stacked
        unit="ha"
        title={view === "annual" ? "Forest lost each year, in hectares" : "Forest lost in total up to each year, in hectares"}
      />
    </>
  );
}

// ── The view ──────────────────────────────────────────────────────────────────────────────────────────────────

export function EligibilityResults({ doc }: ResultProps) {
  const result = obj(doc.result);
  const s = obj(result.eligibility_stats);
  const fc = obj(result.forest_cover_stats);
  const fp = obj(fc.percent);
  const w = obj(result.wetland_stats);
  const loss = obj(result.loss_per_year_stats);
  const win = obj(s.recent_loss_window);
  const total = n(s.total_area_ha);
  const report = str(doc.eligibility_report_md);
  const removed = wetlandExcluded(s) ? "Taken out of the eligible land" : "Not taken out in this run";

  const forestPct = n(fp.forest) ?? 0;
  const nonForestPct = n(fp.non_forest) ?? 0;
  const forestHa = n(obj(fc.hectares).forest) ?? (total !== null ? (forestPct * total) / 100 : null);
  const nonForestHa = n(obj(fc.hectares).non_forest) ?? (total !== null ? (nonForestPct * total) / 100 : null);

  const years = Object.keys(loss).sort();
  const lossSpan = years.length ? `${years[0]}–${years[years.length - 1]}` : "";
  const steps = waterfallSteps(s, fc);

  return (
    <div className="rs-results">
      <ResultSection title="How much land is eligible">
        <Stats
          items={[
            { label: "Eligible land", value: ha(s.eligible_area_ha), note: `${pct(n(s.eligible_pct) ?? 0)} of the site`, tone: "teal" },
            { label: "Not eligible", value: ha(s.non_eligible_area_ha), note: `${pct(n(s.non_eligible_pct) ?? 0)} of the site`, tone: "orange" },
            { label: "Total area assessed", value: ha(s.total_area_ha), note: "The whole project boundary" },
          ]}
        />
      </ResultSection>

      <ResultSection title="Forest cover in 2000" sub="Land that was already forest in 2000 cannot be counted as new planting.">
        <SplitBar
          parts={[
            { label: "Forest", value: forestPct, display: `${pct(forestPct)} · ${ha(forestHa)}`, tone: "green" },
            { label: "Not forest", value: nonForestPct, display: `${pct(nonForestPct)} · ${ha(nonForestHa)}`, tone: "grey" },
          ]}
        />
      </ResultSection>

      <ResultSection title="How the eligible land is worked out" sub="Starting from the whole site, each step takes out land that cannot be planted for credits.">
        {total !== null && total > 0 ? <Waterfall steps={steps} /> : <Note>This result does not give the site&apos;s total area.</Note>}
      </ResultSection>

      <ResultSection title={lossSpan ? `Forest lost each year (${lossSpan})` : "Forest lost each year"} sub={win.excluded ? "Tree cover lost on the site, from satellite data. Land cleared in the recent-loss window is taken out of the eligible land." : "Tree cover lost on the site, from satellite data."}>
        <ForestLoss loss={loss} win={win} />
      </ResultSection>

      <ResultSection title="Water and wetlands">
        <Stats
          items={[
            { label: "Permanent water", value: ha(w.permanent_water_ha), note: removed },
            { label: "Seasonal water", value: ha(w.seasonal_water_ha), note: "Shown for information, not taken out" },
            { label: "Wetlands", value: ha(w.wetlands_ha), note: removed },
          ]}
        />
      </ResultSection>

      {report && (
        <ResultSection
          title="Eligibility report"
          sub={
            <>
              A pre-feasibility screening written automatically from the results above. <Tag tone="green">IPCC Tier 1</Tag>
            </>
          }
        >
          <Markdown source={report} top={3} images={false} />
        </ResultSection>
      )}
    </div>
  );
}
