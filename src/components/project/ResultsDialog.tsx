"use client";

import type { CardConfig } from "./cards";
import type { AnalysisDoc, ProjectData } from "./data";
import { fmtDate } from "./format";
import { Overlay } from "./Overlay";
import { CarbonResults } from "./results/Carbon";
import { ClimatologyResults } from "./results/Climatology";
import { ComparablesResults } from "./results/Comparables";
import { EligibilityResults } from "./results/Eligibility";
import { LulcResults } from "./results/Lulc";
import { SoilResults } from "./results/Soil";
import { SpeciesResults } from "./results/Species";
import { TopographyResults } from "./results/Topography";

/** The results dialog (templates/project.html #viewModalOverlay, project_detail.js openViewModal/buildResultHTML). */
export function ResultsDialog({ cardKey, cfg, doc, project, admin, fetcher, onClose }: {
  cardKey: string; cfg: CardConfig; doc: AnalysisDoc; project: ProjectData; admin: boolean; fetcher: typeof fetch; onClose: () => void;
}) {
  const carbon = cardKey === "CarbonSequestration" || cardKey.startsWith("study:");
  const body = carbon ? <CarbonResults d={doc} project={project} admin={admin} fetcher={fetcher} />
    : cardKey === "Eligibility" ? <EligibilityResults d={doc} />
    : cardKey === "Topography" ? <TopographyResults d={doc} />
    : cardKey === "Climatology" ? <ClimatologyResults d={doc} />
    : cardKey === "LULC" ? <LulcResults d={doc} />
    : cardKey === "Soil" ? <SoilResults d={doc} />
    : cardKey === "Species" ? <SpeciesResults d={doc} admin={admin} project={project} />
    : cardKey === "Comparables" ? <ComparablesResults d={doc} project={project} admin={admin} fetcher={fetcher} />
    : <p className="pd-no-renderer">No result renderer for this analysis type.</p>;
  return (
    <Overlay id="viewModalOverlay">
      <div className="modal">
        <div className="modal-head">
          <div className="modal-head-left">
            <div className={`modal-head-icon ac-icon ${cfg.iconClass}`} id="viewModalIcon" dangerouslySetInnerHTML={{ __html: cfg.icon }} />
            <div>
              <div className="modal-eyebrow" id="viewModalEyebrow">{fmtDate(doc.updated_at)}</div>
              <h2 id="viewModalTitle">{cfg.title} Results</h2>
            </div>
          </div>
          <button className="modal-close" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="modal-body" id="viewModalBody">{body}</div>
      </div>
    </Overlay>
  );
}
