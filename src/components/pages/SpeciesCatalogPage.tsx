"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { collect, emptyForm, errorText, formFrom, listQuery, pageRange, readCatalog, shown, validate, type FieldId, type FormValues, type Species } from "@/components/species/catalog";
import type { Identity } from "@/components/workspace/identity";
import { Sidebar } from "@/components/workspace/Sidebar";
import { UserMenu } from "@/components/workspace/UserMenu";

/** /species-catalog (templates/admin_species_catalog.html): the admin list, add, edit and deactivate of catalog species. */
type List = { kind: "loading" } | { kind: "error"; message: string } | { kind: "list"; items: Species[] };

const JSON_HEADERS = { "Content-Type": "application/json" };

const ErrIcon = () => <svg viewBox="0 0 28 28" fill="none"><circle cx="14" cy="14" r="11" stroke="currentColor" strokeWidth="1.5" /><path d="M14 9v5M14 17v1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
const EmptyIcon = () => <svg viewBox="0 0 28 28" fill="none"><path d="M4 8h20M4 14h20M4 20h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;

function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <tr>
      <td colSpan={9}>
        <div className="empty-state">
          {icon}
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
      </td>
    </tr>
  );
}

function Skeleton() {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => (
        <tr key={i}>
          <td><span className="skeleton w-120"></span></td>
          <td><span className="skeleton w-80"></span></td>
          <td><span className="skeleton w-48"></span></td>
          <td><span className="skeleton pill"></span></td>
          <td><span className="skeleton w-48"></span></td>
          <td><span className="skeleton w-48"></span></td>
          <td><span className="skeleton pill"></span></td>
          <td><span className="skeleton pill"></span></td>
          <td></td>
        </tr>
      ))}
    </>
  );
}

function Row({ sp, onEdit, onDelete }: { sp: Species; onEdit: () => void; onDelete: () => void }) {
  return (
    <tr>
      <td>
        <div className="td-species-name">{sp.species_name || "—"}</div>
        {sp.common_name ? <div className="td-sub">{sp.common_name}</div> : null}
      </td>
      <td className="sc-td-family">{sp.family || "—"}</td>
      <td className="sc-td-strong">{sp.wood_density != null ? sp.wood_density.toFixed(3) : "—"}</td>
      <td>{sp.growth_rate_class ? <span className={`badge badge-${sp.growth_rate_class}`}>{sp.growth_rate_class}</span> : "—"}</td>
      <td className="sc-td-muted">{sp.height_average_m != null ? sp.height_average_m : "—"}</td>
      <td className="sc-td-muted">{sp.dbh_average_cm != null ? sp.dbh_average_cm : "—"}</td>
      <td><span className="badge badge-source">{sp.data_source || "—"}</span></td>
      <td>{sp.is_active ? <span className="badge badge-active">Active</span> : <span className="badge badge-inactive">Inactive</span>}</td>
      <td>
        <div className="td-actions">
          <button className="icon-btn" title="Edit" onClick={onEdit}>
            <svg viewBox="0 0 20 20" fill="none"><path d="M14.5 3.5a2.121 2.121 0 013 3L7 17H3v-4L14.5 3.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
          </button>
          <button className="icon-btn danger" title="Delete" onClick={onDelete}>
            <svg viewBox="0 0 20 20" fill="none"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
          </button>
        </div>
      </td>
    </tr>
  );
}

export function SpeciesCatalogPage({ identity, fetcher }: { identity: Identity; fetcher?: typeof fetch }) {
  const api = useCallback((path: string, opts: RequestInit = {}) => (fetcher ?? fetch)(`/api${path}`, { ...opts, headers: JSON_HEADERS }), [fetcher]);

  const [list, setList] = useState<List>({ kind: "loading" });
  const [sub, setSub] = useState("Loading…");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [search, setSearch] = useState("");
  const [paging, setPaging] = useState<{ total: number; totalPages: number } | null>(null);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState("");
  const [form, setForm] = useState<FormValues>(emptyForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const inputs = useRef<Partial<Record<FieldId, HTMLInputElement | null>>>({});

  const [toast, setToast] = useState<{ msg: string; error: boolean; show: boolean }>({ msg: "", error: false, show: false });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(
    async (p: number, size: number, q: string) => {
      const mine = ++seq.current;
      setList({ kind: "loading" });
      try {
        const res = await api(`/species-catalog?${listQuery(p, size, q)}`);
        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) throw new Error(errorText(json, "API error").replace(/^Error: /, ""));
        const d = readCatalog(json);
        if (mine !== seq.current) return;
        setSub(`${d.total.toLocaleString()} species in catalog`);
        setPaging({ total: d.total, totalPages: d.totalPages });
        setList({ kind: "list", items: d.items });
      } catch (err) {
        if (mine === seq.current) setList({ kind: "error", message: String(err) });
      }
    },
    [api],
  );

  useEffect(() => {
    void load(1, 50, "");
    return () => {
      clearTimeout(timer.current);
      clearTimeout(toastTimer.current);
    };
  }, [load]);

  const showToast = (msg: string, isError = false) => {
    setToast({ msg, error: isError, show: false });
    clearTimeout(toastTimer.current);
    requestAnimationFrame(() => {
      setToast({ msg, error: isError, show: true });
      toastTimer.current = setTimeout(() => setToast((t) => ({ ...t, show: false })), 3500);
    });
  };

  const onSearch = (value: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const q = value.trim();
      setSearch(q);
      setPage(1);
      void load(1, pageSize, q);
    }, 350);
  };
  const goPage = (p: number) => {
    if (!paging || p < 1 || p > paging.totalPages || p === page) return;
    setPage(p);
    void load(p, pageSize, search);
  };
  const changePageSize = (v: string) => {
    const size = Number(v);
    setPageSize(size);
    setPage(1);
    void load(1, size, search);
  };

  // The modal: open sets body overflow hidden (CSSOM, not markup), close restores it.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);
  const close = useCallback(() => {
    setOpen(false);
    setError("");
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  const openAdd = () => {
    setEditId("");
    setForm(emptyForm());
    setOpen(true);
  };
  const openEdit = (sp: Species) => {
    setEditId(sp._id);
    setForm(formFrom(sp));
    setOpen(true);
  };
  const set = (id: FieldId) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [id]: e.target.value }));

  const submit = async () => {
    setError("");
    const data = collect(form);
    const bad = validate(data);
    if (bad) {
      setError(bad.message);
      inputs.current[bad.field]?.focus();
      return;
    }
    setSaving(true);
    try {
      const res = await api(editId ? `/species-catalog/${editId}` : "/species-catalog", { method: editId ? "PUT" : "POST", body: JSON.stringify(data) });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) throw new Error(errorText(json, "Request failed").replace(/^Error: /, ""));
      close();
      showToast(editId ? "Species updated" : "Species created");
      void load(page, pageSize, search);
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (sp: Species) => {
    const name = sp.species_name ?? "";
    if (!window.confirm(`Deactivate "${name}"?\nThe species will be hidden from search but not permanently deleted.`)) return;
    try {
      const res = await api(`/species-catalog/${sp._id}`, { method: "DELETE" });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) throw new Error(errorText(json, "Delete failed").replace(/^Error: /, ""));
      showToast(`"${name}" deactivated`);
      void load(page, pageSize, search);
    } catch (err) {
      showToast(String(err), true);
    }
  };

  const input = (id: FieldId, type: "text" | "number", placeholder: string, extra: { step?: string; min?: string } = {}) => (
    <input type={type} id={id} placeholder={placeholder} {...extra} value={form[id]} onChange={set(id)} ref={(el) => { inputs.current[id] = el; }} />
  );
  const hint = (t: string) => <small className="sc-hint">{t}</small>;

  const [start, end] = paging ? shown(page, pageSize, paging.total) : [0, 0];

  return (
    <>
      <Stylesheets sheets={["fonts", "adminSpeciesCatalog", "speciesCatalogPorted", "sidebarInline", "userMenuInline"]} />
      <Sidebar identity={identity} path="/species-catalog" />
      <div className="main">
        <div className="head">
          <div>
            <div className="head-title">Species Catalog</div>
            <div className="head-sub" id="headSub">{sub}</div>
          </div>
          <div className="head-actions">
            <button className="btn-primary" onClick={openAdd}>
              <svg viewBox="0 0 20 20" fill="none"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
              Add Species
            </button>
            <UserMenu identity={identity} />
          </div>
        </div>

        <div className="content">
          <div className="toolbar">
            <div className="search-wrap">
              <svg viewBox="0 0 20 20" fill="none">
                <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.4" />
                <path d="M13.5 13.5L17 17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <input type="text" className="search-input" id="searchInput" placeholder="Search species or common name…" autoComplete="off" onChange={(e) => onSearch(e.target.value)} />
            </div>
          </div>

          <div className="table-card">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Species</th>
                    <th>Family</th>
                    <th>Wood Density</th>
                    <th>Growth Rate</th>
                    <th>Height Avg (m)</th>
                    <th>DBH Avg (cm)</th>
                    <th>Source</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody id="tableBody">
                  {list.kind === "loading" && <Skeleton />}
                  {list.kind === "error" && <Empty icon={<ErrIcon />} title="Could not load catalog" text={list.message} />}
                  {list.kind === "list" && !list.items.length && <Empty icon={<EmptyIcon />} title="No species found" text="Try a different search term, or add species manually." />}
                  {list.kind === "list" && list.items.map((sp) => <Row key={sp._id} sp={sp} onEdit={() => openEdit(sp)} onDelete={() => void remove(sp)} />)}
                </tbody>
              </table>
            </div>
            <div className="pagination-wrap" id="paginationWrap">
              {paging && (
                <>
                  <div className="pagination-info">
                    Showing <strong>{start}–{end}</strong> of <strong>{paging.total}</strong>
                  </div>
                  <div className="pagination">
                    <button className="page-btn" aria-label="Previous page" onClick={() => goPage(page - 1)} disabled={page <= 1}>
                      <svg viewBox="0 0 16 16" fill="none"><path d="M10 4L6 8l4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    {pageRange(page, paging.totalPages).map((p, i) =>
                      p === "…" ? (
                        <span key={`gap${i}`} className="sc-gap">…</span>
                      ) : (
                        <button key={p} className={p === page ? "page-btn active" : "page-btn"} onClick={() => goPage(p)}>
                          {p}
                        </button>
                      ),
                    )}
                    <button className="page-btn" aria-label="Next page" onClick={() => goPage(page + 1)} disabled={page >= paging.totalPages}>
                      <svg viewBox="0 0 16 16" fill="none"><path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                  </div>
                  <div className="per-page-wrap">
                    Rows
                    <select className="per-page-select" aria-label="Rows" value={String(pageSize)} onChange={(e) => changePageSize(e.target.value)}>
                      <option value="25">25</option>
                      <option value="50">50</option>
                      <option value="100">100</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className={open ? "modal-overlay open" : "modal-overlay"} id="formModal" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
          <div className="modal-head">
            <div>
              <div className="modal-eyebrow">Species Catalog</div>
              <h2 id="modalTitle">{editId ? "Edit Species" : "Add Species"}</h2>
            </div>
            <button className="modal-close" aria-label="Close" onClick={close}>
              <svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>
          </div>

          <div className="modal-body">
            <div className={error ? "modal-error visible" : "modal-error"} id="modalError" role="alert">{error}</div>

            <div className="modal-section">
              <div className="section-label">Identification</div>
              <div className="form-row">
                <div className="fg"><label htmlFor="fSpeciesName">Scientific Name *</label>{input("fSpeciesName", "text", "e.g. Persea americana")}</div>
                <div className="fg"><label htmlFor="fCommonName">Common Name</label>{input("fCommonName", "text", "e.g. Avocado")}</div>
              </div>
              <div className="form-row">
                <div className="fg"><label htmlFor="fFamily">Family</label>{input("fFamily", "text", "e.g. Lauraceae")}</div>
                <div className="fg">
                  <label htmlFor="fDataSource">Data Source</label>
                  <select id="fDataSource" value={form.fDataSource} onChange={set("fDataSource")}>
                    <option value="manual">Manual</option>
                    <option value="gwdd">GWDD</option>
                    <option value="african_wd">African WD</option>
                    <option value="icraf">ICRAF</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="modal-section">
              <div className="section-label">Morphology</div>
              <div className="form-row">
                <div className="fg"><label htmlFor="fWoodDensity">Wood Density (g/cm³) *</label>{input("fWoodDensity", "number", "0.55", { step: "0.001", min: "0.01" })}</div>
                <div className="fg">
                  <label htmlFor="fGrowthRate">Growth Rate</label>
                  <select id="fGrowthRate" value={form.fGrowthRate} onChange={set("fGrowthRate")}>
                    <option value="">— Unknown —</option>
                    <option value="slow">Slow</option>
                    <option value="medium">Medium</option>
                    <option value="fast">Fast</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="fg"><label htmlFor="fHCon">Height Conservative (m)</label>{input("fHCon", "number", "8", { step: "0.1", min: "0.1" })}</div>
                <div className="fg"><label htmlFor="fHAvg">Height Average (m)</label>{input("fHAvg", "number", "14", { step: "0.1", min: "0.1" })}</div>
                <div className="fg"><label htmlFor="fHOpt">Height Optimistic (m)</label>{input("fHOpt", "number", "20", { step: "0.1", min: "0.1" })}</div>
              </div>
              <div className="form-row">
                <div className="fg"><label htmlFor="fDCon">DBH Conservative (cm)</label>{input("fDCon", "number", "12", { step: "0.1", min: "0.1" })}</div>
                <div className="fg"><label htmlFor="fDAvg">DBH Average (cm)</label>{input("fDAvg", "number", "22", { step: "0.1", min: "0.1" })}</div>
                <div className="fg"><label htmlFor="fDOpt">DBH Optimistic (cm)</label>{input("fDOpt", "number", "32", { step: "0.1", min: "0.1" })}</div>
              </div>
              <div className="form-row">
                <div className="fg"><label htmlFor="fMoisture">Moisture Content (%)</label>{input("fMoisture", "number", "12", { step: "0.1", min: "0" })}</div>
                <div className="fg"></div>
              </div>
              <div className="form-row">
                <div className="fg">
                  <label htmlFor="fCrK">Growth Coefficient k <span className="sc-optional">(optional)</span></label>
                  {input("fCrK", "number", "auto from growth rate", { step: "0.001", min: "0.001" })}
                  {hint("Chapman-Richards k. Blank = derive from Growth Rate. Must be > 0.")}
                </div>
                <div className="fg">
                  <label htmlFor="fCrShape">Growth Shape <span className="sc-optional">(optional)</span></label>
                  {input("fCrShape", "number", "auto from growth rate", { step: "0.01", min: "1.01" })}
                  {hint("Chapman-Richards shape. Blank = derive from Growth Rate. Must be > 1.")}
                </div>
              </div>
            </div>

            <div className="modal-section">
              <div className="section-label">Context</div>
              <div className="form-row full">
                <div className="fg"><label htmlFor="fCountries">Countries (comma-separated)</label>{input("fCountries", "text", "Kenya, Tanzania, Uganda")}</div>
              </div>
              <div className="form-row full">
                <div className="fg"><label htmlFor="fBiomeTags">Biome Tags (comma-separated)</label>{input("fBiomeTags", "text", "Tropical Moist Broadleaf Forests, Miombo Woodlands")}</div>
              </div>
              <div className="form-row full">
                <div className="fg">
                  <label htmlFor="fNotes">Notes</label>
                  <textarea id="fNotes" placeholder="Additional context or data quality notes…" value={form.fNotes} onChange={set("fNotes")}></textarea>
                </div>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button className="btn-cancel" onClick={close}>Cancel</button>
            <button className="btn-submit" id="submitBtn" onClick={() => void submit()} disabled={saving}>
              <span id="submitLabel">{saving ? "Saving…" : editId ? "Update Species" : "Save Species"}</span>
              {saving ? (
                <svg id="submitSpinner" className="spinner" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.6" strokeDasharray="22 22" strokeLinecap="round" /></svg>
              ) : (
                <svg id="submitArrow" viewBox="0 0 20 20" fill="none"><path d="M3 10h14M11 4l6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className={`toast${toast.error ? " error" : ""}${toast.show ? " show" : ""}`} id="toast" role="status">{toast.msg}</div>
    </>
  );
}
