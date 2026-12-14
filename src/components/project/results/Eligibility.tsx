"use client";

import type { ChartConfiguration, TooltipItem } from "chart.js";
import { useMemo, useState } from "react";
import { applyEmphasis, escapeMd, preprocessMd } from "@/lib/report/render";
import type { AnalysisDoc } from "../data";
import { fmtHa, obj } from "../format";
import { ChartBox, GRID, TICK } from "./ChartBox";
import { Bar, Grid, Section, Stat } from "./common";

type Rec = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** MD → HTML for eligibility_report_md (static/js/project_detail_eligibility_result.js _parseMarkdown). */
export function parseEligibilityMd(md: unknown): string {
  if (!md) return "";
  // The write-up is text: its angle brackets are escaped before any rule adds markup.
  let html = preprocessMd(escapeMd(md));
  html = html.replace(/!\[([^\]]*)\]\((data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=]+)\)/g, (_, alt: string, src: string) => {
    const caption = alt ? `<figcaption class="md-figcaption">${alt}</figcaption>` : "";
    return `\n<figure class="md-figure"><img src="${src}" alt="${alt || "Chart"}" class="md-chart-img"/>${caption}</figure>\n`;
  });
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt: string, src: string) => {
    const caption = alt ? `<figcaption class="md-figcaption">${alt}</figcaption>` : "";
    return `\n<figure class="md-figure"><img src="${src}" alt="${alt || ""}" class="md-chart-img"/>${caption}</figure>\n`;
  });
  html = html.replace(/^[ \t]*[-*]{3,}[ \t]*$/gm, '<hr class="md-hr">');
  html = html.replace(/^#### (.+)$/gm, (_, t: string) => `<h4 class="md-h4"><span class="md-h4-dot"></span>${t.trim()}</h4>`);
  html = html.replace(/^### (.+)$/gm, (_, t: string) => `<h3 class="md-h3">${t.trim()}</h3>`);
  html = html.replace(/^## (.+)$/gm, (_, t: string) => `<h2 class="md-h2">${t.trim()}</h2>`);
  html = html.replace(/^# (.+)$/gm, (_, t: string) => `<h1 class="md-h1">${t.trim()}</h1>`);
  html = applyEmphasis(html);
  html = html.replace(/((?:^[ \t]*[-•] .+\n?)+)/gm, (match) => {
    const items = match.trim().split("\n").map((line) => `<li>${line.replace(/^[ \t]*[-•] /, "").trim()}</li>`).join("");
    return `<ul class="md-ul">${items}</ul>`;
  });
  html = html.replace(/((?:^[ \t]*\d+\. .+\n?)+)/gm, (match) => {
    const items = match.trim().split("\n").map((line) => `<li>${line.replace(/^[ \t]*\d+\. /, "").trim()}</li>`).join("");
    return `<ol class="md-ol">${items}</ol>`;
  });
  return html
    .split(/\n{2,}/)
    .map((block) => {
      block = block.trim();
      if (!block) return "";
      if (/^<[a-zA-Z/]/.test(block)) return block;
      return `<p class="md-p">${block.replace(/\n/g, " ")}</p>`;
    })
    .join("\n");
}

/* Whether the run excluded permanent water and wetlands (a result without the field used the default, on). */
const wetlandExcluded = (s: Rec) => s.wetland_excluded !== false;

export type WaterfallStep = { label: string | string[]; value: number; base: number; kind: "total" | "deduction" | "eligible" };

/** The waterfall's steps, as the original (and the report's eligibility_derivation chart) draws them. */
export function waterfallSteps(s: Rec, fc: Rec): WaterfallStep[] {
  const totalHa = s.total_area_ha || 0;
  const forestHa = fc.hectares?.forest ?? ((fc.percent?.forest || 0) * totalHa) / 100;
  const eligibleHa = s.eligible_area_ha || 0;
  const excluded = s.excluded_ha && typeof s.excluded_ha === "object" ? s.excluded_ha : null;
  const outside = Math.round((totalHa - forestHa - eligibleHa) * 100) / 100;
  const steps: { label: string | string[]; value: number; kind: WaterfallStep["kind"] }[] = [{ label: "Total ROI", value: totalHa, kind: "total" }];
  if (outside < 0) {
    steps.push({ label: "− Non-eligible area", value: totalHa - eligibleHa, kind: "deduction" });
  } else {
    steps.push({ label: "− Forest cover", value: forestHa, kind: "deduction" });
    const stored: typeof steps = [];
    const win = s.recent_loss_window;
    if (excluded && wetlandExcluded(s)) stored.push({ label: "− Water & wetlands", value: excluded.water_and_wetlands || 0, kind: "deduction" });
    if (excluded && win && win.excluded) stored.push({ label: ["− Recent loss", `(${win.first_year}–${win.last_year})`], value: excluded.recent_loss || 0, kind: "deduction" });
    if (excluded && excluded.built_area != null) stored.push({ label: "− Built-up land", value: excluded.built_area || 0, kind: "deduction" });
    if (excluded && excluded.steep_slope != null) stored.push({ label: ["− Slope >", `${s.slope_limit_deg || 30}° (pixel)`], value: excluded.steep_slope || 0, kind: "deduction" });
    if (stored.length) steps.push(...stored);
    else if (outside > 0) steps.push({ label: ["− Exclusions", "outside forest"], value: outside, kind: "deduction" });
  }
  steps.push({ label: "= Eligible", value: eligibleHa, kind: "eligible" });
  let level = totalHa;
  return steps.map((step) => {
    const value = Math.round(step.value);
    let base = 0;
    if (step.kind === "deduction") {
      base = Math.round(level - step.value);
      level -= step.value;
    }
    return { label: step.label, value, base, kind: step.kind };
  });
}

const WF_COLORS = { total: "#639922", deduction: "#E24B4A", eligible: "#185FA5" };

function waterfallConfig(s: Rec, fc: Rec): ChartConfiguration {
  const steps = waterfallSteps(s, fc);
  return {
    type: "bar",
    data: {
      labels: steps.map((step) => step.label),
      datasets: [
        { data: steps.map((step) => step.base), backgroundColor: "transparent", borderColor: "transparent", borderWidth: 0 },
        { data: steps.map((step) => step.value), backgroundColor: steps.map((step) => WF_COLORS[step.kind]), borderRadius: 4, borderSkipped: false },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx: TooltipItem<"bar">) => (ctx.datasetIndex === 1 ? `${ctx.parsed.y?.toLocaleString()} ha` : null),
            filter: (item: { datasetIndex: number }) => item.datasetIndex === 1,
          } as Rec,
        },
      },
      scales: {
        x: { stacked: true, ticks: { color: TICK, font: { size: 11 } }, grid: { display: false } },
        y: { stacked: true, ticks: { color: TICK, font: { size: 10 }, callback: (v) => (Number(v) >= 1000 ? `${Math.round(Number(v) / 1000)}k` : v) }, grid: { color: GRID } },
      },
    },
  };
}

/* Red for the years of the stored recent-loss window (2015–2024 for a result without one), green before. */
const lossColors = (years: string[], win: Rec | null) => {
  const first = Number(win?.first_year) || 2015;
  const last = Number(win?.last_year) || 2024;
  return years.map((y) => (Number(y) >= first && Number(y) <= last ? "#E24B4A" : "#97C459"));
};

function lossConfig(lossData: Rec, win: Rec | null, annual: boolean): ChartConfiguration | null {
  if (!Object.keys(lossData).length) return null;
  const years = Object.keys(lossData).sort();
  const ann = years.map((y) => parseFloat(Number(lossData[y]?.hectares ?? lossData[y]?.pixels ?? 0).toFixed(2)));
  const cum = ann.reduce<number[]>((acc, val, i) => {
    acc.push(parseFloat(((acc[i - 1] || 0) + val).toFixed(2)));
    return acc;
  }, []);
  return {
    type: "bar",
    data: {
      labels: years,
      datasets: [{
        label: annual ? "Annual loss (ha)" : "Cumulative loss (ha)",
        data: annual ? ann : cum,
        backgroundColor: annual ? lossColors(years, win) : "#378ADD",
        borderRadius: 3,
        borderSkipped: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => `${ctx.parsed.y?.toFixed(1)} ha` } } },
      scales: {
        x: { ticks: { color: TICK, font: { size: 9 }, maxRotation: 45, autoSkip: true, maxTicksLimit: 12 }, grid: { color: GRID } },
        y: { ticks: { color: TICK, font: { size: 10 }, callback: (val) => `${val} ha` }, grid: { color: GRID } },
      },
    },
  };
}

const ReportIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" width="16" height="16">
    <path d="M5 3h10a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4" />
    <path d="M7 7h6M7 10h6M7 13h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

/** Eligibility results (static/js/project_detail_eligibility_result.js buildHTML + renderCharts). */
export function EligibilityResults({ d }: { d: AnalysisDoc }) {
  const r = obj(d.result);
  const s = obj(r.eligibility_stats);
  const fc = obj(r.forest_cover_stats);
  const f = obj(fc.percent);
  const w = obj(r.wetland_stats);
  const lossData = obj(r.loss_per_year_stats);
  const [annual, setAnnual] = useState(true);
  const wfChart = useMemo(() => waterfallConfig(s, fc), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const lossChart = useMemo(() => lossConfig(lossData, s.recent_loss_window || null, annual), [d, annual]); // eslint-disable-line react-hooks/exhaustive-deps
  const reportHtml = useMemo(() => parseEligibilityMd(d.eligibility_report_md), [d.eligibility_report_md]);
  const total = s.total_area_ha || 0;
  const excl = wetlandExcluded(s) ? "excluded" : "not excluded in this run";
  const coverRow = (label: string, pct: number, color: string) => (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", marginBottom: 5 }}>
        <span>{label}</span>
        <strong>{`${pct.toFixed(1)}% — ${fmtHa((pct * total) / 100)}`}</strong>
      </div>
      <Bar pct={pct} color={color} />
    </div>
  );
  return (
    <>
      <Section title="Eligibility Summary">
        <Grid>
          <Stat label="Eligible Area" value={fmtHa(s.eligible_area_ha)} valueStyle={{ color: "var(--forest-sage)" }} sub={`${(s.eligible_pct || 0).toFixed(1)}% of total`} />
          <Stat label="Non-Eligible" value={fmtHa(s.non_eligible_area_ha)} valueStyle={{ color: "#c0392b" }} sub={`${(s.non_eligible_pct || 0).toFixed(1)}% of total`} />
          <Stat label="Total Assessed" value={fmtHa(s.total_area_ha)} sub="Full ROI boundary" />
        </Grid>
      </Section>
      <Section title="Forest Cover (GFC 2000)">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {coverRow("Forest", f.forest || 0, "#2E7D32")}
          {coverRow("Non-Forest", f.non_forest || 0, "#C0DD97")}
        </div>
      </Section>
      <Section title="Area Derivation Waterfall">
        <ChartBox id="wfChart" config={wfChart} height={160} label="Waterfall chart: total ROI to eligible area" />
      </Section>
      <Section title="Annual Forest Loss Trend (2001–2024)">
        <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
          <button type="button" id="tabAnn" onClick={() => lossChart && setAnnual(true)} className={`loss-tab${annual ? " loss-tab--active" : ""}`}>Annual</button>
          <button type="button" id="tabCum" onClick={() => lossChart && setAnnual(false)} className={`loss-tab${!annual ? " loss-tab--active" : ""}`}>Cumulative</button>
        </div>
        <ChartBox id="lossChart" config={lossChart} height={200} label="Bar chart of annual forest loss" />
      </Section>
      <Section title="Water & Wetland Exclusions">
        <Grid>
          <Stat label="Permanent Water" value={fmtHa(w.permanent_water_ha)} sub={excl} />
          <Stat label="Seasonal Water" value={fmtHa(w.seasonal_water_ha)} sub="reported, not excluded" />
          <Stat label="Wetlands" value={fmtHa(w.wetlands_ha)} sub={excl} />
        </Grid>
      </Section>
      {d.eligibility_report_md ? (
        <div className="modal-section" style={{ marginBottom: 0 }}>
          <div className="md-report-header">
            <div className="md-report-header-left">
              <div className="md-report-icon"><ReportIcon /></div>
              <div>
                <div className="md-report-title">Eligibility Report</div>
                <div className="md-report-subtitle">Auto-generated pre-feasibility screening</div>
              </div>
            </div>
            <div className="md-report-badges"><span className="md-badge md-badge--green">IPCC Tier 1</span></div>
          </div>
          <div className="md-report" dangerouslySetInnerHTML={{ __html: reportHtml }} />
        </div>
      ) : null}
    </>
  );
}
