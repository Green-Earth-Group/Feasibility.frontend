"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { CarbonChart, CountryBars, EligibilityDonut } from "@/components/dashboard/Charts";
import { DashboardShell, IconPlus } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import {
  type Account,
  type DashboardData,
  formatNumber,
  formatPct,
  formatTonnes,
  readAccount,
  readStats,
  statusLabel,
} from "@/lib/dashboard";

/**
 * GET /dashboard for a client: the portfolio at a glance. The figures come from GET /api/project/stats (each
 * project's latest completed analysis), the side card's name from GET /api/auth/me, both through this app's own
 * origin with the sign-in cookie. A session that ended while the page was open goes to the sign-in page and back.
 */
export interface DashboardViewProps {
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
}

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; data: DashboardData };

export function DashboardView({ support, privacyUrl, fetcher }: DashboardViewProps) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [account, setAccount] = useState<Account | null>(null);

  const refresh = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      const body = await apiFetch("/api/project/stats", {}, fetcher);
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
    apiFetch("/api/auth/me", {}, fetcher)
      .then((body) => setAccount(readAccount(body.data)))
      .catch(() => setAccount(null));
  }, [refresh, fetcher]);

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
          <a className="dash-btn is-solid" href="/projects-list">
            <IconPlus /> New project
          </a>
        </>
      }
    >
      <div className="dash-head">
        <h1 className="dash-title">Overview</h1>
        <p className="dash-sub">Your projects&rsquo; feasibility at a glance</p>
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

function Overview({ data, support }: { data: DashboardData; support: string }) {
  const years = data.carbonByYear.length ? data.carbonByYear[data.carbonByYear.length - 1].year : 0;
  return (
    <>
      <ul className="dash-kpis" aria-label="Headline figures">
        <Kpi icon="projects" value={formatNumber(data.projects)} label={data.projects === 1 ? "Project" : "Projects"} />
        <Kpi icon="area" value={formatNumber(data.assessedHa)} unit="ha" label="Area assessed" />
        <Kpi
          icon="eligible"
          value={formatNumber(data.eligibleHa)}
          unit="ha"
          label="Eligible area"
          note={data.assessedHa > 0 ? `${formatPct(data.eligiblePct)} of assessed` : undefined}
        />
        <Kpi
          icon="carbon"
          value={formatTonnes(data.carbon.avg)}
          unit="tCO₂e"
          label="Carbon potential"
          note={data.carbon.high > 0 ? `${formatTonnes(data.carbon.low)}–${formatTonnes(data.carbon.high)} range` : undefined}
        />
        <Kpi icon="analyses" value={formatNumber(data.analyses)} label="Analyses completed" />
      </ul>

      <div className="dash-grid is-two">
        <Section title="Eligibility by area" sub="From each project's latest eligibility analysis">
          <EligibilityDonut eligible={data.eligibleHa} notEligible={data.notEligibleHa} notAssessed={data.notAssessedHa} />
        </Section>
        <Section title="Projects by country" sub="Where your projects are">
          {data.byCountry.length ? <CountryBars rows={data.byCountry} /> : <p className="dash-muted">No locations yet.</p>}
        </Section>
      </div>

      <Section
        title="Carbon removal over the crediting period"
        sub={
          years
            ? `Cumulative tonnes CO₂e across your projects, year 1 to ${years} of each project`
            : "Shown once a carbon analysis is complete"
        }
      >
        {data.carbonByYear.length ? (
          <CarbonChart points={data.carbonByYear} />
        ) : (
          <p className="dash-muted">No carbon estimate yet. It appears here when a project&rsquo;s carbon analysis finishes.</p>
        )}
      </Section>

      <Section
        title="Recent projects"
        action={
          <a className="dash-link" href="/projects-list">
            View all
          </a>
        }
      >
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Project</th>
                <th scope="col">Type</th>
                <th scope="col">Country</th>
                <th scope="col" className="is-num">
                  Area
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((p) => (
                <tr key={p.id || p.name}>
                  <td>
                    {p.id ? (
                      <a className="dash-link is-strong" href={`/project/${encodeURIComponent(p.id)}`}>
                        {p.name}
                      </a>
                    ) : (
                      p.name
                    )}
                  </td>
                  <td>{p.type}</td>
                  <td>{p.country}</td>
                  <td className="is-num">{formatNumber(p.hectares)} ha</td>
                  <td>
                    <span className={`dash-status is-${p.status.toLowerCase()}`}>{statusLabel(p.status)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Actions support={support} />
    </>
  );
}

function Actions({ support }: { support: string }) {
  return (
    <ul className="dash-grid is-three dash-actions" aria-label="Next steps">
      <li className="dash-card dash-action">
        <h2 className="dash-card-title">Start a feasibility study</h2>
        <p>Upload a boundary and we screen it for eligibility, carbon potential and risk.</p>
        <a className="dash-btn is-solid" href="/projects-list">
          New project
        </a>
      </li>
      <li className="dash-card dash-action">
        <h2 className="dash-card-title">Your reports</h2>
        <p>Read, download and share the feasibility reports for your projects.</p>
        <a className="dash-btn" href="/reports">
          View reports
        </a>
      </li>
      <li className="dash-card dash-action">
        <h2 className="dash-card-title">Talk to an expert</h2>
        <p>Questions about a result or the next step? Our team will help.</p>
        <a className="dash-btn" href={`mailto:${support}`}>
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
        <p>Start your first feasibility study: upload a project boundary and your overview fills in as the analyses finish.</p>
        <a className="dash-btn is-solid" href="/projects-list">
          New project
        </a>
      </div>
      <Actions support={support} />
    </>
  );
}

function Section({ title, sub, action, children }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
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

type KpiIcon = "projects" | "area" | "eligible" | "carbon" | "analyses";

function Kpi({ icon, value, unit, label, note }: { icon: KpiIcon; value: string; unit?: string; label: string; note?: string }) {
  return (
    <li className="dash-kpi">
      <KpiGlyph name={icon} />
      <p className="dash-kpi-value">
        {value}
        {unit && <span className="dash-kpi-unit"> {unit}</span>}
      </p>
      <p className="dash-kpi-label">{label}</p>
      {note && <p className="dash-kpi-note">{note}</p>}
    </li>
  );
}

function KpiGlyph({ name }: { name: KpiIcon }) {
  const paths: Record<KpiIcon, ReactNode> = {
    projects: (
      <>
        <path d="M4 20V9l8-5 8 5v11" />
        <path d="M9 20v-6h6v6" />
      </>
    ),
    area: (
      <>
        <path d="M4 7l5-3 6 3 5-3v13l-5 3-6-3-5 3V7z" />
        <path d="M9 4v13M15 7v13" />
      </>
    ),
    eligible: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M8.5 12.5l2.5 2.5 4.5-5" />
      </>
    ),
    carbon: (
      <>
        <path d="M12 20c-4 0-7-3-7-7 0-5 7-9 7-9s7 4 7 9c0 4-3 7-7 7z" />
        <path d="M12 20v-8M12 15l-3-2M12 13l3-2" />
      </>
    ),
    analyses: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 7.5V12l3 2" />
      </>
    ),
  };
  return (
    <span className={`dash-kpi-icon is-${name}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" focusable="false">
        {paths[name]}
      </svg>
    </span>
  );
}

function Skeleton() {
  return (
    <div className="dash-skeleton" aria-busy="true" aria-live="polite">
      <span className="fe-visually-hidden">Loading your overview…</span>
      <div className="dash-kpis">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="dash-kpi is-ghost" />
        ))}
      </div>
      <div className="dash-grid is-two">
        <div className="dash-card is-ghost" />
        <div className="dash-card is-ghost" />
      </div>
    </div>
  );
}
