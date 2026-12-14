"use client";

/** The hero's report buttons (templates/components/project_detail_project_overall.html, _syncReportButtonState). */
export function ReportActions({ generated, stale = false, reviewUrl, onUpdate, onView }: { generated: boolean; stale?: boolean; reviewUrl: string; onUpdate: () => void; onView: () => void }) {
  return (
    <div className="hero-report-actions" id="heroReportActions">
      <button className="hero-report-btn hero-report-btn--primary" id="heroGenerateBtn" title={stale ? "The selected carbon study changed — regenerate to update the report" : generated ? "Regenerate the report" : undefined} onClick={onUpdate}>
        <svg viewBox="0 0 20 20" fill="none" width="14" height="14"><path d="M10 2l1.5 4.5H16l-3.5 2.5 1.5 4.5L10 11l-4 2.5 1.5-4.5L4 6.5h4.5L10 2z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
        {" Update Report"}
      </button>
      <button className="hero-report-btn" id="heroPreviewBtn" disabled={!generated} onClick={onView}>
        <svg viewBox="0 0 20 20" fill="none" width="14" height="14"><path d="M5 3h10a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.3" /><path d="M7 7h6M7 10h6M7 13h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>
        {" View Report"}
      </button>
      {reviewUrl && (
        <a className="hero-report-btn" id="heroReviewLink" href={reviewUrl}>
          <svg viewBox="0 0 20 20" fill="none" width="14" height="14" aria-hidden="true"><path d="M4 15.5V16h.5l9.4-9.4-.5-.5L4 15.5zM12.6 4.4l3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {" Review report"}
        </a>
      )}
    </div>
  );
}
