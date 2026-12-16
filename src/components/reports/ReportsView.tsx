"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";
import { DownloadPdf } from "@/components/projects/DownloadPdf";
import { Pager } from "@/components/projects/ProjectsView";
import { ApiError, apiFetch } from "@/lib/api/client";
import { formatNumber, formatTonnes } from "@/lib/dashboard";
import { formatDate } from "@/lib/projects";
import {
  DEFAULT_REPORT_QUERY,
  FILTERS,
  REPORTS_PAGE_SIZE,
  type ReportBucket,
  type ReportPage,
  type ReportQuery,
  type ReportRow,
  readReportPage,
  reportListPath,
  reportQueryString,
} from "@/lib/reports";

/**
 * GET /reports: every project's feasibility report, newest project first, with its status, its eligible area and
 * carbon estimate. Search by project or country, filter by status (the counts are the server's), page through. A
 * ready report downloads from its row; generating or regenerating one happens on the project's page.
 *
 * Rows come from GET /api/report/list, which lists only the signed-in account's own projects; a session that ended
 * goes to sign-in and back here. The filters live in the page's address (?q=&status=&page=).
 */
export interface ReportsViewProps {
  support: string;
  privacyUrl: string;
  initialQuery?: ReportQuery;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
  /** For tests: how long typing pauses before the search runs. */
  searchDelay?: number;
}

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; data: ReportPage };

const STATUS: Record<ReportBucket, { label: string; tone: string }> = {
  Completed: { label: "Ready", tone: "done" },
  Generating: { label: "In progress", tone: "running" },
  Failed: { label: "Failed", tone: "failed" },
  "Not generated": { label: "Not started", tone: "not_started" },
};

export function ReportsView({ support, privacyUrl, initialQuery = DEFAULT_REPORT_QUERY, fetcher, searchDelay = 300 }: ReportsViewProps) {
  const account = useAccount(fetcher);
  const [query, setQuery] = useState<ReportQuery>(initialQuery);
  const [searchText, setSearchText] = useState(initialQuery.search);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const latest = useRef(0);

  const fetchPage = useCallback(
    async (q: ReportQuery) => {
      const ticket = ++latest.current;
      setLoad((prev) => (prev.state === "ready" ? prev : { state: "loading" }));
      try {
        const body = await apiFetch(reportListPath(q), {}, fetcher);
        if (ticket !== latest.current) return; // an answer to an older query
        setLoad({ state: "ready", data: readReportPage(body) });
      } catch (err) {
        if (ticket !== latest.current) return;
        if (err instanceof ApiError && err.status === 401) {
          window.location.assign(`/login?next=${encodeURIComponent(`/reports${reportQueryString(q)}`)}`);
          return;
        }
        setLoad({ state: "error" });
      }
    },
    [fetcher],
  );

  // Every change of the query fetches its page and puts it in the address.
  useEffect(() => {
    void fetchPage(query);
    window.history.replaceState(window.history.state, "", `/reports${reportQueryString(query)}`);
  }, [query, fetchPage]);

  // The search runs once typing pauses.
  useEffect(() => {
    if (searchText === query.search) return;
    const timer = window.setTimeout(() => setQuery((q) => ({ ...q, search: searchText, page: 1 })), searchDelay);
    return () => window.clearTimeout(timer);
  }, [searchText, query.search, searchDelay]);

  const counts = load.state === "ready" ? load.data.counts : null;
  const filtered = query.search.trim() !== "" || query.status !== "";

  return (
    <DashboardShell
      current="/reports"
      page="Feasibility reports"
      account={account}
      support={support}
      privacyUrl={privacyUrl}
      actions={
        <Link className="dash-btn" href="/projects-list">
          All projects
        </Link>
      }
    >
      <div className="dash-head">
        <h1 className="dash-title">Feasibility reports</h1>
        <p className="dash-sub">{counts ? summary(counts) : "The report of each of your projects"}</p>
      </div>

      <form className="dash-toolbar" role="search" aria-label="Find a report" onSubmit={(e) => e.preventDefault()}>
        <label className="dash-search">
          <span className="fe-visually-hidden">Search by project or country</span>
          <input
            type="search"
            className="dash-input"
            placeholder="Search by project or country"
            maxLength={100}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </label>
      </form>
      <div className="dash-filters" role="group" aria-label="Report status">
        {FILTERS.map((f) => {
          const key = f.key === "all" ? "" : f.key;
          return (
            <button
              key={f.key}
              type="button"
              className="dash-filter"
              aria-pressed={query.status === key}
              onClick={() => setQuery((q) => ({ ...q, status: key, page: 1 }))}
            >
              {f.label}
              {counts && <span className="dash-filter-n">{formatNumber(counts[f.key])}</span>}
            </button>
          );
        })}
      </div>

      {load.state === "loading" && (
        <div className="dash-card is-ghost dash-list-ghost" aria-busy="true">
          <span className="fe-visually-hidden">Loading your reports…</span>
        </div>
      )}
      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load your reports just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void fetchPage(query)}>
            Try again
          </button>
        </div>
      )}
      {load.state === "ready" &&
        (load.data.rows.length === 0 ? (
          filtered ? (
            <div className="dash-card dash-empty">
              <h2 className="dash-card-title">No reports match</h2>
              <p>Nothing matches {describeFilters(query)}.</p>
              <button
                type="button"
                className="dash-btn"
                onClick={() => {
                  setSearchText("");
                  setQuery({ ...DEFAULT_REPORT_QUERY });
                }}
              >
                Clear the filters
              </button>
            </div>
          ) : (
            <div className="dash-card dash-empty">
              <h2 className="dash-card-title">No reports yet</h2>
              <p>Each project gets its feasibility report once its analyses have finished. Add a project to start.</p>
              <Link className="dash-btn is-solid" href="/projects/new">
                New project
              </Link>
            </div>
          )
        ) : (
          <section className="dash-card" aria-label="Reports">
            <ReportTable rows={load.data.rows} fetcher={fetcher} />
            <div className="dash-list-foot">
              <span className="dash-muted dash-range">{range(load.data)}</span>
              <Pager page={load.data.page} totalPages={load.data.totalPages} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
            </div>
          </section>
        ))}
    </DashboardShell>
  );
}

/** "4 of 12 reports ready"; "No projects yet" when there are none. */
export function summary(counts: ReportPage["counts"]): string {
  if (!counts.all) return "No projects yet";
  const noun = counts.all === 1 ? "report" : "reports";
  return `${formatNumber(counts.Completed)} of ${formatNumber(counts.all)} ${noun} ready`;
}

/** "21–40 of 57". */
function range(data: ReportPage): string {
  if (!data.total) return "";
  const first = (data.page - 1) * REPORTS_PAGE_SIZE + 1;
  return `${formatNumber(first)}–${formatNumber(first + data.rows.length - 1)} of ${formatNumber(data.total)}`;
}

function describeFilters(q: ReportQuery): string {
  const parts = [];
  if (q.search.trim()) parts.push(`“${q.search.trim()}”`);
  if (q.status) parts.push(`the status ${STATUS[q.status].label.toLowerCase()}`);
  return parts.join(" with ");
}

function ReportTable({ rows, fetcher }: { rows: ReportRow[]; fetcher?: typeof fetch }) {
  return (
    <div className="dash-table-wrap">
      <table className="dash-table is-projects is-list is-reports">
        <thead>
          <tr>
            <th scope="col">Project</th>
            <th scope="col" className="is-num">
              Eligible area
            </th>
            <th scope="col" className="is-num">
              Carbon
            </th>
            <th scope="col">Report</th>
            <th scope="col">Generated</th>
            <th scope="col">
              <span className="fe-visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id || r.name}>
              <th scope="row">
                {r.id ? (
                  <Link className="dash-project" href={`/project/${encodeURIComponent(r.id)}`}>
                    {r.name}
                  </Link>
                ) : (
                  <span className="dash-project">{r.name}</span>
                )}
                <span className="dash-project-meta">{[r.type, r.country].filter(Boolean).join(" · ") || "—"}</span>
              </th>
              <td className="is-num">{r.eligibleHa === null ? <span className="dash-muted">Pending</span> : <>{formatNumber(r.eligibleHa)} ha</>}</td>
              <td className="is-num">{r.carbonT === null ? <span className="dash-muted">Pending</span> : <>{formatTonnes(r.carbonT)} t</>}</td>
              <td>
                <span className={`dash-status is-${STATUS[r.bucket].tone}`}>{STATUS[r.bucket].label}</span>
              </td>
              <td>{formatDate(r.generatedAt) || <span className="dash-muted">—</span>}</td>
              <td className="is-actions">{r.id && <RowAction row={r} fetcher={fetcher} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** What a row offers: the PDF of a ready report; otherwise the project's page, where its report is made. */
function RowAction({ row, fetcher }: { row: ReportRow; fetcher?: typeof fetch }) {
  const href = `/project/${encodeURIComponent(row.id)}`;
  if (row.bucket === "Completed") return <DownloadPdf projectId={row.id} projectName={row.name} fetcher={fetcher} />;
  if (row.bucket === "Generating") return <span className="dash-muted">Being written…</span>;
  const label = row.bucket === "Failed" ? "Try again" : "Generate";
  return (
    <Link className="dash-btn is-small" href={href} aria-label={`${label}: the report of ${row.name}`}>
      {label}
    </Link>
  );
}
