"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { StateKey, StepStrip } from "@/components/dashboard/Charts";
import { DashboardShell, IconPlus, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import { formatNumber, formatPct, formatTonnes, statusLabel } from "@/lib/dashboard";
import {
  DEFAULT_QUERY,
  type ListQuery,
  PROJECT_TYPES,
  type ProjectPage,
  type ProjectRow,
  SORTS,
  formatDate,
  listPath,
  queryString,
  readProjectPage,
} from "@/lib/projects";

/**
 * GET /projects-list for a client: every project, newest first, with its eligibility, carbon estimate, the progress
 * of its seven analyses and its report. Search by name, filter by type, change the order, page through; delete a
 * project after confirming. The filters live in the page's address (?q=&type=&sort=&page=), so a reload or the back
 * button keeps them.
 *
 * Rows come from GET /api/project/list, which lists only the signed-in account's own projects; a session that ended
 * goes to sign-in and back here.
 */
export interface ProjectsViewProps {
  support: string;
  privacyUrl: string;
  initialQuery?: ListQuery;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
  /** For tests: how long typing pauses before the search runs. */
  searchDelay?: number;
}

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; data: ProjectPage };

export function ProjectsView({ support, privacyUrl, initialQuery = DEFAULT_QUERY, fetcher, searchDelay = 300 }: ProjectsViewProps) {
  const account = useAccount(fetcher);
  const [query, setQuery] = useState<ListQuery>(initialQuery);
  const [searchText, setSearchText] = useState(initialQuery.search);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [pendingDelete, setPendingDelete] = useState<ProjectRow | null>(null);
  const [notice, setNotice] = useState("");
  const latest = useRef(0);

  const fetchPage = useCallback(
    async (q: ListQuery) => {
      const ticket = ++latest.current;
      setLoad((prev) => (prev.state === "ready" ? prev : { state: "loading" }));
      try {
        const body = await apiFetch(listPath(q), {}, fetcher);
        if (ticket !== latest.current) return; // an answer to an older query
        const page = readProjectPage(body);
        // The last row of the last page was deleted: show the page before it.
        if (page.rows.length === 0 && q.page > 1) {
          setQuery({ ...q, page: q.page - 1 });
          return;
        }
        setLoad({ state: "ready", data: page });
      } catch (err) {
        if (ticket !== latest.current) return;
        if (err instanceof ApiError && err.status === 401) {
          window.location.assign(`/login?next=${encodeURIComponent(`/projects-list${queryString(q)}`)}`);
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
    window.history.replaceState(window.history.state, "", `/projects-list${queryString(query)}`);
  }, [query, fetchPage]);

  // The search runs once typing pauses.
  useEffect(() => {
    if (searchText === query.search) return;
    const timer = window.setTimeout(() => setQuery((q) => ({ ...q, search: searchText, page: 1 })), searchDelay);
    return () => window.clearTimeout(timer);
  }, [searchText, query.search, searchDelay]);

  const filtered = query.search.trim() !== "" || query.type !== "";

  async function confirmDelete(project: ProjectRow) {
    await apiFetch(`/api/project/${encodeURIComponent(project.id)}`, { method: "DELETE" }, fetcher);
    setPendingDelete(null);
    setNotice(`${project.name} was deleted.`);
    await fetchPage(query);
  }

  return (
    <DashboardShell
      current="/projects-list"
      page="All projects"
      account={account}
      support={support}
      privacyUrl={privacyUrl}
      actions={
        <Link className="dash-btn is-solid" href="/projects/new">
          <IconPlus /> New project
        </Link>
      }
    >
      <div className="dash-head">
        <h1 className="dash-title">Projects</h1>
        <p className="dash-sub">{load.state === "ready" ? countLine(load.data, filtered) : "Your feasibility studies"}</p>
      </div>

      <form className="dash-toolbar" role="search" aria-label="Find a project" onSubmit={(e) => e.preventDefault()}>
        <label className="dash-search">
          <span className="fe-visually-hidden">Search by project name</span>
          <input
            type="search"
            className="dash-input"
            placeholder="Search by project name"
            maxLength={200}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </label>
        <label className="dash-select-label">
          <span>Type</span>
          <select className="dash-input" value={query.type} onChange={(e) => setQuery((q) => ({ ...q, type: e.target.value, page: 1 }))}>
            <option value="">All types</option>
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="dash-select-label">
          <span>Order</span>
          <select className="dash-input" value={query.sort} onChange={(e) => setQuery((q) => ({ ...q, sort: e.target.value, page: 1 }))}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </form>

      <p className="fe-visually-hidden" role="status" aria-live="polite">
        {notice}
      </p>

      {load.state === "loading" && (
        <div className="dash-card is-ghost dash-list-ghost" aria-busy="true">
          <span className="fe-visually-hidden">Loading your projects…</span>
        </div>
      )}
      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load your projects just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void fetchPage(query)}>
            Try again
          </button>
        </div>
      )}
      {load.state === "ready" &&
        (load.data.rows.length === 0 ? (
          filtered ? (
            <div className="dash-card dash-empty">
              <h2 className="dash-card-title">No projects match</h2>
              <p>Nothing matches {describeFilters(query)}.</p>
              <button
                type="button"
                className="dash-btn"
                onClick={() => {
                  setSearchText("");
                  setQuery({ ...query, search: "", type: "", page: 1 });
                }}
              >
                Clear the filters
              </button>
            </div>
          ) : (
            <div className="dash-card dash-empty">
              <h2 className="dash-card-title">No projects yet</h2>
              <p>Add your first project: its boundary and a few details. The eligibility, land use, soil, climate, species and carbon analyses start straight away.</p>
              <Link className="dash-btn is-solid" href="/projects/new">
                New project
              </Link>
            </div>
          )
        ) : (
          <section className="dash-card" aria-label="Projects">
            <ProjectTable rows={load.data.rows} onDelete={setPendingDelete} />
            <div className="dash-list-foot">
              <StateKey />
              <Pager page={load.data.page} totalPages={load.data.totalPages} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
            </div>
          </section>
        ))}

      {pendingDelete && <ConfirmDelete project={pendingDelete} onCancel={() => setPendingDelete(null)} onConfirm={confirmDelete} />}
    </DashboardShell>
  );
}

/** "12 projects"; when filtered, "3 projects found". */
export function countLine(data: ProjectPage, filtered: boolean): string {
  const n = data.total;
  const noun = n === 1 ? "project" : "projects";
  return filtered ? `${formatNumber(n)} ${noun} found` : `${formatNumber(n)} ${noun}`;
}

function describeFilters(q: ListQuery): string {
  const parts = [];
  if (q.search.trim()) parts.push(`“${q.search.trim()}”`);
  if (q.type) parts.push(`the type ${q.type}`);
  return parts.join(" and ");
}

function ProjectTable({ rows, onDelete }: { rows: ProjectRow[]; onDelete: (p: ProjectRow) => void }) {
  return (
    <div className="dash-table-wrap">
      <table className="dash-table is-projects is-list">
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
            <th scope="col">
              <span className="fe-visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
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
                  {[p.type, p.country, formatDate(p.createdAt)].filter(Boolean).join(" · ")}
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
              <td className="is-actions">
                {p.id && (
                  <button type="button" className="dash-icon-btn" onClick={() => onDelete(p)} aria-label={`Delete ${p.name}`}>
                    <svg className="dash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
                      <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
                    </svg>
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <nav className="dash-pager" aria-label="Pages">
      <button type="button" className="dash-btn is-quiet is-small" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span>
        Page {page} of {totalPages}
      </span>
      <button type="button" className="dash-btn is-quiet is-small" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}

/** Asks before deleting, in the page (no browser dialog). Escape or Cancel keeps the project. */
function ConfirmDelete({
  project,
  onCancel,
  onConfirm,
}: {
  project: ProjectRow;
  onCancel: () => void;
  onConfirm: (p: ProjectRow) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onCancel]);

  async function confirm() {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm(project);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="dash-modal-scrim">
      <div className="dash-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-text">
        <h2 id="delete-title" className="dash-card-title">
          Delete {project.name}?
        </h2>
        <p id="delete-text">The project leaves your list, with its analyses and its report.</p>
        {failed && (
          <p className="dash-form-error" role="alert">
            We couldn&apos;t delete it just now. Please try again.
          </p>
        )}
        <div className="dash-modal-actions">
          <button ref={cancelRef} type="button" className="dash-btn is-quiet" onClick={onCancel} disabled={busy}>
            Keep it
          </button>
          <button type="button" className="dash-btn is-danger" onClick={() => void confirm()} disabled={busy}>
            {busy ? "Deleting…" : "Delete project"}
          </button>
        </div>
      </div>
    </div>
  );
}
