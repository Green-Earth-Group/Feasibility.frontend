"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { AreaSplit, CarbonChart, StateKey, StepProgress, StepStrip } from "@/components/dashboard/Charts";
import Link from "next/link";
import { DashboardShell, IconPlus, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import {
  type CarbonPoint,
  type DashboardData,
  formatNumber,
  formatPct,
  formatTonnes,
  readStats,
  statusLabel,
} from "@/lib/dashboard";

/**
 * GET /dashboard for a client: where their feasibility studies stand. A headline band (projects, hectares screened,
 * eligible area, expected carbon, reports ready); the projects, each with its eligibility, carbon estimate, the
 * progress of its seven analyses and its report; the study progress across all projects; the eligibility split by
 * area; and the carbon outlook over the crediting period.
 *
 * The figures come from GET /api/project/stats (each project's latest analyses), the account from GET /api/auth/me,
 * both through this app's own origin with the sign-in cookie. A session that ended goes to sign-in and back.
 */
export interface DashboardViewProps {
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
}

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; data: DashboardData };

/** How many projects the table lists (the newest first); "View all" opens the full list. */
export const PROJECT_ROWS = 8;

export function DashboardView({ support, privacyUrl, fetcher }: DashboardViewProps) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const account = useAccount(fetcher);

  const refresh = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      const body = await apiFetch(`/api/project/stats?recent_limit=${PROJECT_ROWS}`, {}, fetcher);
      setLoad({ state: "ready", data: readStats(body.data) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign("/login?next=%2Fdashboard");
        return;
      }
      setLoad({ state: "error", message: "We couldn't load your overview just now." });
    }
  }, [fetcher]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const firstName = account?.name.split(" ")[0];

  return (
    <DashboardShell
      current="/dashboard"
      page="Overview"
      account={account}
      support={support}
      privacyUrl={privacyUrl}
      actions={
        <>
          <a className="dash-btn is-quiet" href={`mailto:${support}?subject=${encodeURIComponent("Question about my feasibility study")}`}>
            Talk to an expert
          </a>
          <Link className="dash-btn is-solid" href="/projects/new">
            <IconPlus /> New project
          </Link>
        </>
      }
    >
      <div className="dash-head">
        <h1 className="dash-title">{firstName ? `Welcome back, ${firstName}` : "Overview"}</h1>
        <p className="dash-sub">{load.state === "ready" ? summary(load.data) : "Where your feasibility studies stand"}</p>
      </div>

      {load.state === "loading" && <Skeleton />}
      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>{load.message}</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      )}
      {load.state === "ready" && (load.data.projects === 0 ? <Empty support={support} /> : <Overview data={load.data} support={support} />)}
    </DashboardShell>
  );
}

/** The header's one-line summary: "2 projects · 549 ha screened · 60% eligible · 1 report ready". */
export function summary(d: DashboardData): string {
  const parts = [`${d.projects} ${d.projects === 1 ? "project" : "projects"}`, `${formatNumber(d.assessedHa)} ha screened`];
  if (d.eligibleHa + d.notEligibleHa > 0) parts.push(`${formatPct(d.eligiblePct)} eligible`);
  parts.push(`${d.reportsReady} ${d.reportsReady === 1 ? "report" : "reports"} ready`);
  return parts.join(" · ");
}

function Overview({ data, support }: { data: DashboardData; support: string }) {
  const perHa = data.eligibleHa > 0 ? data.carbon.avg / data.eligibleHa : 0;
  return (
    <>
      <dl className="dash-band">
        <Figure label="Projects" value={formatNumber(data.projects)} note={`${formatNumber(data.analyses)} analyses completed`} />
        <Figure label="Area screened" value={formatNumber(data.assessedHa)} unit="ha" />
        <Figure
          label="Eligible area"
          value={formatNumber(data.eligibleHa)}
          unit="ha"
          note={data.assessedHa > 0 ? `${formatPct(data.eligiblePct)} of screened` : undefined}
          meter={data.assessedHa > 0 ? Math.min(data.eligiblePct, 100) : undefined}
        />
        <Figure
          label="Expected carbon"
          value={formatTonnes(data.carbon.avg)}
          unit="tCO₂e"
          note={perHa > 0 ? `${formatNumber(perHa)} t per eligible ha` : "Awaiting carbon analysis"}
        />
        <Figure label="Reports ready" value={formatNumber(data.reportsReady)} unit={`of ${formatNumber(data.projects)}`} />
      </dl>

      <div className="dash-grid is-main">
        <div className="dash-stack">
          <Projects data={data} />
          <CarbonOutlook points={data.carbonByYear} />
        </div>
        <div className="dash-stack is-side">
          <Section title="Study progress" sub="Each analysis step, across your projects">
            <StepProgress steps={data.steps} projects={data.projects} />
          </Section>
          <Section title="Eligibility" sub="By area, from each project's latest analysis">
            <AreaSplit eligible={data.eligibleHa} notEligible={data.notEligibleHa} notAssessed={data.notAssessedHa} />
          </Section>
        </div>
      </div>

      <Actions support={support} />
    </>
  );
}

function Projects({ data }: { data: DashboardData }) {
  const more = data.projects - data.recent.length;
  return (
    <Section
      title="Your projects"
      sub={more > 0 ? `The ${data.recent.length} most recent of ${data.projects}` : undefined}
      action={
        <Link className="dash-link" href="/projects-list">
          View all
        </Link>
      }
    >
      <div className="dash-table-wrap">
        <table className="dash-table is-projects">
          <thead>
            <tr>
              <th scope="col">Project</th>
              <th scope="col" className="is-num">
                Area
              </th>
              <th scope="col">Eligible</th>
              <th scope="col" className="is-num">
                Carbon
              </th>
              <th scope="col">Study</th>
              <th scope="col">Report</th>
            </tr>
          </thead>
          <tbody>
            {data.recent.map((p) => (
              <tr key={p.id || p.name}>
                <th scope="row">
                  {p.id ? (
                    <Link className="dash-project" href={`/project/${encodeURIComponent(p.id)}`}>
                      {p.name}
                    </Link>
                  ) : (
                    <span className="dash-project">{p.name}</span>
                  )}
                  <span className="dash-project-meta">
                    {p.type} · {p.country}
                  </span>
                </th>
                <td className="is-num">{formatNumber(p.hectares)} ha</td>
                <td>
                  {p.eligiblePct === null ? (
                    <span className="dash-muted">Pending</span>
                  ) : (
                    <span className="dash-meter-cell">
                      <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="dash-meter" aria-hidden="true">
                        <rect x="0" y="0" width="100" height="6" className="dash-track" />
                        <rect x="0" y="0" width={Math.min(Math.max(p.eligiblePct, 0), 100)} height="6" className="dash-fill is-eligible" />
                      </svg>
                      {formatPct(p.eligiblePct)}
                    </span>
                  )}
                </td>
                <td className="is-num">{p.carbon === null ? <span className="dash-muted">Pending</span> : <>{formatTonnes(p.carbon)} t</>}</td>
                <td>
                  <StepStrip steps={p.steps} />
                </td>
                <td>
                  <span className={`dash-status is-${p.status.toLowerCase()}`}>{statusLabel(p.status)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <StateKey />
    </Section>
  );
}

/** The cumulative carbon chart with its milestones. ``across``: whose ("your projects"); ``empty``: when none. Also on
 * the customer's overview (src/components/account/AccountHomeView.tsx). */
export function CarbonOutlook({
  points,
  across = "your projects",
  empty = "No carbon estimate yet. It appears here when a project\u2019s carbon analysis finishes.",
}: {
  points: CarbonPoint[];
  across?: string;
  empty?: string;
}) {
  if (!points.length) {
    return (
      <Section title="Carbon outlook">
        <p className="dash-muted">{empty}</p>
      </Section>
    );
  }
  const last = points[points.length - 1];
  const milestones = [10, 20]
    .map((year) => points.find((p) => p.year === year))
    .filter((p): p is CarbonPoint => p !== undefined && p.year < last.year);
  return (
    <Section title="Carbon outlook" sub={`Cumulative removal across ${across}, project year 1 to ${last.year}`}>
      <div className="dash-outlook">
        <div className="dash-outlook-side">
          <dl className="dash-outlook-figures">
            {[...milestones, last].map((p) => (
              <div key={p.year}>
                <dt>By year {p.year}</dt>
                <dd>
                  {formatTonnes(p.avg)} <span>tCO₂e</span>
                </dd>
                <dd className="dash-outlook-range">
                  range {formatTonnes(p.low)}–{formatTonnes(p.high)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="dash-outlook-note">Line: expected removal. Band: low to high estimate.</p>
        </div>
        <CarbonChart points={points} />
      </div>
    </Section>
  );
}

function Actions({ support }: { support: string }) {
  return (
    <ul className="dash-actions" aria-label="Next steps">
      <li>
        <span>
          <strong>Screen a new area.</strong> Upload a boundary; we check eligibility, carbon and risk.
        </span>
        <Link className="dash-btn is-solid is-small" href="/projects/new">
          New project
        </Link>
      </li>
      <li>
        <span>
          <strong>Your reports.</strong> Read, download and share them.
        </span>
        <a className="dash-btn is-small" href="/reports">
          View reports
        </a>
      </li>
      <li>
        <span>
          <strong>Questions on a result?</strong> Our team will help.
        </span>
        <a className="dash-btn is-small" href={`mailto:${support}`}>
          Email us
        </a>
      </li>
    </ul>
  );
}

function Empty({ support }: { support: string }) {
  return (
    <>
      <div className="dash-card dash-empty">
        <h2 className="dash-card-title">No projects yet</h2>
        <p>Upload your first project boundary. Your overview fills in as the eligibility, land use, soil, climate, species and carbon analyses finish.</p>
        <Link className="dash-btn is-solid" href="/projects/new">
          New project
        </Link>
      </div>
      <Actions support={support} />
    </>
  );
}

export function Section({ title, sub, action, children }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <div>
          <h2 className="dash-card-title">{title}</h2>
          {sub && <p className="dash-card-sub">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Figure({ label, value, unit, note, meter }: { label: string; value: string; unit?: string; note?: string; meter?: number }) {
  return (
    <div className="dash-figure">
      <dt>{label}</dt>
      <dd className="dash-figure-value">
        {value}
        {unit && <span> {unit}</span>}
      </dd>
      {meter !== undefined && (
        <dd className="dash-figure-meter" aria-hidden="true">
          <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="dash-meter">
            <rect x="0" y="0" width="100" height="4" className="dash-track" />
            <rect x="0" y="0" width={meter} height="4" className="dash-fill is-eligible" />
          </svg>
        </dd>
      )}
      {note && <dd className="dash-figure-note">{note}</dd>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="dash-skeleton" aria-busy="true" aria-live="polite">
      <span className="fe-visually-hidden">Loading your overview…</span>
      <div className="dash-band is-ghost" />
      <div className="dash-grid is-main">
        <div className="dash-card is-ghost" />
        <div className="dash-card is-ghost" />
      </div>
    </div>
  );
}
