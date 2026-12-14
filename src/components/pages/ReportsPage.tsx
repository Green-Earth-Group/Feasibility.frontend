"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Identity } from "@/components/workspace/identity";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { FILTERS, bucket, carbon, generated, hectares, listQuery, range, readList, type Bucket, type ReportList } from "@/components/reports/reports";

/** /reports (templates/reports.html): every project's report, one page of the server's list at a time. */
const go = (href: string) => () => window.location.assign(href);

const Dl = () => <svg viewBox="0 0 16 16" fill="none"><path d="M8 2v8M5 7l3 3 3-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /><path d="M3 13h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>;
const Retry = () => <svg viewBox="0 0 16 16" fill="none"><path d="M13 8a5 5 0 1 1-1.46-3.54M13 3v2.5h-2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Arrow = () => <svg viewBox="0 0 16 16" fill="none"><path d="M4 8h8M9 5l3 3-3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;

const PILL: Record<Bucket, string> = { Completed: "ok", Generating: "gen", Failed: "fail", "Not generated": "none" };

function Actions({ b, id }: { b: Bucket; id: string }) {
  if (b === "Completed")
    return (
      <button className="rp-btn primary" onClick={() => window.open(`/project/${id}/print`, "_blank")} title="Download / print PDF">
        <Dl /> Download
      </button>
    );
  if (b === "Generating") return <span className="rp-inprog">In progress…</span>;
  if (b === "Failed")
    return (
      <button className="rp-btn retry" onClick={go(`/project/${id}`)}>
        <Retry /> Regenerate
      </button>
    );
  return (
    <button className="rp-btn" onClick={go(`/project/${id}`)}>
      Generate <Arrow />
    </button>
  );
}

type State = { kind: "loading" } | { kind: "error" } | { kind: "list"; list: ReportList };

export function ReportsPage({ identity, fetcher }: { identity: Identity; fetcher?: typeof fetch }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(
    async (p: number, q: string, f: string) => {
      const mine = ++seq.current; // a slower earlier answer never replaces a newer one
      try {
        const res = await (fetcher ?? fetch)(`/api/report/list?${listQuery(p, q, f)}`, { headers: {} });
        if (!res.ok) throw new Error(`status ${res.status}`);
        const list = readList(await res.json());
        if (mine !== seq.current) return;
        setCounts(list.counts);
        setPage(list.pagination.page || 1);
        setState({ kind: "list", list });
      } catch {
        if (mine === seq.current) setState({ kind: "error" });
      }
    },
    [fetcher],
  );

  useEffect(() => {
    void load(1, "", "all");
    return () => clearTimeout(timer.current);
  }, [load]);

  const choose = (f: string) => {
    setFilter(f);
    void load(1, query, f);
  };
  const search = (q: string) => {
    setQuery(q);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(1, q, filter), 250);
  };
  const pagination = state.kind === "list" ? state.list.pagination : null;
  const pages = Math.max(1, pagination?.pages || 1);
  const step = (n: number) => {
    const next = page + n;
    if (next >= 1 && next <= pages) void load(next, query, filter);
  };

  return (
    <WorkspaceShell
      identity={identity}
      path="/reports"
      title="Feasibility Reports"
      subtitle="Generated feasibility reports across all projects."
      sheets={["reportsInline", "reportsPorted"]}
      actions={
        <button className="btn-primary" onClick={go("/projects-list")}>
          <svg viewBox="0 0 20 20" fill="none"><path d="M3 17V7l7-4 7 4v10" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
          All Projects
        </button>
      }
    >
      <div className="rp-card">
        <div className="rp-toolbar">
          <div className="rp-search">
            <svg viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.4" /><path d="M11 11l3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
            <input id="rpQuery" placeholder="Search project or country…" value={query} onChange={(e) => search(e.target.value)} />
          </div>
          <div className="rp-chips" id="rpChips">
            {state.kind === "list" &&
              FILTERS.map((f) => (
                <button key={f.key} className={`rp-chip ${filter === f.key ? "active" : ""}`} onClick={() => choose(f.key)}>
                  {f.label} <span className="n">{counts[f.key] ?? 0}</span>
                </button>
              ))}
          </div>
        </div>
        <div className="rp-wrap">
          <table className="rp-table">
            <thead>
              <tr>
                <th>Project</th><th>Type</th><th className="r">Eligible area</th><th className="r">Carbon</th>
                <th>Report status</th><th className="r">Generated</th><th className="r">Actions</th>
              </tr>
            </thead>
            <tbody id="rpBody">
              {state.kind === "loading" && <tr><td colSpan={7} className="rp-msg">Loading reports…</td></tr>}
              {state.kind === "error" && <tr><td colSpan={7} className="rp-msg">Unable to load reports. Please refresh or sign in again.</td></tr>}
              {state.kind === "list" && !state.list.data.length && (
                <tr>
                  <td colSpan={7}>
                    <div className="rp-empty">
                      <svg viewBox="0 0 24 24" fill="none"><path d="M6 3h9l3 3v15H6z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /><path d="M15 3v3h3" stroke="currentColor" strokeWidth="1.3" /></svg>
                      <b>No reports found</b>Try a different filter or search term.
                    </div>
                  </td>
                </tr>
              )}
              {state.kind === "list" &&
                state.list.data.map((r) => {
                  const b = bucket(r.report_status);
                  const type = r.project_type || "—";
                  return (
                    <tr key={r._id}>
                      <td><div className="rp-name">{r.project_name || "Untitled"}</div><div className="rp-sub">{r.country || "—"}</div></td>
                      <td><span className={`rp-badge ${/refor/i.test(type) ? "refo" : "affo"}`}>{type}</span></td>
                      <td className="r">{hectares(r.eligible_area_ha)}</td>
                      <td className="r">{carbon(r.carbon_mtco2e)}</td>
                      <td><span className={`rp-pill ${PILL[b]}`}><span className="dot" />{b}</span></td>
                      <td className="r">{generated(r.generated_at)}</td>
                      <td className="r"><div className="rp-actions"><Actions b={b} id={r._id} /></div></td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        <div className="rp-pager" id="rpPager" hidden={!pagination || !pagination.total || pages < 2}>
          <span id="rpRange" aria-live="polite">{pagination ? range(pagination) : ""}</span>
          <span className="rp-actions">
            <button className="rp-btn" id="rpPrev" type="button" disabled={!pagination || pagination.page <= 1} onClick={() => step(-1)}>Previous</button>
            <button className="rp-btn" id="rpNext" type="button" disabled={!pagination || pagination.page >= pages} onClick={() => step(1)}>Next</button>
          </span>
        </div>
      </div>
    </WorkspaceShell>
  );
}
