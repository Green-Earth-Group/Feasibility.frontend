"use client";

import { useEffect, useState } from "react";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { PILLS, area, loadInventory, matches, storedAccount, type InventoryProject } from "@/components/projects/inventory";

/** /projects (templates/projects.html): the older inventory, a list with a detail pane, its own sidebar. */
export function ProjectsPage({ fetcher }: { fetcher?: typeof fetch }) {
  const [projects, setProjects] = useState<InventoryProject[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [toast, setToast] = useState(false);
  const [account, setAccount] = useState({ role: "—", name: "Loading…", avatar: "—" });
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [size, setSize] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    setAccount(storedAccount());
    void loadInventory(fetcher ?? fetch).then((list) => {
      setProjects(list ?? []);
      if (!list) {
        setFailed(true);
        setToast(true);
        setTimeout(() => setToast(false), 4000);
      }
    });
  }, [fetcher]);

  const shown = (projects ?? []).filter((p) => matches(p, search, type, size));
  const proj = projects?.find((p) => p._id === selected);
  const Icon = ({ d }: { d: React.ReactNode }) => <svg viewBox="0 0 20 20" fill="none">{d}</svg>;

  return (
    <>
      <Stylesheets sheets={["fonts", "projectsInline", "projectsPorted"]} />
      <aside className="sidebar">
        <a className="sb-logo" href="/dashboard" aria-label="Feasibility.Earth, overview">
          <div className="sb-icon sb-mark">
            <svg viewBox="0 0 32 26" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><polygon points="0,0 32,0 32,7 0,8" fill="#E04020" /><polygon points="0,9 32,8 32,15 0,16" fill="#E87020" /><polygon points="0,17 32,16 32,23 0,24" fill="#E8A020" /></svg>
          </div>
          <span className="sb-name sb-wordmark">feasibility<span>.earth</span></span>
        </a>
        <div className="sb-section">Main</div>
        <nav className="sb-nav">
          <a className="sb-item" href="/dashboard">
            <Icon d={<><rect x="2" y="2" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" /><rect x="11" y="2" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" /><rect x="2" y="11" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" /><rect x="11" y="11" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" /></>} />
            Overview
          </a>
          <a className="sb-item active" href="/projects">
            <Icon d={<><path d="M3 17V7l7-4 7 4v10" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><rect x="7" y="11" width="6" height="6" rx="0.5" stroke="currentColor" strokeWidth="1.3" /></>} />
            Projects
            <span className="sb-badge" id="sbProjectCount">{projects ? projects.length : "—"}</span>
          </a>
          <button className="sb-item" onClick={() => window.location.assign("/dashboard")}>
            <Icon d={<><circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4" /><path d="M10 6v4l3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>} />
            Analyses
          </button>
        </nav>
        <div className="sb-section">Reports</div>
        <nav className="sb-nav">
          <button className="sb-item" onClick={() => window.location.assign("/dashboard")}>
            <Icon d={<><path d="M5 3h10a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4" /><path d="M7 8h6M7 11h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>} />
            Feasibility Reports
          </button>
        </nav>
        <div className="sb-footer">
          <div className="sb-user">
            <div className="sb-avatar" id="sbAvatar">{account.avatar}</div>
            <div className="sb-user-info">
              <div className="sb-user-name" id="sbUserName">{account.name}</div>
              <div className="sb-user-role" id="sbUserRole">{account.role}</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="main">
        <div className="topbar">
          <div className="topbar-left">
            <h1>Projects</h1>
            <p>Select a project to view its details and run analyses.</p>
          </div>
        </div>
        <div className="filter-bar">
          <div className="search-wrapper">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input type="text" className="search-input" id="searchFilter" placeholder="Search project name or country..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="filter-controls">
            <select className="filter-select" id="typeFilter" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All Types</option><option value="Afforestation">Afforestation</option><option value="Reforestation">Reforestation</option>
            </select>
            <select className="filter-select" id="sizeFilter" value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="">All Scale Categories</option><option value="small">Under 4,000 ha</option><option value="medium">4,000 – 15,000 ha</option><option value="large">15,000+ ha</option>
            </select>
          </div>
        </div>
        <div className="split-view-container">
          <div className="inventory-left">
            <div className="card-table-holder">
              <table>
                <thead>
                  <tr><th>Project Strategic Identifier</th><th>Methodology Type</th><th>Jurisdiction</th><th>Declared Area Size</th><th>Processing Status</th></tr>
                </thead>
                <tbody id="projectRegistryTableBody">
                  {!projects && <tr><td colSpan={5} className="pj-msg">Initializing project index metrics matrix...</td></tr>}
                  {failed && <tr><td colSpan={5} className="pj-msg" role="alert">Could not load projects. Refresh the page or sign in again.</td></tr>}
                  {projects && !failed && !shown.length && <tr><td colSpan={5} className="pj-msg">No recorded project matches found matching target filters.</td></tr>}
                  {shown.map((p) => {
                    const [dot, label] = PILLS[p.status ?? ""] ?? PILLS.pending;
                    return (
                      <tr key={p._id} className={p._id === selected ? "selected-row" : undefined} onClick={() => setSelected(p._id)}>
                        <td><div className="project-title-meta">{String(p.project_name)}</div><div className="project-subtitle-meta">UID: [{p._id}]</div></td>
                        <td><span className={`type-badge ${(p.project_type || "").toLowerCase() === "afforestation" ? "badge-afforestation" : "badge-reforestation"}`}>{String(p.project_type)}</span></td>
                        <td className="pj-muted">{String(p.country)}</td>
                        <td className="pj-muted">{area(p)}</td>
                        <td><span className="status-badge"><span className={`dot ${dot}`} />{label}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <div className="details-right" id="detailWorkspacePanel">
            <div className="pane-placeholder" id="panelPlaceholder" hidden={!!proj}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>
              <p>Select a project to view its details.</p>
            </div>
            <div className={proj ? "detail-pane-content active" : "detail-pane-content"} id="detailPaneActiveView">
              <div className="pane-header-cluster">
                <h2 id="viewName">{proj ? proj.project_name : "Project Title"}</h2>
                <p id="viewId">{proj ? `System Project ID: ${proj._id}` : "ID: —"}</p>
              </div>
              <div className="segment-label">Abstract Context Narrative</div>
              <div className="description-block" id="viewDesc">{proj ? proj.project_description : "—"}</div>
              <div className="segment-label">Legal Framework Coordinates</div>
              <div className="meta-property-row"><span>Jurisdiction:</span><span id="viewCountry">{proj ? proj.country : "—"}</span></div>
              <div className="meta-property-row"><span>Ownership Structural Class:</span><span id="viewOwnership">{proj ? proj.ownership_type : "—"}</span></div>
              <div className="meta-property-row"><span>Tenure Duration Framework:</span><span id="viewTenure">{proj ? proj.ownership_tenure_duration : "—"}</span></div>
              <div className="meta-property-row"><span>Assigned Customary Rights:</span><span id="viewLegal">{proj ? proj.legal_rights : "—"}</span></div>
              <div className="segment-label">Contact</div>
              <div className="meta-property-row"><span>Name:</span><span id="viewContactName">{proj ? proj.full_name : "—"}</span></div>
              <div className="meta-property-row"><span>Associated Institution:</span><span id="viewContactCompany">{proj ? proj.company_name : "—"}</span></div>
              <div className="segment-label">Analyses</div>
              <p className="pane-note">Analyses run and report from the project page.</p>
              <a className="btn-open-project" id="viewOpenProject" href={proj ? `/project/${encodeURIComponent(proj._id)}` : "/projects"}>Open project</a>
            </div>
          </div>
        </div>
      </div>
      <div id="toast" className={toast ? "toast-notification show" : "toast-notification"} role="status" aria-live="polite">{failed ? "Could not load projects. Refresh the page or sign in again." : ""}</div>
    </>
  );
}
