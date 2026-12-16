"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import { formatNumber, formatPct, formatTonnes } from "@/lib/dashboard";
import { type AnalysisCard, type ProjectDetail, classicView, readProjectDetail } from "@/lib/project";
import { formatDate } from "@/lib/projects";

/**
 * GET /project/{id} for a client (phase 1 of the port): where one feasibility study stands. Its figures (area,
 * eligible area, expected carbon, analyses done, report readiness), the pre-feasibility checks, the seven analyses
 * each with its key figures, the project's details and its contact.
 *
 * The data comes from GET /api/project/{id}?view=status, the project without its report's text; while an analysis or
 * the report is still running the page asks again every 40 seconds. The views not ported yet (each analysis's full
 * results, the report preview and the report dialog) open on the backend's page, through /project/{id}?view=….
 */
export interface ProjectViewProps {
  id: string;
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
  /** For tests: how often to ask again while work runs. */
  pollMs?: number;
}

type Load = { state: "loading" } | { state: "missing" } | { state: "error" } | { state: "ready"; data: ProjectDetail };

const STATE_LABELS = { done: "Completed", running: "Running", failed: "Failed", not_started: "Not started" } as const;

export function ProjectView({ id, support, privacyUrl, fetcher, pollMs = 40_000 }: ProjectViewProps) {
  const account = useAccount(fetcher);
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const fetchProject = useCallback(async () => {
    try {
      const body = await apiFetch(`/api/project/${encodeURIComponent(id)}?view=status`, {}, fetcher);
      setLoad({ state: "ready", data: readProjectDetail(body.data) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(`/project/${id}`)}`);
        return;
      }
      if (err instanceof ApiError && (err.status === 404 || err.code === "PROJECT_NOT_FOUND")) {
        setLoad({ state: "missing" });
        return;
      }
      setLoad((prev) => (prev.state === "ready" ? prev : { state: "error" }));
    }
  }, [id, fetcher]);

  useEffect(() => {
    void fetchProject();
  }, [fetchProject]);

  // While an analysis or the report is running, look again now and then.
  const pending = load.state === "ready" && load.data.pending;
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => void fetchProject(), pollMs);
    return () => window.clearInterval(timer);
  }, [pending, fetchProject, pollMs]);

  const project = load.state === "ready" ? load.data : null;

  return (
    <DashboardShell
      current="/projects-list"
      page={project?.name ?? "Project"}
      account={account}
      support={support}
      privacyUrl={privacyUrl}
      actions={project && <ReportActions project={project} fetcher={fetcher} />}
    >
      {load.state === "loading" && (
        <div className="dash-skeleton" aria-busy="true">
          <span className="fe-visually-hidden">Loading the project…</span>
          <div className="dash-band is-ghost" />
          <div className="dash-card is-ghost" />
        </div>
      )}
      {load.state === "missing" && (
        <div className="dash-card dash-empty">
          <h1 className="dash-card-title">Project not found</h1>
          <p>It may have been deleted, or it belongs to another account.</p>
          <Link className="dash-btn" href="/projects-list">
            All projects
          </Link>
        </div>
      )}
      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load this project just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void fetchProject()}>
            Try again
          </button>
        </div>
      )}
      {project && <Project project={project} support={support} />}
    </DashboardShell>
  );
}

function ReportActions({ project, fetcher }: { project: ProjectDetail; fetcher?: typeof fetch }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // The PDF lives in S3; the API answers a short-lived link to it (generating it first if needed).
  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const body = await apiFetch<{ url?: string }>(`/api/report/${encodeURIComponent(project.id)}/pdf`, {}, fetcher);
      const url = body.data?.url;
      if (!url) throw new Error("no url");
      window.location.assign(url);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const allDone = project.analyses.every((a) => a.state === "done" || a.state === "failed");
  return (
    <>
      {failed && (
        <span className="dash-top-note" role="alert">
          The PDF isn&apos;t ready. Try again shortly.
        </span>
      )}
      {project.reportReady ? (
        <>
          <a className="dash-btn is-quiet" href={classicView(project.id, "generate")}>
            Update report
          </a>
          <a className="dash-btn is-quiet" href={classicView(project.id, "report")}>
            Open report
          </a>
          <button type="button" className="dash-btn is-solid" onClick={() => void download()} disabled={busy}>
            {busy ? "Preparing…" : "Download PDF"}
          </button>
        </>
      ) : project.reportStatus === "Generating" ? (
        <span className="dash-status is-running">Writing the report…</span>
      ) : (
        allDone && (
          <a className="dash-btn is-solid" href={classicView(project.id, "generate")}>
            Generate report
          </a>
        )
      )}
    </>
  );
}

function Project({ project: p, support }: { project: ProjectDetail; support: string }) {
  const done = p.analyses.filter((a) => a.state === "done").length;
  return (
    <>
      <div className="dash-head">
        <p className="dash-back">
          <Link className="dash-link" href="/projects-list">
            ← All projects
          </Link>
        </p>
        <h1 className="dash-title">
          {p.name}
          {p.eligible !== null && (
            <span className={`dash-status ${p.eligible ? "is-done" : "is-failed"} dash-title-badge`}>{p.eligible ? "Pre-feasible" : "Not pre-feasible"}</span>
          )}
        </h1>
        <p className="dash-sub">{[p.type, p.country, p.size, p.createdAt && `Created ${formatDate(p.createdAt)}`].filter(Boolean).join(" · ")}</p>
      </div>

      <dl className="dash-band" aria-label="Figures">
        <Figure label="Total area" value={formatNumber(p.hectares)} unit="ha" note="Project boundary" />
        <Figure
          label="Eligible area"
          value={p.eligibleHa === null ? "—" : formatNumber(p.eligibleHa)}
          unit={p.eligibleHa === null ? undefined : "ha"}
          note={p.eligiblePct === null ? "After the eligibility analysis" : `${formatPct(p.eligiblePct)} of the area`}
          meter={p.eligiblePct ?? undefined}
        />
        <Figure
          label="Expected carbon"
          value={p.carbon ? formatTonnes(p.carbon.avg) : "—"}
          unit={p.carbon ? "tCO₂e" : undefined}
          note={p.carbon ? `${formatTonnes(p.carbon.low)} to ${formatTonnes(p.carbon.high)} t` : "After the carbon analysis"}
        />
        <Figure label="Analyses" value={`${done}/${p.analyses.length}`} note={done === p.analyses.length ? "All completed" : "Completed"} />
        <Figure label="Report" value={`${p.progress}%`} note={p.reportReady ? "Ready" : p.reportStatus === "Generating" ? "Being written" : "Readiness"} meter={p.progress} />
      </dl>

      <div className="dash-grid is-main">
        <div className="dash-stack">
          {p.checks.length > 0 && <Checks project={p} />}
          <section className="dash-card" aria-labelledby="analyses-title">
            <div className="dash-card-head">
              <h2 id="analyses-title" className="dash-card-title">
                Analyses
              </h2>
              <p className="dash-card-sub">
                {done} of {p.analyses.length} completed
              </p>
            </div>
            <ul className="dash-analyses">
              {p.analyses.map((a) => (
                <Analysis key={a.key} analysis={a} projectId={p.id} />
              ))}
            </ul>
          </section>
        </div>

        <div className="dash-stack is-side">
          <section className="dash-card" aria-labelledby="details-title">
            <h2 id="details-title" className="dash-card-title">
              Project details
            </h2>
            <dl className="dash-details">
              <Detail label="Ownership" value={p.ownership} />
              <Detail label="Legal rights" value={p.legalRights} />
              <Detail label="Tenure" value={p.tenure} />
              <Detail label="Method" value={p.method} />
              <Detail label="Biome" value={p.biome} />
              <Detail label="Ecoregion" value={p.ecoregion} />
              <Detail label="Description" value={p.description} wide />
            </dl>
          </section>
          <section className="dash-card" aria-labelledby="contact-title">
            <h2 id="contact-title" className="dash-card-title">
              Contact
            </h2>
            <div className="dash-contact">
              <span className="dash-avatar is-light" aria-hidden="true">
                {initials(p.contact.name)}
              </span>
              <div>
                <p className="dash-contact-name">{p.contact.name || "—"}</p>
                {p.contact.title && <p className="dash-card-sub">{p.contact.title}</p>}
              </div>
            </div>
            <dl className="dash-details">
              <Detail label="Email" value={p.contact.email} />
              <Detail label="Phone" value={p.contact.phone} />
            </dl>
            <p className="dash-card-sub dash-contact-help">
              Questions about this study? <a href={`mailto:${support}`}>Email our team</a>.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}

function Checks({ project: p }: { project: ProjectDetail }) {
  const failed = p.checks.filter((c) => !c.passed).length;
  return (
    <section className={`dash-card dash-checks ${p.eligible === false ? "is-failed" : "is-passed"}`} aria-labelledby="checks-title">
      <div className="dash-card-head">
        <h2 id="checks-title" className="dash-card-title">
          Pre-feasibility
        </h2>
        <p className="dash-card-sub">{failed ? `${failed} of ${p.checks.length} checks not met` : `All ${p.checks.length} checks met`}</p>
      </div>
      <ul className="dash-check-list">
        {p.checks.map((c) => (
          <li key={c.text} className={c.passed ? "is-passed" : "is-failed"}>
            <svg className="dash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
              {c.passed ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M6 6l12 12M18 6L6 18" />}
            </svg>
            <span>
              <span className="fe-visually-hidden">{c.passed ? "Met: " : "Not met: "}</span>
              {c.text}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Analysis({ analysis: a, projectId }: { analysis: AnalysisCard; projectId: string }) {
  return (
    <li className={`dash-analysis is-${a.state}`}>
      <div className="dash-analysis-head">
        <div>
          <h3>{a.title}</h3>
          <p className="dash-card-sub">{a.sub}</p>
        </div>
        <span className={`dash-status is-${a.state}`}>{STATE_LABELS[a.state]}</span>
      </div>
      {a.metrics.length > 0 ? (
        <dl className="dash-metrics">
          {a.metrics.map((m) => (
            <div key={m.label}>
              <dt>{m.label}</dt>
              <dd title={m.value}>{m.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="dash-analysis-empty">
          {a.state === "running" ? "Running now. This page updates when it finishes." : a.state === "failed" ? "This analysis didn't finish. Our team has been told." : "Waiting to start."}
        </p>
      )}
      <div className="dash-analysis-foot">
        <span className="dash-muted">{a.updatedAt ? formatDate(a.updatedAt) : ""}</span>
        {a.state === "done" && (
          <a className="dash-link" href={classicView(projectId, a.key)} aria-label={`View the ${a.title.toLowerCase()} results`}>
            View results →
          </a>
        )}
      </div>
    </li>
  );
}

function Figure({ label, value, unit, note, meter }: { label: string; value: string; unit?: string; note?: string; meter?: number }) {
  return (
    <div className="dash-figure">
      <dt>{label}</dt>
      <dd className="dash-figure-value">
        {value}
        {unit && <span> {unit}</span>}
      </dd>
      {meter !== undefined && (
        <dd className="dash-figure-meter" aria-hidden="true">
          <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="dash-meter">
            <rect x="0" y="0" width="100" height="4" className="dash-track" />
            <rect x="0" y="0" width={Math.min(Math.max(meter, 0), 100)} height="4" className="dash-fill is-eligible" />
          </svg>
        </dd>
      )}
      {note && <dd className="dash-figure-note">{note}</dd>}
    </div>
  );
}

function Detail({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  if (!value) return null;
  return (
    <div className={wide ? "is-wide" : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "—"
  );
}
