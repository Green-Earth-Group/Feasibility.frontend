"use client";

import type { Board, CardConfig } from "./cards";
import { activeCards, shownCard, studyCard } from "./cards";
import type { AnalysisDoc } from "./data";
import { fmtDate } from "./format";

/** The analysis cards (renderAnalysisGrid / renderCard / renderCardBody in static/js/project_detail.js). */
export interface CardActions {
  view: (key: string) => void;
  run: (key: string) => void;
  retry: (key: string) => void;
}

const Arrow = () => <svg viewBox="0 0 16 16" fill="none"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const RetryIcon = () => <svg viewBox="0 0 16 16" fill="none"><path d="M13 8a5 5 0 1 1-1.46-3.54M13 3v2.5h-2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const stop = (fn: () => void) => (e: React.MouseEvent) => {
  e.stopPropagation();
  fn();
};

function statusOf(data?: AnalysisDoc) {
  const status = data?.status || "Not Started";
  const key = status === "Completed" ? "completed" : status === "Running" ? "running" : status === "Failed" ? "failed" : "not-started";
  const dot = status === "Completed" ? "c" : status === "Running" ? "r" : status === "Failed" ? "f" : "n";
  return { status, key, dot };
}

function Body({ cfg, data, status, locked, act }: { cfg: CardConfig; data?: AnalysisDoc; status: string; locked: boolean; act: CardActions }) {
  if (status === "Completed" && data) {
    let stats: Array<{ label: string; value: string }> = [];
    try {
      stats = cfg.summary(data);
    } catch {
      stats = [];
    }
    return (
      <div className="ac-stats">
        {stats.map((s, i) => (
          <div key={i}>
            <div className="ac-stat-label">{s.label}</div>
            {/* Values are built and escaped in cards.ts (a few carry a styled span). */}
            <div className="ac-stat-value" dangerouslySetInnerHTML={{ __html: String(s.value) }} />
          </div>
        ))}
      </div>
    );
  }
  if (status === "Running")
    return (
      <>
        <div className="ac-running"><div className="ac-running-bar"><div className="ac-running-fill" /></div><span className="ac-running-text">In progress</span></div>
        <p className="pd-running-note">Analysis is queued and being processed. This may take several minutes.</p>
      </>
    );
  if (locked) return <div className="ac-cta"><p className="ac-muted-text">Not available yet.</p></div>;
  if (status === "Failed")
    return (
      <div className="ac-cta">
        <p className="ac-error-text">{data?.error ? String(data.error) : "The analysis did not complete."}</p>
        <button className="ac-retry-btn" onClick={stop(() => act.retry(cfg.key))}><RetryIcon /> Retry {cfg.title}</button>
      </div>
    );
  return (
    <div className="ac-cta">
      <p>{cfg.subtitle} analysis has not been run yet for this project.</p>
      <button className="ac-run-btn" onClick={stop(() => act.run(cfg.key))}>
        <svg viewBox="0 0 20 20" fill="none"><path d="M6 4l12 6-12 6V4z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
        Run {cfg.title}
      </button>
    </div>
  );
}

function Card({ cfg, data, cardKey, idx, admin, act }: { cfg: CardConfig; data?: AnalysisDoc; cardKey: string; idx: number; admin: boolean; act: CardActions }) {
  const { status, key, dot } = statusOf(data);
  const locked = cfg.adminOnlyActions === true && !admin;
  const click = () => {
    if (status === "Completed") act.view(cardKey);
    else if (locked || status === "Running" || cardKey.startsWith("study:")) return;
    else if (status === "Failed") act.retry(cardKey);
    else act.run(cardKey);
  };
  return (
    <div
      className={`analysis-card status-${key}${cfg.isStudy ? " is-study" : ""}`}
      // The staggered entrance, set on the live element (CSSOM): never a style attribute in served HTML.
      ref={(el) => { if (el) el.style.animationDelay = `${(idx * 0.06).toFixed(2)}s`; }}
      onClick={click}
    >
      <div className="ac-header">
        <div className="ac-header-left">
          <div className={`ac-icon ${cfg.iconClass}`} dangerouslySetInnerHTML={{ __html: cfg.icon }} />
          <div>
            <div className="ac-title">{cfg.title}{cfg.isStudy && <> <span className="ac-study-tag">study</span></>}</div>
            <div className="ac-subtitle">{cfg.subtitle}</div>
          </div>
        </div>
        <span className={`status-pill ${key}`}><span className={`status-dot ${dot}`} /> {status}</span>
      </div>
      <div className="ac-body"><Body cfg={cfg} data={data} status={status} locked={locked} act={act} /></div>
      <div className="ac-footer">
        <span className="ac-date">{data ? fmtDate(data.updated_at) : "Never run"}</span>
        {status === "Completed" ? (
          <button className="ac-view-btn" onClick={stop(() => act.view(cardKey))}>View Results <Arrow /></button>
        ) : status === "Running" ? (
          <span className="pd-processing">Processing…</span>
        ) : locked ? (
          <span className="ac-muted-text">Not available yet</span>
        ) : status === "Failed" ? (
          <button className="ac-retry-btn" onClick={stop(() => act.retry(cardKey))}>Retry <RetryIcon /></button>
        ) : cfg.isStudy ? (
          <span className="pd-study-note">Comparison study</span>
        ) : (
          <button className="ac-view-btn" onClick={stop(() => act.run(cardKey))}>Initialize <Arrow /></button>
        )}
      </div>
    </div>
  );
}

export function AnalysisGrid({ board, admin, act, onCompare }: { board: Board; admin: boolean; act: CardActions; onCompare: () => void }) {
  const active = activeCards(board);
  const completed = active.filter((c) => board.analyses[c.key]?.status === "Completed").length;
  return (
    <div>
      <div className="section-head">
        <h2>Analyses</h2>
        <div className="pd-section-actions">
          <button className="cc-open-btn" onClick={onCompare} title="Compare carbon sequestration growth models">
            <svg viewBox="0 0 20 20" fill="none"><path d="M3 17V8M9 17V4M15 17v-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            Compare carbon studies
          </button>
          <span className="section-count" id="analysesCount">{`${completed} of ${active.length} completed`}</span>
        </div>
      </div>
      <div className="analysis-grid" id="analysisGrid">
        {board.cards.map((cfg, i) => (
          <Card key={cfg.key} cfg={shownCard(cfg, board.analyses[cfg.key])} data={board.analyses[cfg.key]} cardKey={cfg.key} idx={i} admin={admin} act={act} />
        ))}
        {board.studies.map((doc, i) => (
          <Card key={String(doc._id)} cfg={studyCard(doc)} data={doc} cardKey={`study:${doc._id}`} idx={board.cards.length + i} admin={admin} act={act} />
        ))}
      </div>
    </div>
  );
}
