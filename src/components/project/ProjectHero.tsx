import type { ReactNode } from "react";
import type { Board } from "./cards";
import { activeCards, progress } from "./cards";
import type { ProjectData, ProjectExtras } from "./data";
import { fmtDate } from "./format";

/** The project's hero (templates/components/project_detail_project_overall.html, renderHero). */
const failing = (r: string) => /below|exceeds|not available/.test(r.toLowerCase());
const withSlopeUnit = (r: string) => String(r).replace(/^(Average slope \()(-?\d+(?:\.\d+)?)(\))/, "$1$2°$3");
const haText = (n: unknown) => (n ? `${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })} ha` : "—");

const Check = () => <svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M3 8l3 3 7-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Cross = () => <svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>;
const Shield = ({ pass }: { pass: boolean }) => (
  <svg width="15" height="15" viewBox="0 0 20 20" fill="none">
    <path d="M10 2l6 2.5v5c0 4-2.5 7-6 8.5C4.5 16.5 2 13.5 2 9.5v-5L10 2z" stroke="currentColor" strokeWidth="1.4" />
    {pass ? <path d="M6.5 10l2.5 2.5 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M7.5 7.5l5 5M12.5 7.5l-5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />}
  </svg>
);

export function PreFeasibility({ project }: { project: ProjectData }) {
  const reasons: string[] = (project.eligibility_reasons || []).map(withSlopeUnit);
  if (!reasons.length) return <div className="pf-banner" id="preFeasibilityBanner" />;
  const pass = project.is_project_eligible === true;
  const failCount = reasons.filter(failing).length;
  const cls = pass ? "pass" : "fail";
  return (
    <div className="pf-banner pf-banner--visible" id="preFeasibilityBanner">
      <div className={`pf-banner-header ${cls}`}>
        <div className="pf-banner-left">
          <span className={`pf-banner-label ${cls}`}><Shield pass={pass} /></span>
          <span className={`pf-banner-label ${cls}`}>Pre-feasibility</span>
          <span className={`pf-banner-badge ${cls}`}>{pass ? "Passed" : "Failed"}</span>
        </div>
        <span className={`pf-banner-summary ${cls}`}>{pass ? `${reasons.length} checks passed` : `${failCount} of ${reasons.length} check${reasons.length > 1 ? "s" : ""} failed`}</span>
      </div>
      <div className="pf-reasons">
        {reasons.map((r, i) => (
          <div className="pf-reason-row" key={i}>
            <span className={`pf-reason-icon ${failing(r) ? "fail" : "pass"}`}>{failing(r) ? <Cross /> : <Check />}</span>
            <span className="pf-reason-text">{r}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function HeroStat({ label, value, sub, id }: { label: string; value: string; sub: string; id: string }) {
  return (
    <div className="hero-stat">
      <div className="hero-stat-label">{label}</div>
      <div className="hero-stat-value" id={id}>{value}</div>
      <div className="hero-stat-sub">{sub}</div>
    </div>
  );
}

const MetaIcon = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 20 20" fill="none">{children}</svg>;

export function ProjectHero({ project, board, extras, actions }: { project: ProjectData; board: Board; extras: ProjectExtras; actions: ReactNode }) {
  const elig = board.analyses.Eligibility?.result?.eligibility_stats ?? {};
  const carbon = board.analyses.CarbonSequestration;
  const cs = carbon?.carbon_seq_stats || carbon?.result?.carbon_seq_stats || {};
  const active = activeCards(board);
  const completed = active.filter((c) => board.analyses[c.key]?.status === "Completed").length;
  const { pct, label } = progress(board, project);
  return (
    <div className="project-hero" id="projectHero">
      <div className="hero-info">
        <div className="hero-eyebrow">
          <span className={`type-badge ${project.project_type === "Afforestation" ? "badge-afforestation" : "badge-reforestation"}`} id="heroBadge">{project.project_type || "—"}</span>
        </div>
        <div className="hero-title" id="heroTitle">{project.project_name || "—"}</div>
        <div className="hero-meta">
          <div className="hero-meta-item">
            <MetaIcon><path d="M10 2C6.686 2 4 4.686 4 8c0 5 6 10 6 10s6-5 6-10c0-3.314-2.686-6-6-6z" stroke="currentColor" strokeWidth="1.4" /><circle cx="10" cy="8" r="2" stroke="currentColor" strokeWidth="1.3" /></MetaIcon>
            <span id="heroCountry">{project.country || "—"}</span>
          </div>
          <span className="hero-meta-dot" />
          <div className="hero-meta-item">
            <MetaIcon><rect x="2" y="4" width="16" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.4" /><path d="M6 4V2M14 4V2M2 8h16" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></MetaIcon>
            <span id="heroCreated">{fmtDate(project.created_at)}</span>
          </div>
          <span className="hero-meta-dot" />
          <div className="hero-meta-item">
            <MetaIcon><path d="M2 10h16M10 2v16" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /><rect x="4" y="4" width="12" height="12" rx="1" stroke="currentColor" strokeWidth="1.3" /></MetaIcon>
            <span id="heroSize">{project.project_size || "—"}</span>
          </div>
        </div>
        <div className="hero-stats">
          <HeroStat id="heroHa" label="Total Area" value={haText(project.total_hectares)} sub="Project boundary" />
          <HeroStat id="heroAnalysesCount" label="Analyses" value={active.length && Object.keys(board.analyses).length ? `${completed}/${active.length}` : "—"} sub="Completed" />
          {/* The template's sub line holds a sample figure; without the analysis's own percentage none is shown. */}
          <HeroStat id="heroEligible" label="Eligible Area" value={haText(elig.eligible_area_ha)} sub={elig.eligible_pct ? `${elig.eligible_pct.toFixed(2)}% of total` : "—"} />
          <HeroStat id="heroCO2" label="Carbon (40yr avg)" value={cs.cumulative?.avg_MtCO2e != null ? `${cs.cumulative.avg_MtCO2e.toFixed(1)} MtCO₂e` : "—"} sub={`Cumulative ${cs.projection_years || 40}-yr projection`} />
        </div>
        <PreFeasibility project={project} />
        {extras.methodsNotice && <div className="methods-notice" id="methodsNotice" role="note">{extras.methodsNotice}</div>}
        {extras.methodNotice && (
          <div className={extras.methodNotice.warn ? "method-notice is-warn" : "method-notice"} id="methodNotice" role="note">
            <strong>{extras.methodNotice.text}</strong>
            {extras.methodNotice.lines.map((l, i) => <span className="method-notice-line" key={i}>{l}</span>)}
          </div>
        )}
        <div className={pct >= 100 ? "report-progress is-complete" : "report-progress"} id="reportProgress">
          <div className="report-progress-top">
            <span className="report-progress-label" id="reportProgressLabel">{label}</span>
            <span className="report-progress-pct" id="reportProgressPct">{pct}%</span>
          </div>
          <div className="report-progress-track">
            {/* The width is set on the live element (CSSOM), never served as a style attribute. */}
            <div className="report-progress-fill" id="reportProgressFill" ref={(el) => { if (el) el.style.width = `${pct}%`; }} />
          </div>
        </div>
        {actions}
      </div>
    </div>
  );
}

/** Project Details and Contact (renderProjectInfo). */
export function ProjectInfo({ project }: { project: ProjectData }) {
  const name: string = project.full_name || "";
  const initials = name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase() || "—";
  const row = (label: string, id: string, value: unknown, cls?: string) => (
    <div className="info-row">
      <div className="info-label">{label}</div>
      <div className={cls ? `info-value ${cls}` : "info-value"} id={id}>{(value as string) || "—"}</div>
    </div>
  );
  return (
    <>
      <div className="info-card">
        <div className="info-card-header"><h3>Project Details</h3></div>
        <div className="info-card-body">
          {row("Ownership Type", "infoOwnership", project.ownership_type)}
          {row("Legal Rights", "infoLegal", project.legal_rights)}
          {row("Tenure Duration", "infoTenure", project.ownership_tenure_duration)}
          <div className="info-divider" />
          {row("Description", "infoDesc", project.project_description, "pd-desc")}
        </div>
      </div>
      <div className="info-card">
        <div className="info-card-header"><h3>Contact</h3></div>
        <div className="info-card-body pd-contact-body">
          <div className="contact-row">
            <div className="contact-avatar" id="contactAvatar">{initials}</div>
            <div className="contact-info">
              <div className="contact-name" id="contactName">{name || "—"}</div>
              <div className="contact-detail" id="contactTitle">{[project.job_title, project.company_name].filter(Boolean).join(" · ") || "—"}</div>
            </div>
          </div>
          <div className="contact-row">
            <div className="contact-avatar pd-contact-mail">
              <svg viewBox="0 0 16 16" fill="none" className="pd-contact-icon"><path d="M2 4l6 5 6-5M2 4h12v9H2V4z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>
            <div className="contact-info"><div className="contact-name" id="contactEmail">{project.email || "—"}</div><div className="contact-detail">Email</div></div>
          </div>
          <div className="contact-row">
            <div className="contact-avatar pd-contact-phone">
              <svg viewBox="0 0 16 16" fill="none" className="pd-contact-icon"><path d="M3 2.5a1 1 0 011-1h2l1 3-1.5 1a8 8 0 003 3l1-1.5 3 1v2a1 1 0 01-1 1A11 11 0 013 2.5z" stroke="currentColor" strokeWidth="1.3" /></svg>
            </div>
            <div className="contact-info"><div className="contact-name" id="contactPhone">{project.phone_number || "—"}</div><div className="contact-detail">Phone</div></div>
          </div>
        </div>
      </div>
    </>
  );
}
