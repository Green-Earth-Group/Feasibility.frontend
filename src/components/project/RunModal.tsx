"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { CardConfig } from "./cards";
import type { ProjectData } from "./data";
import { Overlay } from "./Overlay";

/**
 * The run dialog (templates/components/run_analysis_modal.html, project_detail.js openRunModal/handleRunAnalysis) and
 * each analysis' form (formFn/payloadFn of its project_detail_*_result.js). The carbon form is its own component,
 * passed in as `carbonForm`.
 */
const NOTE: CSSProperties = { fontSize: "0.85rem", color: "var(--text-muted)", lineHeight: 1.6 };
const NOTES: Record<string, string> = {
  Topography: "Topography analysis derives elevation, slope, and aspect from SRTM DEM data for the project boundary. No additional parameters are required.",
  Climatology: "Climatology analysis fetches CHIRPS precipitation and MODIS temperature data for the project region across all seasons (DJF, MAM, JJA, SON) from 2006 to present. No parameters required.",
  Species: "Species analysis queries GBIF for occurrence records within the project boundary, then ranks species by projected standing carbon (tC/ha) using the Chapman-Richards growth model and Chave et al. 2014 allometric equations for pre-feasibility screening.",
  Soil: "Soil analysis derives organic carbon stock and texture class from OpenLandMap data at the project boundary surface layer (0 cm depth). No additional parameters are required.",
  Comparables: "Compares this site's landscape (climate, ecology, soil, terrain and land cover, from Earth Engine) with registered carbon projects in the registry index, then summarises what the most similar projects report: species planted, planting models, community benefits, survival and carbon delivery. It uses a small, metered amount of Earth Engine time. Clients see the result only after it is made visible for them.",
};

type Build = () => Record<string, unknown>;
const num = (form: HTMLElement, id: string) => parseInt((form.querySelector<HTMLInputElement>(`#${id}`)?.value) ?? "");
const checked = (form: HTMLElement, id: string) => !!form.querySelector<HTMLInputElement>(`#${id}`)?.checked;

/** The form for an analysis, and how its payload is read (payloadFn). */
export function runForm(key: string, project: ProjectData, hasDoc: boolean): { body: ReactNode; payload: (form: HTMLElement) => Record<string, unknown> } {
  const id = project._id;
  if (key === "Eligibility") {
    return {
      body: (
        <>
          <div className="fg">
            <label>Analysis Year</label>
            <input type="number" id="rf_analysis_year" defaultValue="2024" min="2001" max="2024" />
            <div className="fg-hint">Last year of the recent-loss window (Hansen loss data: 2001–2024)</div>
          </div>
          <div className="form-row-2">
            <div className="fg">
              <label>Analysis Period (yrs)</label>
              <input type="number" id="rf_analysis_period" defaultValue="10" min="1" max="24" />
            </div>
          </div>
          <div className="fg-check">
            <input type="checkbox" id="rf_include_wetland" defaultChecked />
            <label htmlFor="rf_include_wetland">Include wetland exclusion</label>
          </div>
          <div className="fg-check">
            <input type="checkbox" id="rf_exclude_recent_loss" defaultChecked />
            <label htmlFor="rf_exclude_recent_loss">Exclude recent forest loss</label>
          </div>
        </>
      ),
      payload: (f) => ({ project_id: id, analysis_year: num(f, "rf_analysis_year"), analysis_period: num(f, "rf_analysis_period"), include_wetland: checked(f, "rf_include_wetland"), exclude_recent_loss: checked(f, "rf_exclude_recent_loss") }),
    };
  }
  if (key === "LULC") {
    return {
      body: (
        <>
          <div className="form-row-2">
            <div className="fg"><label>Start Year</label><input type="number" id="rf_start_year" defaultValue="2017" min="2015" max="2023" /></div>
            <div className="fg"><label>End Year</label><input type="number" id="rf_end_year" defaultValue="2024" min="2016" max="2025" /></div>
          </div>
          <div className="fg-hint" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Land use change is calculated between start and end year using Dynamic World classification.</div>
        </>
      ),
      payload: (f) => ({ project_id: id, start_year: num(f, "rf_start_year"), end_year: num(f, "rf_end_year") }),
    };
  }
  return {
    body: NOTES[key] ? <p style={NOTE}>{NOTES[key]}</p> : null,
    payload: () => (key === "Comparables" ? { project_id: id, rerun: hasDoc } : { project_id: id }),
  };
}

export async function runAnalysis(endpoint: string, payload: Record<string, unknown>, fetcher: typeof fetch): Promise<string | null> {
  try {
    const res = await fetcher(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return json?.detail?.message || json?.detail || json?.msg || "Request failed";
    return null;
  } catch (e) {
    return (e as Error).message || "Failed to initialize analysis. Please try again.";
  }
}

const Close = () => <svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
const Play = () => <svg viewBox="0 0 20 20" fill="none"><path d="M6 4l12 6-12 6V4z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>;

/**
 * After a run is queued the card shows it running (run_analysis_modal.js _runSingleAnalysis); a carbon study (study
 * mode, from the comparison's "New Study") posts to add-carbon-study instead and returns to the comparison.
 */
export function RunModal({ cfg, project, hasDoc, carbonForm, studyMode = false, onClose, fetcher, onQueued }: {
  cfg: CardConfig; project: ProjectData; hasDoc: boolean; carbonForm?: (onPayload: (b: Build) => void) => ReactNode; studyMode?: boolean;
  onClose: () => void; fetcher: typeof fetch; onQueued: (key: string, study: boolean) => void;
}) {
  const formRef = useRef<HTMLDivElement>(null);
  const carbonBuild = useRef<Build | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const isCarbon = cfg.key === "CarbonSequestration";
  const form = isCarbon ? null : runForm(cfg.key, project, hasDoc);

  const submit = async () => {
    setError("");
    setSuccess("");
    setBusy(true);
    let payload: Record<string, unknown>;
    try {
      payload = isCarbon ? carbonBuild.current!() : form!.payload(formRef.current!);
    } catch (e) {
      setError((e as Error).message || "Failed to initialize analysis. Please try again.");
      setBusy(false);
      return;
    }
    const study = isCarbon && studyMode;
    const problem = await runAnalysis(study ? "/api/analysis/add-carbon-study" : cfg.endpoint!, payload, fetcher);
    setBusy(false);
    if (problem) {
      const msg = String(problem);
      setError(study ? msg : /already/i.test(msg) ? `${cfg.title} has already been run for this project. If it failed, use the “Retry” button on the card instead.` : msg);
      return;
    }
    setSuccess(study ? "Carbon study queued — it will appear in the comparison shortly." : `${cfg.title} analysis initialized and queued for processing.`);
    setTimeout(() => onQueued(cfg.key, study), study ? 1400 : 1800);
  };

  return (
    <Overlay id="runModalOverlay">
      <div className="modal run-modal">
        <div className="modal-head">
          <div className="modal-head-left">
            <div className="modal-head-icon pd-modal-icon" id="runModalIcon"><span className="pd-sage"><Play /></span></div>
            <div>
              <div className="modal-eyebrow">Initialize Analysis</div>
              {/* carbon_compare.js retitles the run dialog it opens for a new study. */}
              <h2 id="runModalTitle">{isCarbon && studyMode ? "New carbon study" : `Run ${cfg.title}`}</h2>
            </div>
          </div>
          <button className="modal-close" aria-label="Close" onClick={onClose}><Close /></button>
        </div>
        <div className="modal-body">
          <div className={error ? "modal-error visible" : "modal-error"} id="runError">{error}</div>
          <div className={success ? "modal-success visible" : "modal-success"} id="runSuccess">{success}</div>
          <div id="runFormBody" ref={formRef}>{isCarbon ? carbonForm?.((b) => { carbonBuild.current = b; }) : form!.body}</div>
        </div>
        <div className="modal-footer">
          <button className="btn-cancel" onClick={onClose}>Cancel</button>
          <button className="btn-submit" id="runSubmitBtn" disabled={busy} onClick={() => void submit()}>
            <Play />
            <span id="runSubmitLabel">{busy ? "Initializing…" : "Initialize"}</span>
          </button>
        </div>
      </div>
    </Overlay>
  );
}
