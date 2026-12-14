"use client";

import { memo, useEffect } from "react";
import { Stylesheets } from "@/components/layout/Stylesheets";
import type { ReviewPageData } from "@/components/review/boot";
import { startReview, type ReviewDeps } from "@/components/review/controller";
import type { Identity } from "@/components/workspace/identity";
import { Sidebar } from "@/components/workspace/Sidebar";
import { UserMenu } from "@/components/workspace/UserMenu";
import { subscribe } from "@/lib/realtime";

/**
 * /admin/projects/{id}/review (templates/admin_review.html): the per-report review, admins only. The markup is the
 * template's; what fills it (the bar, the rail, the sections, the history, the dialogs) is written after mount by
 * src/components/review/controller.ts, the port of static/js/report_review.js, from the backend's review API. The
 * component never re-renders that part, so React and the controller never write the same nodes.
 */
const Filters = () => (
  <div className="rv-filters" role="group" aria-label="Show sections">
    <button type="button" className="rv-filter" data-filter="all" aria-pressed="true">All</button>
    <button type="button" className="rv-filter" data-filter="edited" aria-pressed="false">Edited</button>
    <button type="button" className="rv-filter" data-filter="decide" aria-pressed="false">Needs decision</button>
  </div>
);

const Review = memo(function Review({ data }: { data: ReviewPageData }) {
  const { boot } = data;
  const rfp = boot.kind === "rfp";
  return (
    <>
      <div className="rv-scroll" id="rvScroll">
        <header className="rv-bar" id="rvBar">
          <div className="rv-bar-row">
            <div className="rv-bar-title">
              <p className="rv-kind" id="rvKind">{data.kindLabel}</p>
              <h1 className="rv-title" id="rvTitle" tabIndex={-1}>{data.projectName}</h1>
            </div>
            <ul className="rv-chips" id="rvChips" aria-label="Review state"></ul>
            <div className="rv-bar-actions">
              <span className="rv-pdf" id="rvPdf">
                <span className="rv-pdf-label">{rfp ? "Report PDF" : "Customer PDF"}</span>
                <span className="rv-pdf-state" id="rvPdfState">Loading…</span>
              </span>
              <button type="button" className="btn-outline rv-btn" id="rvRebuild" hidden>Rebuild</button>
              <button type="button" className="btn-outline rv-btn" id="rvPreview" disabled>{rfp ? "Preview the PDF" : "Preview customer PDF"}</button>
              <button type="button" className="btn-primary rv-btn" id="rvRelease" disabled>{rfp ? "Approve report…" : "Release to customer…"}</button>
              <details className="rv-more" id="rvMore" hidden>
                <summary className="btn-outline rv-btn">More</summary>
                <div className="rv-more-menu">
                  <button type="button" className="btn-outline rv-btn" id="rvWithdraw"></button>
                </div>
              </details>
            </div>
          </div>
          <p className="rv-why" id="rvWhy"></p>
          <ul className="rv-problems" id="rvProblems" aria-label="What holds the release"></ul>
          <p className="rv-banner" id="rvBanner" tabIndex={-1} hidden></p>
        </header>

        <div className="rv-layout" id="rvLayout">
          <nav className="rv-rail" id="rvRailNav" aria-label="Sections">
            <Filters />
            <ol className="rv-rail-list" id="rvRail"></ol>
          </nav>

          <main className="rv-doc" id="rvDoc" aria-labelledby="rvTitle">
            <div className="rv-doc-head">
              <nav className="rv-jump" id="rvJumpNav" aria-label="Sections">
                <label htmlFor="rvJump">Section</label>
                <select id="rvJump" aria-describedby="rvJumpHint"></select>
                <span className="rv-sr" id="rvJumpHint">Choosing a section scrolls to it; Enter moves to it.</span>
                <Filters />
              </nav>
              <div className="rv-views" role="group" aria-label="Document view">
                <button type="button" className="rv-view" id="rvViewReport" data-view="report" aria-pressed="true">Customer report</button>
                <button type="button" className="rv-view" id="rvViewChanges" data-view="changes" aria-pressed="false">Changes since generation</button>
              </div>
              <button type="button" className="rv-keys-btn" id="rvKeysBtn" aria-haspopup="dialog">Keyboard shortcuts</button>
            </div>
            <p className="rv-notice" id="rvNotice" role="note" hidden></p>
            <div className="rv-sections" id="rvSections" aria-busy="true">
              <div className="rv-skeleton" aria-hidden="true"><span></span><span></span><span></span></div>
              <p className="rv-loading">Loading the report…</p>
            </div>
          </main>

          <aside className="rv-side" id="rvSide" aria-labelledby="rvSideTitle">
            <h2 className="rv-side-title" id="rvSideTitle">History</h2>
            <div className="rv-history" id="rvHistory"><p className="rv-muted">Loading…</p></div>
          </aside>
        </div>
      </div>
    </>
  );
});

const Dialogs = memo(function Dialogs() {
  return (
    <>
      <p className="rv-live" id="rvLive" role="status" aria-live="polite"></p>

      <dialog className="rv-dialog" id="rvDialog" aria-labelledby="rvDialogTitle">
        <form method="dialog" className="rv-dialog-form">
          <h2 id="rvDialogTitle"></h2>
          <div id="rvDialogBody"></div>
          <div className="rv-dialog-input" id="rvDialogInput" hidden>
            <label htmlFor="rvDialogText" id="rvDialogLabel"></label>
            <textarea id="rvDialogText" rows={3} maxLength={500}></textarea>
          </div>
          <p className="rv-dialog-error" id="rvDialogError" role="alert"></p>
          <div className="rv-dialog-actions">
            <button type="button" className="btn-outline rv-btn" id="rvDialogCancel">Cancel</button>
            <button type="button" className="btn-primary rv-btn" id="rvDialogOk"></button>
          </div>
        </form>
      </dialog>

      <dialog className="rv-dialog" id="rvKeys" aria-labelledby="rvKeysTitle">
        <form method="dialog" className="rv-dialog-form">
          <h2 id="rvKeysTitle">Keyboard shortcuts</h2>
          <dl className="rv-keys">
            <dt><kbd>J</kbd> / <kbd>K</kbd></dt><dd>Next or previous section</dd>
            <dt><kbd>E</kbd></dt><dd>Edit the section in view</dd>
            <dt><kbd>Ctrl</kbd> + <kbd>Enter</kbd></dt><dd>Save the section you are editing</dd>
            <dt><kbd>Esc</kbd></dt><dd>Stop editing (asks first when you changed the text)</dd>
            <dt><kbd>?</kbd></dt><dd>This list</dd>
          </dl>
          <div className="rv-dialog-actions"><button className="btn-primary rv-btn" value="close">Close</button></div>
        </form>
      </dialog>
    </>
  );
});

const LIVE: ReviewDeps = { subscribe };

export function AdminReviewPage({ identity, data, deps }: { identity: Identity; data: ReviewPageData; deps?: ReviewDeps }) {
  const { boot } = data;
  useEffect(() => startReview(data.boot, deps ?? LIVE), [data.boot, deps]);
  return (
    <>
      <Stylesheets sheets={["fonts", "project", "orderAdmin", "reportReview", "sidebarInline", "userMenuInline", "adminReviewPorted"]} />
      <Sidebar identity={identity} path={`/admin/projects/${boot.project_id}/review`} />
      <div className="main">
        <div className="topbar">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <a href="/admin/reviews">Reviews</a>
            <span className="breadcrumb-sep" aria-hidden="true">›</span>
            {boot.order_url && (
              <>
                <a href={boot.order_url}>{boot.ref}</a>
                <span className="breadcrumb-sep" aria-hidden="true">›</span>
              </>
            )}
            <a href={boot.project_url}>Project</a>
            <span className="breadcrumb-sep" aria-hidden="true">›</span>
            <span className="breadcrumb-current">Review</span>
          </nav>
          <div className="topbar-right rv-topbar-right">
            <UserMenu identity={identity} />
          </div>
        </div>
        <Review data={data} />
      </div>
      <Dialogs />
    </>
  );
}
