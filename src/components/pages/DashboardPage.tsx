"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NewProjectModal, type MethodOverrideSettings, type NewProjectHandle } from "@/components/forms/NewProjectModal";
import { STATUS, countryBars, eligibility, ha, hectareText, readStats, topbarDate, type Stats } from "@/components/dashboard/overview";
import type { Identity } from "@/components/workspace/identity";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

/** /dashboard, the Overview (templates/dashboard.html, components/head.html and dashboard_cards.html). */

/** Counts up to the value in 32 steps of 28 ms, as the original's animateCount. */
function CountUp({ id, target }: { id: string; target: number | null }) {
  const [shown, setShown] = useState<string>("—");
  useEffect(() => {
    if (target === null) return;
    let current = 0;
    const step = target / 32;
    const timer = setInterval(() => {
      current = Math.min(current + step, target);
      setShown(Math.round(current).toLocaleString());
      if (current >= target) clearInterval(timer);
    }, 28);
    return () => clearInterval(timer);
  }, [target]);
  return <div className="stat-value" id={id}>{shown}</div>;
}

type Load = { kind: "loading" } | { kind: "error" } | { kind: "ok"; stats: Stats };

export function DashboardPage({ identity, override, fetcher }: { identity: Identity; override: MethodOverrideSettings | null; fetcher?: typeof fetch }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [counts, setCounts] = useState<Stats["counts"] | null>(null);
  const [subtitle, setSubtitle] = useState("Feasibility.Earth");
  const [badge, setBadge] = useState(identity.projectCount);
  const modal = useRef<NewProjectHandle>(null);

  const refresh = useCallback(async () => {
    setLoad({ kind: "loading" });
    try {
      const res = await (fetcher ?? fetch)("/api/project/stats", { headers: {} });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const stats = readStats(await res.json());
      setCounts(stats.counts);
      setBadge(String(stats.counts.projects));
      setLoad({ kind: "ok", stats });
    } catch {
      setCounts({ projects: 0, analyses: 0, users: 0 });
      setLoad({ kind: "error" });
    }
  }, [fetcher]);

  useEffect(() => {
    setSubtitle(topbarDate());
    void refresh();
  }, [refresh]);

  const stats = load.kind === "ok" ? load.stats : null;
  const ov = stats?.overview;
  const elig = ov ? eligibility(ov.eligibility) : null;
  const p = ov?.portfolio ?? {};

  return (
    <WorkspaceShell
      identity={{ ...identity, projectCount: badge }}
      path="/dashboard"
      title="Overview"
      subtitle={subtitle}
      subtitleId="topbarSub"
      sheets={["dashboardPorted"]}
      actions={
        identity.canCreate ? (
          <button className="btn-primary" onClick={() => modal.current?.open()}>
            <svg viewBox="0 0 20 20" fill="none"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            New Project
          </button>
        ) : (
          // eslint-disable-next-line @next/next/no-html-link-for-pages -- "/" may still be the backend's page: a full load
          <a className="btn-primary btn-link" href="/" data-order-study>
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            Order a study
          </a>
        )
      }
      after={<NewProjectModal ref={modal} override={override} onCreated={() => void refresh()} fetcher={fetcher} />}
    >
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon green">
            <svg viewBox="0 0 20 20" fill="none"><path d="M3 17V7l7-4 7 4v10" stroke="#2e8b57" strokeWidth="1.4" strokeLinejoin="round" /><rect x="7" y="11" width="6" height="6" rx="0.5" stroke="#2e8b57" strokeWidth="1.3" /></svg>
          </div>
          <div className="stat-label">Total Projects</div>
          <CountUp id="statProjects" target={counts?.projects ?? null} />
        </div>
        <div className="stat-card">
          <div className="stat-icon clay">
            <svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="#c8a46e" strokeWidth="1.4" /><path d="M10 6v4l3 3" stroke="#c8a46e" strokeWidth="1.4" strokeLinecap="round" /></svg>
          </div>
          <div className="stat-label">Analyses Completed</div>
          <CountUp id="statAnalyses" target={counts?.analyses ?? null} />
        </div>
        <div className="stat-card">
          <div className="stat-icon teal">
            <svg viewBox="0 0 20 20" fill="none"><path d="M17 14a7 7 0 10-14 0" stroke="#146478" strokeWidth="1.4" strokeLinecap="round" /><circle cx="10" cy="7" r="3" stroke="#146478" strokeWidth="1.4" /></svg>
          </div>
          <div className="stat-label">Registered Users</div>
          <CountUp id="statUsers" target={counts?.users ?? null} />
        </div>
      </div>

      <div className="layout-row">
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h3>Recent Projects</h3>
              <span className="pill" id="tablePill">{stats ? `${stats.counts.projects} total` : "— total"}</span>
            </div>
            <button className="btn-outline db-viewall" onClick={() => window.location.assign("/projects-list")}>View all</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Project</th><th>Type</th><th>Country</th><th>Hectares</th><th>Analysis Status</th></tr>
              </thead>
              <tbody id="projectsBody">
                {load.kind === "loading" && <tr><td colSpan={5} className="db-msg">Loading projects…</td></tr>}
                {load.kind === "error" && <tr><td colSpan={5} className="db-msg">Unable to load projects. Please refresh or sign in again.</td></tr>}
                {stats && !stats.recent.length && <tr><td colSpan={5} className="db-msg">No projects found — create your first one.</td></tr>}
                {stats?.recent.map((r, i) => {
                  const [dot, label] = STATUS[r.status ?? ""] ?? STATUS.pending;
                  const type = (r.project_type || "").toLowerCase();
                  return (
                    <tr key={r._id || i} onClick={() => window.location.assign(`/project/${r._id || ""}`)}>
                      <td><div className="td-name">{r.project_name || "—"}</div><div className="td-sub">{r.country || ""}</div></td>
                      <td><span className={`type-badge ${type === "afforestation" ? "badge-afforestation" : "badge-reforestation"}`}>{r.project_type || "—"}</span></td>
                      <td className="db-muted">{r.country || "—"}</td>
                      <td className="db-muted-nowrap">{hectareText(r)}</td>
                      <td><span className="status-wrap"><span className={`dot ${dot}`} />{label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="ov-card">
          <h3>Projects by Country</h3>
          <p className="ov-sub">Top locations by project count</p>
          <div className="ov-country-list" id="ovCountryList">
            {ov &&
              (ov.by_country?.length ? (
                countryBars(ov.by_country).map((c) => (
                  <div className="ov-co-row" key={c.country}>
                    <span>{c.country}</span>
                    <span className="ov-co-count">{c.count}</span>
                    <div className="ov-co-bar"><span style={{ width: c.width }} /></div>
                  </div>
                ))
              ) : (
                <div className="ov-sub db-none">No projects yet.</div>
              ))}
          </div>
        </div>

        <div className="right-col">
          <div className="ov-card">
            <h3>Eligibility Outcomes</h3>
            <p className="ov-sub">Pre-feasibility screening result</p>
            <div className="ov-donut-wrap">
              {/* The gradient only once the figures are in: set on the live element (CSSOM), never served as a style attribute. */}
              <div className="ov-donut" id="ovDonut" style={elig ? { background: elig.gradient } : undefined}>
                <div className="ov-donut-center"><b id="ovEligPct">{elig?.pct ?? "—"}</b><small>eligible</small></div>
              </div>
              <div className="ov-legend">
                <div><span className="ov-sw db-sw-ok" />Eligible <b id="ovEligible">{elig?.eligible ?? 0}</b></div>
                <div><span className="ov-sw ov-sw-fail" />Not eligible <b id="ovNotEligible">{elig?.notEligible ?? 0}</b></div>
                <div><span className="ov-sw ov-sw-none" />Not assessed <b id="ovNotAssessed">{elig?.notAssessed ?? 0}</b></div>
              </div>
            </div>
          </div>
          <div className="ov-card">
            <h3>Portfolio Impact</h3>
            <p className="ov-sub">Across all assessed projects</p>
            <div className="ov-impact-row"><span className="ov-il">Area assessed</span><span className="ov-iv" id="ovAssessedHa">{ov ? ha(p.assessed_ha) : "—"}</span></div>
            <div className="ov-impact-row">
              <span className="ov-il">Eligible area</span>
              <span className="ov-iv" id="ovEligibleHa">{ov ? <>{ha(p.eligible_ha)}{p.eligible_pct ? <> <small>{p.eligible_pct}%</small></> : null}</> : "—"}</span>
            </div>
            <div className="ov-impact-row">
              <span className="ov-il">Carbon potential</span>
              <span className="ov-iv" id="ovCarbon">{ov ? <>{Number(p.carbon_mtco2e || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} <small>MtCO₂e</small></> : "—"}</span>
            </div>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}
