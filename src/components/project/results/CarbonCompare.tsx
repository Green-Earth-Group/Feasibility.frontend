"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { AnalysisDoc, ProjectData } from "../data";
import { message, settle } from "@/lib/report/runs";
import { subscribe } from "@/lib/realtime";

/**
 * Carbon study comparison (templates/components/project_detail_carbon_compare.html + static/js/carbon_compare.js).
 * Styles: public/static/css/inline/project_detail_carbon_compare-1.css (all scoped under #ccOverlay / cc-).
 * Rendered while open: the parent mounts it in place of the original's `.open` class.
 */
const MILESTONES = [10, 20, 40] as const;
const M = 1e6;
const POLL_MS = 5000;
const PAD = { l: 54, r: 18, t: 18, b: 34 };
const W = 820;
const H = 380;

export type Study = Record<string, any> & { id: string; study_label?: string; status?: string; is_baseline?: boolean; is_selected?: boolean; stale?: boolean; area_ha?: number; stats?: Record<string, any>; colorIdx: number; visible: boolean };

const records = (s: Study): Record<string, any>[] => (s.stats && s.stats.annual_records) || [];
function recAt(s: Study, year: number) {
  const rs = records(s);
  if (!rs.length) return null;
  const exact = rs.find((r) => r.year === year);
  if (exact) return exact;
  let best: Record<string, any> | null = null;
  rs.forEach((r) => { if (r.year <= year && (!best || r.year > best.year)) best = r; });
  return best as Record<string, any> | null;
}
const cumAvgMt = (s: Study, y: number) => { const r = recAt(s, y); return r ? (r.cum_avg || 0) / M : null; };
const isDone = (s: Study) => s.status === "Completed" && records(s).length > 0;
const maxYearOf = (s: Study) => { const rs = records(s); return rs.length ? rs[rs.length - 1].year : s.projection_years || 40; };
const color = (i: number) => `var(--cc-s${i % 4})`;

function niceMax(v: number) {
  if (!v || v <= 0) return 1;
  v *= 1.08;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

const ICON_CHECK = <svg viewBox="0 0 14 14" fill="none"><path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const ICON_REFRESH = <svg viewBox="0 0 16 16" fill="none"><path d="M13 8a5 5 0 1 1-1.46-3.54M13 3v2.5h-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const ICON_WARN = <svg viewBox="0 0 16 16" fill="none"><path d="M8 1.5l6.5 12H1.5L8 1.5z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /><path d="M8 6v3.2M8 11.4v.01" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>;

function CompareChart({ studies, year, bands }: { studies: Study[]; year: number; bands: boolean }) {
  const plotted = studies.filter((s) => isDone(s) && s.visible);
  const maxYear = Math.max(40, ...studies.map(maxYearOf));
  let peak = 0;
  plotted.forEach((s) => { const r = recAt(s, maxYearOf(s)); if (r) peak = Math.max(peak, (bands ? r.cum_high : r.cum_avg) / M); });
  const YMAX = niceMax(peak);
  const xOf = (yr: number) => PAD.l + (yr / maxYear) * (W - PAD.l - PAD.r);
  const yOf = (v: number) => H - PAD.b - (v / YMAX) * (H - PAD.t - PAD.b);
  const els: ReactNode[] = [];
  for (let i = 0; i <= 5; i++) {
    const val = (YMAX * i) / 5, y = yOf(val);
    els.push(<line key={`g${i}`} x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} style={{ stroke: "var(--cc-grid)" }} strokeWidth="1" />);
    els.push(<text key={`gt${i}`} x={PAD.l - 8} y={y + 3.5} textAnchor="end" fontSize="10" style={{ fill: "var(--cc-muted)" }}>{YMAX < 5 ? val.toFixed(1) : Math.round(val)}</text>);
  }
  for (let i = 0; i <= 4; i++) {
    const yr = Math.round((maxYear * i) / 4);
    els.push(<text key={`x${i}`} x={xOf(yr)} y={H - PAD.b + 18} textAnchor="middle" fontSize="10" style={{ fill: "var(--cc-muted)" }}>{yr}</text>);
  }
  els.push(<text key="xl" x={(PAD.l + W - PAD.r) / 2} y={H - 2} textAnchor="middle" fontSize="10" style={{ fill: "var(--cc-muted)" }}>Year</text>);
  els.push(<text key="yl" transform="rotate(-90)" x={-(PAD.t + (H - PAD.b)) / 2} y="13" textAnchor="middle" fontSize="10" style={{ fill: "var(--cc-muted)" }}>MtCO₂e</text>);
  if (bands)
    plotted.forEach((s) => {
      const rs = records(s);
      const up = rs.map((r) => `${xOf(r.year)},${yOf(r.cum_high / M)}`);
      const lo = rs.slice().reverse().map((r) => `${xOf(r.year)},${yOf(r.cum_low / M)}`);
      els.push(<polygon key={`b${s.id}`} points={up.concat(lo).join(" ")} style={{ fill: color(s.colorIdx) }} opacity="0.10" />);
    });
  if (year && year <= maxYear) {
    const mx = xOf(year);
    els.push(<line key="ms" x1={mx} y1={PAD.t} x2={mx} y2={H - PAD.b} style={{ stroke: "var(--cc-muted)" }} strokeWidth="1" strokeDasharray="4 4" opacity="0.6" />);
  }
  plotted.forEach((s) => {
    const c = color(s.colorIdx), rs = records(s);
    els.push(<polyline key={`l${s.id}`} points={rs.map((r) => `${xOf(r.year)},${yOf(r.cum_avg / M)}`).join(" ")} fill="none" style={{ stroke: c }} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />);
    const last = rs[rs.length - 1];
    els.push(<circle key={`e${s.id}`} cx={xOf(last.year)} cy={yOf(last.cum_avg / M)} r="3.4" style={{ fill: c }} />);
    const mr = year <= maxYearOf(s) ? recAt(s, year) : null;
    if (mr) els.push(<circle key={`m${s.id}`} cx={xOf(mr.year)} cy={yOf(mr.cum_avg / M)} r="3.2" style={{ fill: "var(--cc-surface)", stroke: c }} strokeWidth="2" />);
  });
  return <svg id="ccChart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cumulative carbon sequestration by growth model">{els}</svg>;
}

export function CarbonCompare({
  project,
  studies: initial,
  onClose,
  onNewStudy,
  onSelected,
  fetcher = fetch,
}: {
  project: ProjectData;
  /** The studies the page already holds (board().studies); shown while the fresh list loads. */
  studies: AnalysisDoc[];
  admin?: boolean;
  onClose: () => void;
  /** Opens the carbon run form in study mode (POST /api/analysis/add-carbon-study), as the original's New Study does. */
  onNewStudy?: () => void;
  /** The page lays the chosen study over the Carbon card (the original updates window.ANALYSES / PROJECT_DATA). */
  onSelected?: (study: Study | null) => void;
  fetcher?: typeof fetch;
}) {
  void initial;
  const pid = project._id;
  const [studies, setStudies] = useState<Study[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [year, setYear] = useState(40);
  const [bands, setBands] = useState(false);
  const [working, setWorking] = useState(false);
  const [hasReport, setHasReport] = useState(!!project.intro_report_md);
  const [reportBuiltWith, setReportBuiltWith] = useState<string | null | undefined>(undefined);
  const [toast, setToast] = useState<{ msg: string; spinning: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const busyRef = useRef(false);

  const say = useCallback((msg: string, spinning: boolean) => {
    setToast({ msg, spinning });
    clearTimeout(toastTimer.current);
    if (!spinning) toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const selectedId = (list: Study[]) => list.find((s) => s.is_selected)?.id ?? list.find((s) => s.is_baseline)?.id ?? null;

  const fetchStudies = useCallback(async () => {
    const res = await fetcher(`/api/analysis/carbon-studies?project_id=${pid}`, { headers: {} });
    if (!res.ok) throw new Error(`Could not load carbon studies (${res.status})`);
    const got: any[] = (await res.json())?.data?.studies || [];
    setStudies((prev) => {
      const vis: Record<string, boolean> = {};
      prev.forEach((s) => { vis[s.id] = s.visible; });
      const next = got.map((s, i) => ({ ...s, colorIdx: i, visible: vis[s.id] !== undefined ? vis[s.id] : true })) as Study[];
      setReportBuiltWith((r) => (r === undefined ? selectedId(next) : r));
      return next;
    });
  }, [fetcher, pid]);

  const refresh = useCallback(async () => {
    try {
      await fetchStudies();
      setLoadError(false);
    } catch (e) {
      console.error(e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [fetchStudies]);

  useEffect(() => { refresh(); }, [refresh]);

  // Polls while a study runs (the original also follows the live socket; this view polls only).
  const running = studies.filter((s) => s.status === "Pending" || s.status === "Running").length;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => { fetchStudies().catch(() => undefined); }, POLL_MS);
    return () => clearInterval(t);
  }, [running, fetchStudies]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  async function selectStudy(id: string) {
    if (busyRef.current) return;
    const st = studies.find((s) => s.id === id);
    if (!st || st.is_selected) return;
    busyRef.current = true;
    const prevSelected = selectedId(studies);
    setStudies((l) => l.map((s) => ({ ...s, is_selected: s.id === id })));
    onSelected?.(st);
    say(`Selecting “${st.study_label}”…`, true);
    try {
      const res = await fetcher("/api/analysis/carbon-study/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: pid, study_id: id }),
      });
      if (!res.ok) throw new Error("select failed");
      say(`“${st.study_label}” selected for the report`, false);
    } catch {
      setStudies((l) => l.map((s) => ({ ...s, is_selected: s.id === prevSelected })));
      onSelected?.(studies.find((s) => s.id === prevSelected) ?? null);
      say("Could not update the report selection", false);
    } finally {
      busyRef.current = false;
    }
  }

  async function deleteStudy(id: string) {
    if (!confirm("Remove this carbon study?")) return;
    try {
      const res = await fetcher(`/api/analysis/carbon-study/${id}`, { method: "DELETE", headers: {} });
      if (res.status === 409) { say("The report uses this study: select another study first", false); return; }
      if (!res.ok) throw new Error("delete failed");
      say("Study removed", false);
      await refresh();
    } catch {
      say("Could not remove study", false);
    }
  }

  async function updateReport() {
    if (busyRef.current) return;
    busyRef.current = true;
    setWorking(true);
    try {
      const res = hasReport
        ? await fetcher(`/api/report/regenerate-carbon/${pid}`, { method: "POST", headers: {} })
        : await fetcher(`/api/report/generate-report/${pid}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      // The update runs in the background (202 with a run, or 409 when one is already running): follow it to its end.
      const finished = await settle(res, { projectId: pid, fetcher, subscribe });
      if (!finished && !res.ok) throw new Error(message(await res.json().catch(() => ({})), "Report update failed"));
      setReportBuiltWith(selectedId(studies));
      setHasReport(true);
      say("Report updated", false);
    } catch (e) {
      say((e as Error).message || "Could not update the report", false);
    } finally {
      busyRef.current = false;
      setWorking(false);
    }
  }

  const done = studies.filter(isDone);
  const base = studies.find((s) => s.is_baseline && isDone(s));
  const baseFinal = base ? cumAvgMt(base, maxYearOf(base)) : null;
  const sel = studies.find((s) => s.id === selectedId(studies));
  const selLabel = sel ? sel.study_label : "selected study";
  const hl = (col: number) => (year === col ? "cc-hl" : undefined);
  const muted = { color: "var(--cc-muted)" };

  let syncInfo: ReactNode, syncCls = "cc-sync-info stale", btn: ReactNode, btnDisabled = false;
  if (working) {
    syncInfo = <><span className="cc-sync-ico">{ICON_REFRESH}</span><span className="cc-sync-txt"><b>Updating report…</b><small>Regenerating introduction, methodology, carbon &amp; conclusion sections</small></span></>;
    btn = <><span className="cc-spin" /> Updating…</>;
    btnDisabled = true;
  } else if (!hasReport) {
    syncInfo = <><span className="cc-sync-ico">{ICON_WARN}</span><span className="cc-sync-txt"><b>No report generated yet</b><small>Will use “{selLabel}” for the carbon section</small></span></>;
    btn = <>{ICON_REFRESH} Generate report</>;
  } else if (selectedId(studies) === reportBuiltWith) {
    syncCls = "cc-sync-info ok";
    syncInfo = <><span className="cc-sync-ico">{ICON_CHECK}</span><span className="cc-sync-txt"><b>Report is up to date</b><small>Built with “{selLabel}”</small></span></>;
    btn = <>{ICON_REFRESH} Update report</>;
    btnDisabled = true;
  } else {
    syncInfo = <><span className="cc-sync-ico">{ICON_WARN}</span><span className="cc-sync-txt"><b>Report is out of date</b><small>Selected “{selLabel}” — update to apply it</small></span></>;
    btn = <>{ICON_REFRESH} Update report</>;
  }

  return (
    <>
      <div id="ccOverlay" className="open" role="dialog" aria-modal="true" aria-labelledby="ccTitle" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="cc-panel">
          <div className="cc-head">
            <div>
              <p className="cc-eyebrow">Carbon Sequestration</p>
              <h2 className="cc-title" id="ccTitle">Study Comparison — <span id="ccProjName">{project.project_name || "Project"}</span></h2>
              <p className="cc-sub">Compare projected carbon sequestration across growth models. The IPCC Tier-1 study runs automatically and stays the report’s official basis; add other methods here to explore how projections differ.</p>
            </div>
            <button className="cc-close" onClick={onClose} aria-label="Close comparison">
              <svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
          </div>
          <div className="cc-body">
            <div className="cc-toolbar">
              <button className="cc-btn-primary" id="ccNewStudyBtn" onClick={() => { onClose(); onNewStudy?.(); }}>
                <svg viewBox="0 0 20 20" fill="none"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                New Study
              </button>
              <label className="cc-toggle"><input type="checkbox" id="ccBandToggle" checked={bands} onChange={(e) => setBands(e.target.checked)} /> Show uncertainty range</label>
              <div className="cc-spacer" />
              <span style={{ fontSize: "0.77rem", color: "var(--cc-muted)" }}>Milestone year</span>
              <div className="cc-yearseg" id="ccYearSeg" role="group" aria-label="Milestone year">
                {MILESTONES.map((y) => <button key={y} data-year={y} className={year === y ? "active" : undefined} onClick={() => setYear(y)}>Yr {y}</button>)}
              </div>
            </div>
            <div className="cc-card">
              <div className="cc-card-head">
                <span className="cc-card-title">Cumulative carbon sequestration</span>
                <span className="cc-card-unit">MtCO₂e · 40-year projection</span>
              </div>
              <div className="cc-chart-shell"><CompareChart studies={studies} year={year} bands={bands} /></div>
              <div className="cc-legend" id="ccLegend">
                {done.map((s) => (
                  <button key={s.id} className="cc-chip" data-id={s.id} aria-pressed={s.visible} onClick={() => setStudies((l) => l.map((x) => (x.id === s.id ? { ...x, visible: !x.visible } : x)))}>
                    <span className="cc-dot" style={{ background: color(s.colorIdx) }} />{s.study_label}
                    {s.is_baseline && <span className="cc-def">default</span>}
                  </button>
                ))}
                {running > 0 && <span className="cc-chip cc-chip-run"><span className="cc-spin" />{running} running…</span>}
              </div>
              <div className={`cc-loading${loading ? " show" : ""}`} id="ccLoading"><span className="cc-spin cc-spin-lg" /><span>Loading carbon studies…</span></div>
            </div>
            <div className="cc-card">
              <div className="cc-card-head">
                <span className="cc-card-title">Model comparison</span>
                <span className="cc-card-unit">Cumulative MtCO₂e at each milestone · Δ vs IPCC baseline</span>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table className="cc-table" id="ccTable">
                  <thead>
                    <tr>
                      <th>Study</th><th>Eligible area</th>
                      {MILESTONES.map((y) => <th key={y} data-col={y} className={hl(y)}>Yr {y}</th>)}
                      <th>vs baseline</th><th className="cc-in-th">In report</th><th />
                    </tr>
                  </thead>
                  <tbody id="ccTableBody">
                    {loading ? (
                      <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--cc-muted)", padding: "1.6rem" }}><span className="cc-spin" style={{ display: "inline-block", verticalAlign: -2, marginRight: 8 }} />Loading carbon studies…</td></tr>
                    ) : loadError ? (
                      <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--cc-muted)", padding: "1.4rem" }}>Unable to load studies. Please try again.</td></tr>
                    ) : !studies.length ? (
                      <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--cc-muted)", padding: "1.4rem" }}>No carbon studies yet.</td></tr>
                    ) : (
                      studies.map((s) => {
                        const dot = <span className="cc-dot" style={{ background: color(s.colorIdx) }} />;
                        const del = s.is_baseline || s.is_selected ? null : <button className="cc-del" title="Remove study" data-del={s.id} onClick={() => deleteStudy(s.id)}>✕</button>;
                        if (!isDone(s))
                          return (
                            <tr key={s.id}>
                              <td><span className="cc-study-cell">{dot}{s.study_label}</span></td>
                              <td colSpan={5} style={muted}>
                                {s.status === "Failed" ? <span style={{ color: "var(--cc-danger)" }}>Failed</span> : <span style={muted}><span className="cc-spin" style={{ display: "inline-block", verticalAlign: -1 }} /> {s.status || "Pending"}…</span>}
                              </td>
                              <td className="cc-in-cell"><span className="cc-in-muted">—</span></td>
                              <td className="cc-actions-cell">{del}</td>
                            </tr>
                          );
                        let delta = <span className="cc-delta base">—</span>;
                        if (!s.is_baseline && baseFinal) {
                          const pct = ((cumAvgMt(s, maxYearOf(s))! / baseFinal) - 1) * 100;
                          delta = <span className="cc-delta up">{pct >= 0 ? "+" : ""}{pct.toFixed(0)}%</span>;
                        }
                        const inReport = s.is_selected ? (
                          <span className="cc-badge-sel" title="This study is used in the report">{ICON_CHECK} In report{s.is_baseline ? " · default" : ""}{s.stale ? " · stale" : ""}</span>
                        ) : s.stale ? (
                          <span className="cc-in-muted" title="The species shortlist was re-run after this study: set the study up again">Stale</span>
                        ) : (
                          <button className="cc-use-btn" data-select={s.id} title="Use this study in the report" onClick={() => selectStudy(s.id)}>Use in report</button>
                        );
                        return (
                          <tr key={s.id} className={s.is_selected ? "cc-row-selected" : ""}>
                            <td><span className="cc-study-cell">{dot}{s.study_label}</span></td>
                            <td>{s.area_ha != null ? `${Number(s.area_ha).toLocaleString(undefined, { maximumFractionDigits: 0 })} ha` : "—"}</td>
                            {MILESTONES.map((y) => {
                              if (maxYearOf(s) < y) return <td key={y} className={hl(y)}>—</td>;
                              const v = cumAvgMt(s, y);
                              return <td key={y} className={hl(y)}>{v != null ? v.toFixed(2) : "—"}</td>;
                            })}
                            <td>{delta}</td>
                            <td className="cc-in-cell">{inReport}</td>
                            <td className="cc-actions-cell">{del}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {done.length > 0 && (
                <div className="cc-sync-bar" id="ccSyncBar">
                  <div className={syncCls} id="ccSyncInfo">{syncInfo}</div>
                  <button className="cc-sync-btn" id="ccSyncBtn" disabled={btnDisabled} onClick={updateReport}>{btn}</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <div id="ccToast" className={toast ? "show" : undefined} role="status">
        {toast && <>{toast.spinning ? <span className="cc-spin" /> : <span>✓</span>}<span>{toast.msg}</span></>}
      </div>
    </>
  );
}
