"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { showToast } from "@/components/ui/toast";
import { COUNTRY_LIST, DEFAULT_DIAL, createRequest, dialMatches, errorMessage, flagEmoji, problem, type Values } from "@/components/projects/newProject";

/**
 * The New Project form (templates/components/new_project_modal.html + static/js/new_project.js), shared by the
 * Overview and Projects pages. On success it calls onCreated (the original's `project:created` event).
 */
export interface MethodOverrideSettings {
  methods: Array<{ key: string; label: string }>;
  unstudied: string[];
  noteMin: number;
}

export interface NewProjectHandle {
  open: () => void;
}

const opts = (placeholder: string, values: string[]) => (
  <>
    <option value="">{placeholder}</option>
    {values.map((v) => <option key={v} value={v}>{v}</option>)}
  </>
);
const TYPES = ["Afforestation", "Reforestation", "Agroforestry", "REDD+ (Avoided Deforestation)", "Improved Forest Management", "Mangrove Restoration", "Grassland / Wetland Restoration"];
const SIZES = ["Less than 1,000 hectares", "1,000 – 4,000 hectares", "4,000 – 8,000 hectares", "8,000 – 15,000 hectares", "15,000 – 30,000 hectares", "30,000+ hectares"];
const OWNERSHIP = ["Private", "Community / Indigenous", "Government / Public", "NGO / Non-profit", "Corporate", "Mixed / Multiple"];
const TENURE = ["Less than 10 years", "10–20 years", "20–30 years", "30–50 years", "50+ years", "Freehold / Permanent"];
const LEGAL = ["Freehold Title", "Leasehold", "Concession Agreement", "Community / Customary Rights", "Government Concession", "Usufruct Rights", "Other"];

const Fg = ({ children }: { children: ReactNode }) => <div className="fg">{children}</div>;

export const NewProjectModal = forwardRef<NewProjectHandle, { override: MethodOverrideSettings | null; onCreated?: (data: unknown) => void; fetcher?: typeof fetch }>(
  function NewProjectModal({ override, onCreated, fetcher }, ref) {
    const [open, setOpen] = useState(false);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [dragging, setDragging] = useState(false);
    const [dial, setDial] = useState(DEFAULT_DIAL);
    const [ccOpen, setCcOpen] = useState(false);
    const [ccQuery, setCcQuery] = useState("");
    const [forceOn, setForceOn] = useState(false);
    const body = useRef<HTMLDivElement>(null);
    const errorBox = useRef<HTMLDivElement>(null);
    const combo = useRef<HTMLDivElement>(null);
    const ccSearch = useRef<HTMLInputElement>(null);

    const close = () => {
      setOpen(false);
      setError("");
    };
    useImperativeHandle(ref, () => ({ open: () => setOpen(true) }));

    useEffect(() => {
      document.body.style.overflow = open ? "hidden" : "";
    }, [open]);
    useEffect(() => {
      const esc = (e: KeyboardEvent) => {
        if (e.key === "Escape") close();
      };
      const outside = (e: MouseEvent) => {
        if (combo.current && !combo.current.contains(e.target as Node)) setCcOpen(false);
      };
      document.addEventListener("keydown", esc);
      document.addEventListener("click", outside);
      return () => {
        document.removeEventListener("keydown", esc);
        document.removeEventListener("click", outside);
      };
    }, []);

    const fail = (msg: string, focus?: string) => {
      setError(msg);
      if (focus) (body.current?.querySelector(`#${focus}`) as HTMLElement | null)?.focus();
      requestAnimationFrame(() => errorBox.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }));
    };

    const values = (): Values => {
      const out: Values = {};
      body.current?.querySelectorAll<HTMLInputElement>("input[id], select[id], textarea[id]").forEach((el) => {
        if (el.type !== "file" && el.type !== "checkbox") out[el.id] = el.value;
      });
      return out;
    };

    const submit = async () => {
      setError("");
      const v = values();
      const ov = override ? { on: forceOn, method: v.forceMethod ?? "", note: v.forceNote ?? "", min: override.noteMin } : null;
      const p = problem(v, file, ov);
      if (p) return fail(p.msg, p.focus);
      setBusy(true);
      try {
        const { url, body: form } = createRequest(v, `+${dial.d}`, file!, ov?.on ? { method: ov.method, note: ov.note } : null);
        const res = await (fetcher ?? fetch)(url, { method: "POST", body: form });
        if (res.status === 413) return fail("The boundary file is larger than 20 MB. Export the boundary again with only the project area.");
        let json: { success?: boolean; data?: unknown } & Parameters<typeof errorMessage>[0];
        try {
          json = await res.json();
        } catch {
          return fail(`The project could not be created (error ${res.status}). Please try again.`);
        }
        if (!res.ok || !json?.success) return fail(errorMessage(json));
        close();
        showToast("Project created successfully");
        onCreated?.(json.data);
      } catch {
        fail("Network error — please check your connection and try again.");
      } finally {
        setBusy(false);
      }
    };

    const pick = (f: File | undefined) => f && setFile(f);

    return (
      <>
        <Stylesheets sheets={["newProjectForm", "toast"]} />
        <div className={open ? "modal-overlay open" : "modal-overlay"} id="modalOverlay" onClick={(e) => e.target === e.currentTarget && close()}>
          <div className="modal" id="modal">
            <div className="modal-head">
              <div className="modal-head-left">
                <div className="modal-eyebrow">Feasibility.Earth</div>
                <h2>New Project</h2>
              </div>
              <button className="modal-close" onClick={close} aria-label="Close">
                <svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
              </button>
            </div>
            <div className="modal-body" ref={body}>
              <div className={error ? "modal-error visible" : "modal-error"} id="modalError" ref={errorBox}>{error}</div>
              <div className="modal-section">
                <div className="section-label">Project Information</div>
                <div className="form-row">
                  <Fg><label htmlFor="pName">Project Name *</label><input type="text" id="pName" placeholder="e.g. Amazon Basin Restore" maxLength={200} /></Fg>
                  <Fg><label htmlFor="pType">Project Type *</label><select id="pType">{opts("Select type", TYPES)}</select></Fg>
                </div>
                <div className="form-row">
                  <Fg><label htmlFor="pCountry">Country *</label><select id="pCountry">{opts("Select country", COUNTRY_LIST.map((c) => c.n))}</select></Fg>
                  <Fg><label htmlFor="pSize">Project Size *</label><select id="pSize">{opts("Select size", SIZES)}</select></Fg>
                </div>
                <div className="form-row full">
                  <Fg><label htmlFor="pDesc">Description *</label><textarea id="pDesc" placeholder="Brief description of the project goals and scope…" maxLength={1000} /></Fg>
                </div>
                <div className="form-row">
                  <Fg><label htmlFor="pOwnership">Ownership Type *</label><select id="pOwnership">{opts("Select ownership type", OWNERSHIP)}</select></Fg>
                  <Fg><label htmlFor="pTenure">Tenure Duration *</label><select id="pTenure">{opts("Select tenure duration", TENURE)}</select></Fg>
                </div>
                <div className="form-row full">
                  <Fg><label htmlFor="pLegal">Legal Rights *</label><select id="pLegal">{opts("Select legal rights", LEGAL)}</select></Fg>
                </div>
              </div>
              <div className="modal-section">
                <div className="section-label">Contact Information</div>
                <div className="form-row">
                  <Fg><label htmlFor="cName">Full Name *</label><input type="text" id="cName" placeholder="Jane Smith" maxLength={100} /></Fg>
                  <Fg><label htmlFor="cEmail">Email *</label><input type="email" id="cEmail" placeholder="jane@organisation.org" /></Fg>
                </div>
                <div className="form-row">
                  <Fg>
                    <label htmlFor="cPhone">Phone *</label>
                    <div className="phone-group">
                      <div className="cc-combo" id="ccCombo" ref={combo}>
                        <button
                          type="button"
                          className="cc-trigger"
                          id="ccTrigger"
                          aria-haspopup="listbox"
                          aria-expanded={ccOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCcOpen((o) => !o);
                            setCcQuery("");
                            setTimeout(() => ccSearch.current?.focus(), 20);
                          }}
                        >
                          <span id="ccTriggerLabel">{`${flagEmoji(dial.c)} +${dial.d}`}</span>
                          <svg className="cc-chev" viewBox="0 0 16 16" fill="none"><path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        </button>
                        <div className={ccOpen ? "cc-pop open" : "cc-pop"} id="ccPop">
                          <input type="text" id="ccSearch" ref={ccSearch} placeholder="Search code or country…" autoComplete="off" value={ccQuery} onChange={(e) => setCcQuery(e.target.value)} />
                          <div className="cc-list" id="ccList">
                            {dialMatches(ccQuery).length ? (
                              dialMatches(ccQuery).map((c) => (
                                <div
                                  key={c.c}
                                  className="cc-opt"
                                  role="option"
                                  aria-selected={c.c === dial.c}
                                  onClick={() => {
                                    setDial(c);
                                    setCcOpen(false);
                                  }}
                                >
                                  {flagEmoji(c.c)} <b>+{c.d}</b> <span>{c.n}</span>
                                </div>
                              ))
                            ) : (
                              <div className="cc-empty">No match</div>
                            )}
                          </div>
                        </div>
                        <input type="hidden" id="cPhoneCode" value={`+${dial.d}`} />
                      </div>
                      <input type="tel" id="cPhone" placeholder="712 345 678" maxLength={20} />
                    </div>
                  </Fg>
                  <Fg><label htmlFor="cTitle">Job Title *</label><input type="text" id="cTitle" placeholder="Project Manager" maxLength={100} /></Fg>
                </div>
                <div className="form-row">
                  <Fg><label htmlFor="cCompany">Company *</label><input type="text" id="cCompany" placeholder="e.g. Acme Reforestation Ltd." maxLength={200} /></Fg>
                  <Fg><label htmlFor="cWebsite">Company Website</label><input type="url" id="cWebsite" placeholder="https://example.com" maxLength={200} /></Fg>
                </div>
              </div>
              <div className="modal-section">
                <div className="section-label">Project Boundary</div>
                <label
                  className={file ? "file-drop has-file" : "file-drop"}
                  // Set on the live element only (CSSOM), as the original: never a style attribute in served HTML.
                  style={dragging ? { borderColor: "var(--forest-sage)" } : undefined}
                  htmlFor="kmlFile"
                  id="fileDrop"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    pick(e.dataTransfer.files[0]);
                  }}
                >
                  <svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M14 6v14M9 11l5-5 5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M4 22h20" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                  <p>Drag &amp; drop your <span>.kml</span> or <span>.kmz</span> file here,<br />or click to browse</p>
                  <div className="file-name" id="fileName">{file ? `✓ ${file.name}` : ""}</div>
                  <input type="file" id="kmlFile" accept=".kml,.kmz" onChange={(e) => pick(e.target.files?.[0])} />
                </label>
              </div>
              <div className="modal-section">
                <div className="section-label">Optional</div>
                <div className="form-row full">
                  <Fg><label htmlFor="pDetail">Project Detail</label><textarea id="pDetail" placeholder="Additional notes, methodology context, or special considerations…" maxLength={1000} /></Fg>
                </div>
                <div className="form-row full">
                  <Fg><label htmlFor="pCallback">Webhook / Callback URL</label><input type="url" id="pCallback" placeholder="https://your-system.com/webhook/notify" /></Fg>
                </div>
              </div>
              {override && (
                <div className="modal-section method-override" id="methodOverride">
                  <div className="section-label">Method check (admins only)</div>
                  <p className="method-override-hint" id="methodOverrideHint">
                    The method check applies to created projects: a type no method of ours studies ({override.unstudied.join(", ")}) is refused. To run one of our methods over it anyway, tick the box and say why: the project takes that method&apos;s type, and the reason is kept with the project.
                  </p>
                  <label className="method-override-toggle" htmlFor="forceMethodOn">
                    <input type="checkbox" id="forceMethodOn" data-note-min={override.noteMin} aria-controls="forceFields" aria-expanded={forceOn} checked={forceOn} onChange={(e) => setForceOn(e.target.checked)} />
                    <span>Run a method over the method check</span>
                  </label>
                  <div className="form-row full method-override-fields" id="forceFields" hidden={!forceOn}>
                    <Fg>
                      <label htmlFor="forceMethod">Method to run</label>
                      <select id="forceMethod">{override.methods.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select>
                    </Fg>
                    <Fg>
                      <label htmlFor="forceNote">Reason (at least {override.noteMin} characters)</label>
                      <textarea id="forceNote" maxLength={500} aria-describedby="methodOverrideHint" placeholder="Why this project may run under this method…" />
                    </Fg>
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-cancel" onClick={close}>Cancel</button>
              <button className="btn-submit" id="submitBtn" disabled={busy} onClick={() => void submit()}>
                <span id="submitLabel">{busy ? "Creating…" : "Create Project"}</span>
                {/* One of the two at a time (the original toggled style.display; this app's CSP allows no style attribute in served HTML). */}
                {!busy && <svg id="submitArrow" viewBox="0 0 20 20" fill="none"><path d="M3 10h14M11 4l6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                {busy && <svg id="submitSpinner" className="spinner" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.6" strokeDasharray="22 22" strokeLinecap="round" /></svg>}
              </button>
            </div>
          </div>
        </div>
      </>
    );
  },
);

/** The override's settings, from the backend's own rendered modal (admins only, while the method check applies). */
export function readMethodOverride(root: import("node-html-parser").HTMLElement): MethodOverrideSettings | null {
  const box = root.querySelector("#methodOverride");
  if (!box) return null;
  const hint = box.querySelector("#methodOverrideHint")?.textContent.replace(/\s+/g, " ") ?? "";
  const listed = /studies \((.*?)\) is refused/.exec(hint)?.[1] ?? "";
  return {
    methods: box.querySelectorAll("#forceMethod option").map((o) => ({ key: o.getAttribute("value") ?? "", label: o.textContent.trim() })),
    unstudied: listed ? listed.split(", ") : [],
    noteMin: Number(box.querySelector("#forceMethodOn")?.getAttribute("data-note-min")) || 10,
  };
}
