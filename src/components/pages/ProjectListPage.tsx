"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NewProjectModal, type MethodOverrideSettings, type NewProjectHandle } from "@/components/forms/NewProjectModal";
import { STATUS } from "@/components/dashboard/overview";
import { INITIAL, badgeClass, formatDate, initials, loadList, paginate, sortBy, type ListProject, type ListState } from "@/components/projects/projectList";
import { showToast } from "@/components/ui/toast";
import type { Identity } from "@/components/workspace/identity";
import { CreateAction } from "@/components/workspace/CreateAction";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

/** /projects-list (templates/project_list.html): the account's projects, table or grid, with delete. */

const go = (id?: string) => {
  if (id) window.location.assign(`/project/${id}`);
};

function Status({ status }: { status?: string }) {
  const [dot, label] = STATUS[status || "pending"] ?? STATUS.pending;
  return <span className="status-wrap"><span className={`dot ${dot}`} />{label}</span>;
}

const EmptyIcon = () => (
  <div className="empty-icon">
    <svg viewBox="0 0 28 28" fill="none"><path d="M3 20V10l11-6 11 6v10" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><rect x="9" y="14" width="10" height="10" rx="1" stroke="currentColor" strokeWidth="1.4" /></svg>
  </div>
);

function NewButton({ canCreate, onNew }: { canCreate: boolean; onNew: () => void }) {
  if (!canCreate) return null;
  return (
    <button className="btn-primary pl-new" onClick={onNew}>
      <svg viewBox="0 0 20 20" fill="none"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      New Project
    </button>
  );
}

function Pagination({ s, total, totalPages, onPage, onLimit }: { s: ListState; total: number; totalPages: number; onPage: (p: number) => void; onLimit: (n: number) => void }) {
  const start = Math.min((s.page - 1) * s.limit + 1, total);
  const end = Math.min(s.page * s.limit, total);
  const click = (p: number) => {
    if (p < 1 || p > totalPages || p === s.page) return;
    onPage(p);
  };
  return (
    <>
      <div className="pagination-info">Showing <strong>{start}–{end}</strong> of <strong>{total}</strong> projects</div>
      <div className="pagination">
        <button className="page-btn" data-page={s.page - 1} disabled={s.page <= 1} title="Previous" onClick={() => click(s.page - 1)}>
          <svg viewBox="0 0 16 16" fill="none"><path d="M10 4L6 8l4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {paginate(s.page, totalPages).map((p, i) =>
          p === "…" ? <span key={`e${i}`} className="page-ellipsis">…</span> : (
            <button key={p} className={p === s.page ? "page-btn active" : "page-btn"} data-page={p} onClick={() => click(p)}>{p}</button>
          ),
        )}
        <button className="page-btn" data-page={s.page + 1} disabled={s.page >= totalPages} title="Next" onClick={() => click(s.page + 1)}>
          <svg viewBox="0 0 16 16" fill="none"><path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <div className="per-page-wrap">
        Rows per page
        <select className="per-page-select" value={s.limit} onChange={(e) => onLimit(Number(e.target.value))}>
          {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
    </>
  );
}

const SORTABLE: Array<[field: string | null, label: string]> = [
  ["project_name", "Project"], ["project_type", "Type"], ["country", "Country"], ["total_hectares", "Hectares"],
  [null, "Project Size"], ["created_at", "Created"], [null, "Status"], [null, "Actions"],
];

export function ProjectListPage({ identity, override, fetcher }: { identity: Identity; override: MethodOverrideSettings | null; fetcher?: typeof fetch }) {
  const [s, setS] = useState<ListState>(INITIAL);
  const [view, setView] = useState<"table" | "grid">("table");
  const [data, setData] = useState<{ projects: ListProject[]; total: number; totalPages: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [badge, setBadge] = useState(identity.projectCount);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const modal = useRef<NewProjectHandle>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const f = fetcher ?? fetch;

  const load = useCallback(
    async (next: ListState) => {
      setS(next);
      setLoading(true);
      const answer = await loadList(next, fetcher ?? fetch);
      setLoading(false);
      setFailed(!answer);
      setData(answer);
      if (answer && !next.search && !next.projectType && !next.projectSize) setBadge(String(answer.total));
    },
    [fetcher],
  );
  useEffect(() => {
    void load(INITIAL);
    return () => clearTimeout(timer.current);
  }, [load]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res = await f(`/api/project/${pendingDelete.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`status ${res.status}`);
      setPendingDelete(null);
      showToast(`"${pendingDelete.name}" deleted`);
      void load(data && data.projects.length === 1 && s.page > 1 ? { ...s, page: s.page - 1 } : s);
    } catch {
      showToast("Delete failed. Please try again.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const projects = data?.projects ?? [];
  const total = data?.total ?? 0;
  const pager = data && <Pagination s={s} total={total} totalPages={data.totalPages} onPage={(p) => { void load({ ...s, page: p }); document.querySelector(".content")?.scrollTo?.({ top: 0, behavior: "smooth" }); }} onLimit={(n) => void load({ ...s, limit: n, page: 1 })} />;
  const openNew = () => modal.current?.open();

  return (
    <WorkspaceShell
      identity={{ ...identity, projectCount: badge }}
      path="/projects-list"
      title="Overview"
      subtitle={!data ? "Feasibility.Earth" : s.search ? `Showing results for "${s.search}"` : "All feasibility projects"}
      subtitleId="topbarSub"
      base={["fonts", "projectList"]}
      sheets={["projectListPorted", "toast"]}
      actions={<CreateAction canCreate={identity.canCreate} onNew={openNew} />}
      after={
        <>
          <NewProjectModal ref={modal} override={override} onCreated={() => void load({ ...s, page: 1 })} fetcher={fetcher} />
          <div className={pendingDelete ? "modal-overlay open" : "modal-overlay"} id="deleteModalOverlay" onClick={(e) => e.target === e.currentTarget && setPendingDelete(null)}>
            <div className="modal pl-delete-modal">
              <div className="modal-head">
                <div>
                  <div className="modal-eyebrow">Confirm deletion</div>
                  <h2>Delete project</h2>
                </div>
                <button className="modal-close" onClick={() => setPendingDelete(null)} aria-label="Close">
                  <svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                </button>
              </div>
              <div className="modal-body">
                <p className="pl-delete-text">
                  Are you sure you want to delete <strong id="deleteProjectName" className="pl-delete-name">{pendingDelete ? `"${pendingDelete.name || "this project"}"` : ""}</strong>?
                  {" "}This permanently removes the project and its analyses and cannot be undone.
                </p>
              </div>
              <div className="modal-footer">
                <button className="btn-cancel" onClick={() => setPendingDelete(null)}>Cancel</button>
                <button className="btn-submit pl-delete-btn" id="deleteConfirmBtn" disabled={deleting} onClick={() => void confirmDelete()}>
                  <span id="deleteConfirmLabel">{deleting ? "Deleting…" : "Delete Project"}</span>
                </button>
              </div>
            </div>
          </div>
        </>
      }
    >
      <div className="filter-bar">
        <div className="search-wrap">
          <svg viewBox="0 0 20 20" fill="none"><circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.4" /><path d="M13.5 13.5L17 17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
          <input
            type="text"
            className="search-input"
            id="searchInput"
            placeholder="Search projects…"
            autoComplete="off"
            onChange={(e) => {
              const v = e.target.value.trim();
              clearTimeout(timer.current);
              timer.current = setTimeout(() => void load({ ...s, search: v, page: 1 }), 380);
            }}
          />
        </div>
        <div className="filter-divider" />
        <select className="filter-select" id="typeFilter" value={s.projectType} onChange={(e) => void load({ ...s, projectType: e.target.value, page: 1 })}>
          <option value="">All Types</option>
          <option value="Afforestation">Afforestation</option>
          <option value="Reforestation">Reforestation</option>
        </select>
        <select className="filter-select" id="sizeFilter" value={s.projectSize} onChange={(e) => void load({ ...s, projectSize: e.target.value, page: 1 })}>
          <option value="">All Sizes</option>
          {["Less than 1,000", "1,000 – 4,000", "4,000 – 8,000", "8,000 – 15,000", "15,000 – 30,000"].map((r) => (
            <option key={r} value={`${r} hectares`}>{r} ha</option>
          ))}
          <option value="30,000+ hectares">30,000+ ha</option>
        </select>
        <span className="results-count" id="resultsCount">{data ? `${total} project${total !== 1 ? "s" : ""}` : ""}</span>
        <div className="view-toggle pl-toggle">
          <button className={view === "table" ? "view-btn active" : "view-btn"} id="btnTable" title="Table view" onClick={() => setView("table")}>
            <svg viewBox="0 0 20 20" fill="none"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
          </button>
          <button className={view === "grid" ? "view-btn active" : "view-btn"} id="btnGrid" title="Grid view" onClick={() => setView("grid")}>
            <svg viewBox="0 0 20 20" fill="none">
              <rect x="2" y="2" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" /><rect x="11" y="2" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
              <rect x="2" y="11" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" /><rect x="11" y="11" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </button>
        </div>
      </div>

      <div id="tableView" hidden={view !== "table"}>
        <div className="table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {SORTABLE.map(([field, label]) =>
                    field ? (
                      <th key={label} onClick={() => void load(sortBy(s, field))}>
                        {label} <span className={data && s.sortField === field ? `sort-icon ${s.sortDir}` : "sort-icon"} id={`sort-${field}`} />
                      </th>
                    ) : (
                      <th key={label}>{label}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody id="tableBody">
                {loading &&
                  Array.from({ length: s.limit }, (_, i) => (
                    <tr className="skeleton-row" key={i}>
                      <td><span className="skeleton w-80 h-16" /></td><td><span className="skeleton pill" /></td><td><span className="skeleton w-48" /></td>
                      <td><span className="skeleton w-24" /></td><td><span className="skeleton w-48" /></td><td><span className="skeleton w-24" /></td>
                      <td><span className="skeleton dot-s" /></td><td />
                    </tr>
                  ))}
                {!loading && failed && <tr><td colSpan={8} className="pl-msg" role="alert">Unable to load projects. Please refresh or sign in again.</td></tr>}
                {!loading && !failed && !projects.length && (
                  <tr><td colSpan={8}>
                    <div className="empty-state">
                      <EmptyIcon />
                      <h3>No projects found</h3>
                      <p>Try adjusting your search or filters,<br />or create your first project.</p>
                      <NewButton canCreate={identity.canCreate} onNew={openNew} />
                    </div>
                  </td></tr>
                )}
                {!loading &&
                  projects.map((p, i) => (
                    <tr key={p._id || i} onClick={() => go(p._id)}>
                      <td>
                        <div className="td-project">
                          <div className="td-project-icon">{initials(p.project_name)}</div>
                          <div className="td-project-info"><div className="td-name">{p.project_name || "—"}</div><div className="td-sub">{p.company_name || ""}</div></div>
                        </div>
                      </td>
                      <td><span className={`type-badge ${badgeClass(p.project_type)}`}>{p.project_type || "—"}</span></td>
                      <td className="pl-country">{p.country || "—"}</td>
                      <td className="pl-ha">{p.total_hectares ? `${Number(p.total_hectares).toLocaleString()} ha` : "—"}</td>
                      <td className="pl-size">{p.project_size || "—"}</td>
                      <td className="pl-date">{p.created_at ? formatDate(p.created_at) : "—"}</td>
                      <td><Status status={p.status} /></td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="td-actions">
                          <button className="icon-btn" title="View" onClick={() => go(p._id)}>
                            <svg viewBox="0 0 20 20" fill="none"><path d="M1 10s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" stroke="currentColor" strokeWidth="1.4" /><circle cx="10" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.4" /></svg>
                          </button>
                          <button className="icon-btn danger" title="Delete" data-delete-id={p._id || ""} onClick={() => p._id && setPendingDelete({ id: p._id, name: p.project_name || "" })}>
                            <svg viewBox="0 0 20 20" fill="none"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="pagination-wrap" id="tablePagination">{pager}</div>
        </div>
      </div>

      <div id="gridView" hidden={view !== "grid"}>
        <div className="project-grid" id="gridBody">
          {failed && <div className="pl-grid-empty empty-state pl-grid-empty-box pl-msg" role="alert">Unable to load projects. Please refresh or sign in again.</div>}
          {data && !projects.length && (
            <div className="pl-grid-empty">
              <div className="empty-state pl-grid-empty-box">
                <EmptyIcon />
                <h3>No projects found</h3>
                <p>Try adjusting your filters or create your first project.</p>
                <NewButton canCreate={identity.canCreate} onNew={openNew} />
              </div>
            </div>
          )}
          {projects.map((p, i) => (
            <div className="project-card" key={p._id || i} onClick={() => go(p._id)}>
              <div className="pc-top">
                <div className="pc-icon">{initials(p.project_name)}</div>
                <button className="pc-menu" onClick={(e) => e.stopPropagation()} title="Options">
                  <svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="5" r="1.2" fill="currentColor" /><circle cx="10" cy="10" r="1.2" fill="currentColor" /><circle cx="10" cy="15" r="1.2" fill="currentColor" /></svg>
                </button>
              </div>
              <div className="pc-name">{p.project_name || "—"}</div>
              <div className="pc-meta">{p.country || "—"}<span className="pc-meta-dot" />{formatDate(p.created_at)}</div>
              <div className="pc-tags"><span className={`type-badge ${badgeClass(p.project_type)}`}>{p.project_type || "—"}</span><Status status={p.status} /></div>
              <div className="pc-divider" />
              <div className="pc-footer">
                <div className="pc-ha">Area: <strong>{p.total_hectares ? `${Number(p.total_hectares).toLocaleString()} ha` : p.project_size || "—"}</strong></div>
                <div className="pc-arrow"><svg viewBox="0 0 20 20" fill="none"><path d="M4 10h12M10 5l6 5-6 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
              </div>
            </div>
          ))}
        </div>
        <div className="pagination-wrap pl-grid-pager" id="gridPagination">{pager}</div>
      </div>
    </WorkspaceShell>
  );
}
