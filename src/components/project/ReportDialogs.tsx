"use client";

import { useMemo, useState } from "react";
import { collectFigures, parsePreviewMd, REPORT_MD_ORDER, sectionMd } from "@/lib/report/render";
import { message, settle, type Subscribe } from "@/lib/report/runs";
import type { Board, CardConfig } from "./cards";
import type { ProjectData } from "./data";
import { Overlay } from "./Overlay";
import { retryAnalysis } from "./status";

/**
 * Update Report and the report preview (templates/components/project_detail_project_overall.html and
 * static/js/project_detail_project_overall.js): choosing analyses and tone, the generate run (followed to its end),
 * the reviewed-edits question, the preview, and the client and admin PDFs.
 */
const TONES = [
  { key: "technical", name: "Technical", desc: "For methodology experts & reviewers. Precise, dataset-referenced." },
  { key: "investor", name: "Investor", desc: "For financiers. Emphasises eligible area & sequestration upside." },
  { key: "regulatory", name: "Regulatory", desc: "For validators & regulators. Auditable, IPCC Tier 1, conservative." },
];
const Close = () => <svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
const Star = ({ w = 14 }: { w?: number }) => <svg viewBox="0 0 20 20" fill="none" width={w}><path d="M10 2l1.5 4.5H16l-3.5 2.5 1.5 4.5L10 11l-4 2.5 1.5-4.5L4 6.5h4.5L10 2z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>;
const Down = () => <svg viewBox="0 0 20 20" fill="none" width="14"><path d="M10 3v9M6 8l4 4 4-4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /><path d="M3 15h14" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>;

/** The ordered report markdown, from the project and its analyses (_collectReportMd). */
export function reportMarkdown(project: ProjectData, analyses: Record<string, unknown>): string {
  const docs = Object.values(analyses) as Array<Record<string, unknown> | undefined>;
  const figures = collectFigures({ ...project, analysis: docs });
  const map: Record<string, string> = {};
  for (const key of REPORT_MD_ORDER) {
    if (project[key]) { map[key] = sectionMd(key, project[key], figures); continue; }
    for (const a of docs) {
      const res = a?.result as Record<string, unknown> | undefined;
      if (a?.[key]) { map[key] = sectionMd(key, a[key], figures); break; }
      if (res?.[key]) { map[key] = sectionMd(key, res[key], figures); break; }
    }
  }
  return REPORT_MD_ORDER.filter((k) => map[k]).map((k) => map[k]).join("\n\n---\n\n");
}

export interface GenerateProps {
  project: ProjectData;
  board: Board;
  configs: CardConfig[];
  generated: boolean;
  carbonOnly: boolean;
  fetcher: typeof fetch;
  subscribe?: Subscribe;
  onClose: () => void;
  /** The run's answer: the project's new sections and analyses. */
  onDone: (json: Record<string, unknown>) => void;
  /** An analysis retried here: the fresh project. */
  onProject: (p: ProjectData) => void;
}

type Step = { kind: "choose" } | { kind: "running"; status: string; item: string; spinner: boolean; failed: boolean };

export function GenerateReportDialog({ project, board, configs, generated, carbonOnly, fetcher, subscribe, onClose, onDone, onProject }: GenerateProps) {
  const done = (k: string) => board.analyses[k]?.status === "Completed";
  const [selected, setSelected] = useState<Set<string>>(() => new Set(configs.filter((c) => done(c.key)).map((c) => c.key)));
  const [tone, setTone] = useState("technical");
  const [context, setContext] = useState("");
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const fast = generated && carbonOnly;

  const completed = configs.filter((c) => done(c.key)).length;
  const failed = configs.filter((c) => board.analyses[c.key]?.status === "Failed").length;
  const toggle = (k: string) => setSelected((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const all = (v: boolean) => setSelected((s) => { const n = new Set(s); configs.forEach((c) => { if (done(c.key)) { if (v) n.add(c.key); else n.delete(c.key); } }); return n; });

  const retry = async (key: string) => {
    const doc = board.analyses[key];
    if (!doc?._id) return;
    const problem = await retryAnalysis(String(doc._id), fetcher);
    if (problem) { window.alert(`${key}: ${problem}`); return; }
    onProject({ ...project, analysis: (project.analysis ?? []).map((a) => (a._id === doc._id ? { ...a, status: "Pending", error: null } : a)) });
    void poll(key, 40);
  };
  const poll = async (key: string, tries: number): Promise<void> => {
    if (tries <= 0) return;
    try {
      const res = await fetcher(`/api/project/${project._id}`);
      if (res.ok) {
        const data = (await res.json())?.data || {};
        if (data.analysis) onProject({ ...project, analysis: data.analysis });
        const st = (data.analysis || []).find((a: { type: string }) => a.type === key)?.status;
        if (st === "Completed" || st === "Failed") return;
      }
    } catch { /* keeps polling */ }
    setTimeout(() => void poll(key, tries - 1), 5000);
  };

  const run = async () => {
    const endpoint = fast ? `/api/report/regenerate-carbon/${project._id}` : `/api/report/generate-report/${project._id}`;
    const runningText = fast ? "Updating introduction, methodology, carbon & conclusion..." : "Generating report...";
    setStep({ kind: "running", status: runningText, item: fast ? "Updating introduction, methodology, carbon & conclusion sections..." : "Generating feasibility report...", spinner: true, failed: false });
    const setStatus = (status: string) => setStep((s) => (s.kind === "running" ? { ...s, status } : s));
    try {
      const body: Record<string, unknown> = { report_tone: tone, extra_context: context.trim(), include_types: Array.from(selected) };
      const opts = (b: Record<string, unknown>): RequestInit => fast ? { method: "POST" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) };
      let res = await fetcher(endpoint, opts(body));
      if (res.status === 409 && !fast) {
        const refused = await res.clone().json().catch(() => ({}));
        if (refused?.code === "EDITS_PRESENT") {
          const names = Array.isArray(refused.sections) ? refused.sections.join(", ") : "";
          const go = window.confirm(`This report has reviewed edits in: ${names}. Updating the report rewrites the sections it regenerates, and their edits are set aside (they stay in History on the review page). Sections the update leaves alone keep their edits. Update anyway?`);
          if (!go) throw new Error("Not updated: the reviewed edits are kept.");
          res = await fetcher(endpoint, opts({ ...body, discard_review_edits: true }));
        }
      }
      let json = await settle(res, {
        projectId: project._id, fetcher, subscribe,
        onActive: (msg) => setStatus(msg || "This report is already being updated..."),
        onStatus: (s) => { if (s === "Queued") setStatus("Waiting for a free worker..."); else if (s === "Running") setStatus(runningText); },
      });
      if (!json) {
        if (!res.ok) throw new Error(message(await res.json().catch(() => ({})), "Report generation failed"));
        json = await res.json();
      }
      setStep({ kind: "running", status: "Report ready", item: "✓ Report generated successfully", spinner: false, failed: false });
      onDone(json ?? {});
    } catch (e) {
      setStep({ kind: "running", status: (e as Error).message || "Failed to generate report", item: "✕ Report generation failed", spinner: false, failed: true });
    }
  };

  return (
    <Overlay id="genReportModalOverlay">
      <div className="modal gen-modal">
        <div className="modal-head">
          <div className="modal-head-left">
            <div className="modal-head-icon ac-icon green"><Star w={20} /></div>
            <div>
              <div className="modal-eyebrow">Feasibility report</div>
              <h2 className="modal-title">Update Report</h2>
            </div>
          </div>
          <button className="modal-close" aria-label="Close" onClick={onClose}><Close /></button>
        </div>
        <div className="modal-body" id="genReportModalBody">
          {step.kind === "choose" ? (
            <div id="genStep1">
              <p className="gen-intro">Choose the analyses to include. Introduction, methodology and conclusion are always written. Retry any failed analysis, then add it to the report.</p>
              <div className="gen-toolbar">
                <span className="gen-toolbar-lbl">Analyses</span>
                <div>
                  <button className="gen-linkbtn" onClick={() => all(true)}>Select all</button>{" "}
                  <button className="gen-linkbtn" onClick={() => all(false)}>Clear</button>
                </div>
              </div>
              <div className="gen-analysis-list" id="genAnalysisList">
                {configs.map((cfg) => {
                  const data = board.analyses[cfg.key];
                  const status = data?.status || "Not Started";
                  const isDone = status === "Completed";
                  const isFail = status === "Failed";
                  const pill = isDone ? ["ok", "Ready"] : isFail ? ["fail", "Failed"] : status === "Running" ? ["warn", "Running"] : status === "Pending" ? ["warn", "Pending"] : ["muted", "Not run"];
                  return (
                    <div key={cfg.key} className={`gen-row ${isDone ? "" : "is-dim"}`}>
                      <label className="gen-cb">
                        <input type="checkbox" aria-label={cfg.title} checked={selected.has(cfg.key) && isDone} disabled={!isDone} onChange={() => toggle(cfg.key)} />
                        <span className="box"><svg viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2l2.2 2.3L9.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                      </label>
                      <div className={`gen-row-icon ${cfg.iconClass || ""}`} dangerouslySetInnerHTML={{ __html: cfg.icon || "" }} />
                      <div className="gen-row-main">
                        <div className="gen-row-name">{cfg.title}</div>
                        <div className={`gen-row-sub ${isFail ? "err" : ""}`}>{isFail && data?.error ? String(data.error) : cfg.subtitle}</div>
                      </div>
                      <div className="gen-row-right">
                        <span className={`gen-pill ${pill[0]}`}><span className="dot" />{pill[1]}</span>
                        {isFail && (
                          <button type="button" className="gen-retry" onClick={() => void retry(cfg.key)}>
                            <svg viewBox="0 0 16 16" fill="none"><path d="M13 8a5 5 0 1 1-1.46-3.54M13 3v2.5h-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg> Retry
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="gen-tone-section">
                <span className="gen-toolbar-lbl">Report tone</span>
                <div className="gen-tones" id="genTones">
                  {TONES.map((t) => (
                    <button key={t.key} type="button" className={`gen-tone ${tone === t.key ? "active" : ""}`} onClick={() => setTone(t.key)}>
                      <span className="t-name">{t.name} <svg className="tick" viewBox="0 0 14 14" fill="none"><path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                      <span className="t-desc">{t.desc}</span>
                    </button>
                  ))}
                </div>
                <details className="gen-context">
                  <summary>
                    <svg viewBox="0 0 16 16" fill="none" width="13"><path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    Add context for the writer (optional)
                  </summary>
                  <textarea id="genExtraContext" value={context} onChange={(e) => setContext(e.target.value)} placeholder="e.g. Emphasise community co-benefits and the 40-year permanence commitment." />
                </details>
              </div>
            </div>
          ) : (
            <div id="genStep2">
              <div className="gen-progress-header">
                {step.spinner && <div className="gen-spinner" id="genSpinner" />}
                <span id="genStatusText" className="gen-status-text">{step.status}</span>
              </div>
              <div className="gen-progress-list" id="genProgressList"><div className="gen-progress-item">{step.item}</div></div>
            </div>
          )}
        </div>
        <div className="modal-footer" id="genReportFooter">
          {step.kind === "choose" ? (
            <>
              <div className="gen-sel-summary" id="genSelSummary">
                <b>{selected.size}</b> of <b>{completed}</b> selected
                {failed > 0 && <> · <span className="gen-fail-count"><b>{failed}</b> failed</span></>}
              </div>
              <div className="gen-foot-actions">
                <button className="hero-report-btn" onClick={onClose}>Cancel</button>
                <button className="hero-report-btn hero-report-btn--primary" id="genReportSubmitBtn" disabled={selected.size === 0} onClick={() => void run()}>
                  <Star /> <span id="genReportSubmitLabel">Update Report</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <button className="hero-report-btn" onClick={onClose}>Close</button>
              {step.failed && <button className="hero-report-btn hero-report-btn--primary" onClick={() => setStep({ kind: "choose" })}>Retry</button>}
            </>
          )}
        </div>
      </div>
    </Overlay>
  );
}

/** The client PDF, or for an admin the admin copy with Annex A (handlePDFDownload): a presigned link opened in a new tab. */
export async function downloadPdf(project: ProjectData, view: "client" | "admin", fetcher: typeof fetch): Promise<void> {
  const wantView = project.viewer_audience === "admin" && view === "admin" ? "admin" : "client";
  const win = window.open("", "_blank");
  try {
    const res = await fetcher(`/api/report/${project._id}/pdf${wantView === "admin" ? "?view=admin" : ""}`);
    if (!res.ok) {
      win?.close();
      window.alert(res.status === 409 ? "Please generate the report before downloading the PDF." : wantView === "admin" ? "Could not render the admin copy (with Annex A). Please try again." : "Could not prepare the PDF. Please try again.");
      return;
    }
    const url = (await res.json())?.data?.url;
    if (!url) {
      win?.close();
      window.alert("No download URL was returned. Please try again.");
      return;
    }
    if (win) win.location.href = url;
    else window.location.href = url;
  } catch {
    win?.close();
    window.alert("Failed to download the PDF. Please try again.");
  }
}

export function ReportPreviewDialog({ project, analyses, fetcher, onClose }: { project: ProjectData; analyses: Record<string, unknown>; fetcher: typeof fetch; onClose: () => void }) {
  const html = useMemo(() => parsePreviewMd(reportMarkdown(project, analyses)), [project, analyses]);
  const [busy, setBusy] = useState<"" | "client" | "admin">("");
  const admin = project.viewer_audience === "admin";
  const pdf = async (view: "client" | "admin") => { setBusy(view); await downloadPdf(project, view, fetcher); setBusy(""); };
  return (
    <Overlay id="reportPreviewModalOverlay">
      <div className="modal preview-modal">
        <div className="modal-head">
          <div className="modal-head-left">
            <div className="modal-head-icon ac-icon green"><svg viewBox="0 0 20 20" fill="none"><path d="M5 3h10a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.3" /><path d="M7 7h6M7 10h6M7 13h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg></div>
            <div>
              <div className="modal-eyebrow" id="reportPreviewDate">Generated {new Date().toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}</div>
              <h2 className="modal-title">Full Report Preview</h2>
            </div>
          </div>
          <button className="modal-close" aria-label="Close" onClick={onClose}><Close /></button>
        </div>
        <div className="modal-body preview-body" id="reportPreviewBody">
          {html.trim() ? <div className="report-preview-content" dangerouslySetInnerHTML={{ __html: html }} /> : <div className="rpv-empty">No report content found. Please generate the report first.</div>}
        </div>
        <div className="modal-footer">
          <button className="hero-report-btn" onClick={onClose}>Close</button>
          {admin && (
            <button className="hero-report-btn" id="reportPreviewAdminPdfBtn" data-admin-pdf disabled={busy === "admin"} onClick={() => void pdf("admin")} title="Internal review copy: includes Annex A (similar projects) even while the client cannot see it">
              <Down /> Admin copy (with Annex A)
            </button>
          )}
          <button className="hero-report-btn hero-report-btn--primary" id="reportPreviewDownloadBtn" disabled={busy === "client"} onClick={() => void pdf("client")}>
            <Down /> Download PDF
          </button>
        </div>
      </div>
    </Overlay>
  );
}
