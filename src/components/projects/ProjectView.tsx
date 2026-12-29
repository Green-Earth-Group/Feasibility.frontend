"use client";

import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import { formatNumber, formatPct, formatTonnes } from "@/lib/dashboard";
import { ANALYSES, type AnalysisKey, type ProjectDetail, readProjectDetail } from "@/lib/project";
import { DownloadPdf } from "@/components/projects/DownloadPdf";
import { Reader, ReportPanel } from "@/components/projects/ReportPanel";
import { ReleasedMaps } from "@/components/projects/ReleasedMaps";
import { AnalysisResults } from "@/components/projects/results";
import { formatDate } from "@/lib/projects";
import type { ReportSection } from "@/lib/report";
import { type LiveState, subscribe as liveSubscribe } from "@/lib/realtime";

/**
 * GET /project/{id} for a client (phase 1 of the port): where one feasibility study stands. Its figures (area,
 * eligible area, expected carbon, analyses done, report readiness), the pre-feasibility checks, the seven analyses
 * each with its key figures, the project's details and its contact.
 *
 * The data comes from GET /api/project/{id}?view=status, the project without its report's text. The page follows the
 * project over the live-updates socket (src/lib/realtime.ts, FET-80) and reads it again when told it changed: an
 * analysis or a report run moved on. Signals sent while the socket reconnects are lost, so while work is in flight it
 * still looks every 5 minutes when the socket is live, and every 40 seconds, as before, when it is down or refused.
 * Every analysis's results and the report are read in the page: nothing opens the backend's page.
 */
export interface ProjectViewProps {
  id: string;
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
  /** For tests: how often to ask again while work runs and the socket is down. */
  pollMs?: number;
  /** For tests: how often to ask again while work runs and the socket is live. */
  safetyMs?: number;
  /** For tests: the live-updates socket. */
  live?: typeof liveSubscribe;
}

// While live, a running report is checked at least this often even without a signal.
const REPORT_SAFETY_MS = 60_000;

type Load = { state: "loading" } | { state: "missing" } | { state: "error" } | { state: "ready"; data: ProjectDetail };

const STATE_LABELS = { done: "Completed", running: "Running", failed: "Failed", not_started: "Not started" } as const;

export function ProjectView({ id, support, privacyUrl, fetcher, pollMs = 40_000, safetyMs = 300_000, live = liveSubscribe }: ProjectViewProps) {
  const account = useAccount(fetcher);
  const [load, setLoad] = useState<Load>({ state: "loading" });

  // Counts answers, so the next look is planned only once the last one is back.
  const [answers, setAnswers] = useState(0);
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
    } finally {
      setAnswers((n) => n + 1);
    }
  }, [id, fetcher]);

  useEffect(() => {
    void fetchProject();
  }, [fetchProject]);

  // The socket: a signal reads the project again and wakes whatever waits on a change (a report being written).
  const [liveState, setLiveState] = useState<LiveState>("down");
  const liveRef = useRef<LiveState>("down");
  const waiters = useRef(new Set<() => void>());
  useEffect(() => {
    let stop = () => {};
    try {
      stop = live(
        `project:${id}`,
        () => {
          void fetchProject();
          for (const wake of [...waiters.current]) wake();
        },
        (state) => {
          liveRef.current = state;
          setLiveState(state);
        },
      );
    } catch {
      setLiveState("off");
    }
    return stop;
  }, [id, live, fetchProject]);

  /** Wait for the project to change: the next signal, or `ms` (at least a minute while the socket is live). */
  const waitForChange = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        const wake = () => {
          window.clearTimeout(timer);
          waiters.current.delete(wake);
          resolve();
        };
        const timer = window.setTimeout(wake, liveRef.current === "live" ? Math.max(ms, REPORT_SAFETY_MS) : ms);
        waiters.current.add(wake);
      }),
    [],
  );

  // While an analysis or the report is running, look again now and then: rarely while the socket is live.
  const pending = load.state === "ready" && load.data.pending;
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => void fetchProject(), liveState === "live" ? safetyMs : pollMs);
    return () => window.clearTimeout(timer);
  }, [pending, answers, liveState, fetchProject, pollMs, safetyMs]);

  const project = load.state === "ready" ? load.data : null;

  return (
    <DashboardShell
      current="/projects-list"
      page={project?.name ?? "Project"}
      account={account}
      support={support}
      privacyUrl={privacyUrl}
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
      {project && <ProjectBody project={project} support={support} fetcher={fetcher} sleep={waitForChange} onChanged={() => void fetchProject()} />}
    </DashboardShell>
  );
}

/** The page's sections. Each fits the screen; the address keeps the open one (#analyses, #analyses/Soil…). */
export const TABS = [
  { key: "overview", label: "Overview" },
  { key: "analyses", label: "Analyses" },
  { key: "report", label: "Report" },
  { key: "about", label: "About" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** What each analysis tells the reader, in a sentence. */
export const EXPLAIN: Record<AnalysisKey, string> = {
  Eligibility:
    "The part of the land that can be planted for carbon credits: what is left after taking out existing forest, water and wetlands, recently cleared forest, built-up land and slopes over 30°.",
  Topography: "How high and how steep the land is. Steep ground makes planting and access harder.",
  Climatology: "Rainfall and temperature through the seasons, which decide what will grow.",
  LULC: "What covers the land today and how that has changed, including tree loss.",
  Soil: "How much carbon the soil holds and its texture, both of which affect tree growth.",
  Species: "Trees recorded in the region, and a shortlist suited to this site, ranked by the carbon they store.",
  CarbonSequestration: "The carbon the planting could remove over the crediting period: a low, an expected and a high estimate.",
};

function readHash(): { tab: TabKey; analysis: AnalysisKey | null } {
  const [tab, analysis] = window.location.hash.replace(/^#/, "").split("/");
  const known = TABS.find((t) => t.key === tab)?.key ?? "overview";
  const key = ANALYSES.find((a) => a.key === analysis)?.key ?? null;
  return { tab: known, analysis: key };
}

/** The verdict in plain words, and its tone. */
export function verdict(p: ProjectDetail): { tone: "good" | "bad" | "wait"; title: string; text: string } {
  const failed = p.checks.filter((c) => !c.passed);
  if (p.eligible === true) {
    return { tone: "good", title: "This land passes the pre-feasibility checks", text: p.checks.map((c) => c.text).join(" ") || "Every screening check is met." };
  }
  if (p.eligible === false) {
    return {
      tone: "bad",
      title: "This land does not pass pre-feasibility",
      text: failed.length ? failed.map((c) => c.text).join(" ") : "One or more screening checks are not met.",
    };
  }
  return { tone: "wait", title: "We are still analysing this land", text: "The verdict appears once the eligibility and slope checks are done. This page updates by itself." };
}

/**
 * A study as released to its customer (FET-83, /account/orders/{id}/results): the copy Green Earth froze when it
 * released the report, read only. No retry, no report writing, no contact card; the download is the released PDF.
 */
export interface Released {
  back: { href: string; label: string };
  /** ISO date of the release. */
  releasedAt: string;
  /** The released PDF's download (the order's 5-minute link). */
  download: ReactNode;
  /** The report's text as it was released. */
  sections: ReportSection[];
  /** Each analysis type's maps, field → a short-lived image link (src/components/projects/ReleasedMaps.tsx). */
  figures: Record<string, Record<string, string>>;
}

export function ProjectBody({
  project: p,
  support,
  fetcher,
  sleep,
  onChanged,
  released,
}: {
  project: ProjectDetail;
  support: string;
  fetcher?: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  onChanged: () => void;
  /** Read only, from the released copy (``Released``); the project page passes none. */
  released?: Released;
}) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [picked, setPicked] = useState<AnalysisKey>("Eligibility");

  // The address's #tab opens that section, also on the back and forward buttons.
  useEffect(() => {
    const apply = () => {
      const h = readHash();
      setTab(h.tab);
      if (h.analysis) setPicked(h.analysis);
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  function open(next: TabKey, analysis?: AnalysisKey) {
    setTab(next);
    if (analysis) setPicked(analysis);
    const hash = next === "overview" ? "" : `#${next}${analysis ? `/${analysis}` : ""}`;
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${hash}`);
  }

  const done = p.analyses.filter((a) => a.state === "done").length;
  const v = verdict(p);

  return (
    <>
      <div className="dash-head-row">
        <div className="dash-head">
          <p className="dash-back">
            <Link className="dash-link" href={released?.back.href ?? "/projects-list"}>
              ← {released?.back.label ?? "All projects"}
            </Link>
          </p>
          <h1 className="dash-title">{p.name}</h1>
          <p className="dash-sub">
            {[p.type, p.country, released ? released.releasedAt && `Released ${formatDate(released.releasedAt)}` : p.createdAt && `Created ${formatDate(p.createdAt)}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {released
          ? released.download
          : (p.reportReady || p.earlierPdf) && (
              <DownloadPdf projectId={p.id} earlier={p.earlierPdf ? formatDate(p.earlierPdf.madeAt) : undefined} fetcher={fetcher} />
            )}
      </div>

      <div className="dash-tabs" role="tablist" aria-label="Project sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`panel-${t.key}`}
            tabIndex={tab === t.key ? 0 : -1}
            className="dash-tab"
            onClick={() => open(t.key)}
            onKeyDown={(e) => {
              const i = TABS.findIndex((x) => x.key === tab);
              const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              const next = TABS[(i + step + TABS.length) % TABS.length].key;
              open(next);
              document.getElementById(`tab-${next}`)?.focus();
            }}
          >
            {t.label}
            {t.key === "analyses" && <span className="dash-tab-count">{`${done}/${p.analyses.length}`}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="dash-panel">
        {tab === "overview" && <Overview project={p} verdict={v} onOpen={open} support={support} released={Boolean(released)} />}
        {tab === "analyses" && (
          <Analyses project={p} picked={picked} onPick={(k) => open("analyses", k)} fetcher={fetcher} onChanged={onChanged} figures={released?.figures} />
        )}
        {tab === "report" &&
          (released ? (
            released.sections.length > 0 ? (
              <Reader sections={released.sections} />
            ) : (
              <section className="dash-card dash-report-state">
                <div>
                  <h2 className="dash-card-title">Your report is in the PDF</h2>
                  <p className="dash-card-sub">Download it at the top of this page.</p>
                </div>
              </section>
            )
          ) : (
            <ReportPanel project={p} support={support} fetcher={fetcher} sleep={sleep} onChanged={onChanged} />
          ))}
        {tab === "about" && <About project={p} support={support} contact={!released} />}
      </div>
    </>
  );
}

/** Where the report stands, for the key figures. */
function reportState(p: ProjectDetail): string {
  if (p.reportReady) return "Ready";
  if (p.reportStatus === "Generating") return "Being written";
  if (p.analyses.some((a) => a.state === "running")) return "Analysing";
  if (p.reportStatus === "Failed") return "Did not finish";
  if (p.reportStatus === "Pending") return "Waiting to start";
  return p.analyses.every((a) => a.state === "not_started") ? "Not started" : "No PDF yet";
}

function Overview({
  project: p,
  verdict: v,
  onOpen,
  support,
  released = false,
}: {
  project: ProjectDetail;
  verdict: ReturnType<typeof verdict>;
  onOpen: (tab: TabKey, analysis?: AnalysisKey) => void;
  support: string;
  released?: boolean;
}) {
  return (
    <div className="dash-overview">
      <section className={`dash-verdict is-${v.tone}`} aria-labelledby="verdict-title">
        <div>
          <h2 id="verdict-title">{v.title}</h2>
          {p.checks.length === 0 && <p>{v.text}</p>}
          {p.checks.length > 0 && (
            <ul className="dash-check-list">
              {p.checks.map((c) => (
                <li key={c.text} className={c.passed ? "is-passed" : "is-failed"}>
                  <span className="dash-check-mark" aria-hidden="true">
                    {c.passed ? "✓" : "✕"}
                  </span>
                  <span>
                    <span className="fe-visually-hidden">{c.passed ? "Met: " : "Not met: "}</span>
                    {c.text}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <dl className="dash-band is-four is-plain" aria-label="Key figures">
        <Figure label="Total area" value={formatNumber(p.hectares)} unit="ha" />
        <Figure
          label="Eligible for credits"
          value={p.eligibleHa === null ? "—" : formatNumber(p.eligibleHa)}
          unit={p.eligibleHa === null ? undefined : "ha"}
          note={p.eligiblePct === null ? "After the eligibility analysis" : `${formatPct(p.eligiblePct)} of the area`}
        />
        <Figure
          label="Expected carbon"
          value={p.carbon ? formatTonnes(p.carbon.avg) : "—"}
          unit={p.carbon ? "tCO₂e" : undefined}
          note={p.carbon ? `Between ${formatTonnes(p.carbon.low)} and ${formatTonnes(p.carbon.high)} t` : "After the carbon analysis"}
        />
        <Figure label="Report" value={reportState(p)} />
      </dl>

      <div className="dash-grid is-overview">
        <section className="dash-card" aria-labelledby="progress-title">
          <div className="dash-card-head">
            <h2 id="progress-title" className="dash-card-title">
              Analyses
            </h2>
          </div>
          <ol className="dash-study">
            {p.analyses.map((a) => (
              <li key={a.key}>
                <button type="button" onClick={() => onOpen("analyses", a.key)}>
                  <span className={`dash-dot is-${a.state}`} aria-hidden="true" />
                  <span className="dash-study-name">{a.title}</span>
                  <span className="dash-study-value">{a.metrics[0] ? `${a.metrics[0].label}: ${a.metrics[0].value}` : STATE_LABELS[a.state]}</span>
                  <span className="fe-visually-hidden">, {STATE_LABELS[a.state]}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section className="dash-card dash-next-card" aria-labelledby="next-title">
          <h2 id="next-title" className="dash-card-title">
            What&apos;s next
          </h2>
          <NextStep project={p} onOpen={onOpen} support={support} released={released} />
        </section>
      </div>
    </div>
  );
}

function NextStep({ project: p, onOpen, support, released }: { project: ProjectDetail; onOpen: (tab: TabKey, analysis?: AnalysisKey) => void; support: string; released: boolean }) {
  if (released) {
    return (
      <>
        <p className="dash-card-sub">Our experts reviewed this study and released its report.</p>
        <button type="button" className="dash-btn is-solid" onClick={() => onOpen("report")}>
          Read the report
        </button>
        <p className="dash-card-sub">
          Questions about it? <a href={`mailto:${support}?subject=${encodeURIComponent(`About ${p.name}`)}`}>Talk to our team</a>.
        </p>
      </>
    );
  }
  if (p.analyses.some((a) => a.state === "running")) {
    return <p className="dash-card-sub">The analyses are running. Most finish within the hour; this page updates by itself.</p>;
  }
  if (p.reportStatus === "Generating") {
    return <p className="dash-card-sub">The report is being written. This page updates by itself.</p>;
  }
  if (p.reportStatus === "Pending") {
    return <p className="dash-card-sub">The report starts in a moment. This page updates by itself.</p>;
  }
  const failed = p.analyses.filter((a) => a.state === "failed");
  const settled = p.analyses.every((a) => a.state === "done" || a.state === "failed");
  return (
    <>
      {failed.length > 0 && (
        <>
          <p className="dash-card-sub">{failedLine(failed.map((a) => a.title))}</p>
          <button type="button" className="dash-btn" onClick={() => onOpen("analyses", failed[0].key)}>
            Open {failed[0].title}
          </button>
        </>
      )}
      {p.reportReady || settled ? (
        // Without a PDF the report may still be written (its render failed): its tab shows the text, or the form.
        <>
          {p.reportReady ? (
            <p className="dash-card-sub">Your report is ready.</p>
          ) : p.reportStatus === "Failed" ? (
            <p className="dash-card-sub">The latest report did not finish. You can write it again.</p>
          ) : (
            failed.length === 0 && <p className="dash-card-sub">The analyses are done.</p>
          )}
          <button type="button" className="dash-btn is-solid" onClick={() => onOpen("report")}>
            Go to the report
          </button>
        </>
      ) : (
        <p className="dash-card-sub">Some analyses have not started yet.</p>
      )}
    </>
  );
}

/** "Climate did not finish." / "Climate and Species did not finish." */
function failedLine(titles: string[]): string {
  const names = titles.length > 1 ? `${titles.slice(0, -1).join(", ")} and ${titles[titles.length - 1]}` : titles[0];
  return `${names} did not finish.`;
}

function Analyses({
  project: p,
  picked,
  onPick,
  fetcher,
  onChanged,
  figures,
}: {
  project: ProjectDetail;
  picked: AnalysisKey;
  onPick: (k: AnalysisKey) => void;
  fetcher?: typeof fetch;
  onChanged: () => void;
  /** A released study's maps (read only: no retry). */
  figures?: Record<string, Record<string, string>>;
}) {
  const a = p.analyses.find((x) => x.key === picked) ?? p.analyses[0];
  return (
    <div className="dash-master">
      <ul className="dash-card dash-master-list" aria-label="Analyses">
        {p.analyses.map((x) => (
          <li key={x.key}>
            <button type="button" aria-current={x.key === a.key ? "true" : undefined} onClick={() => onPick(x.key)}>
              <span className={`dash-dot is-${x.state}`} aria-hidden="true" />
              <span className="dash-master-text">
                <span className="dash-master-name">{x.title}</span>
                <span className="dash-master-sub">{x.metrics[0] ? `${x.metrics[0].label}: ${x.metrics[0].value}` : STATE_LABELS[x.state]}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <section className="dash-card dash-detail" aria-labelledby="analysis-title">
        <div className="dash-card-head">
          <div>
            <h2 id="analysis-title" className="dash-card-title">
              {a.title}
            </h2>
            {a.updatedAt && <p className="dash-card-sub">Updated {formatDate(a.updatedAt)}</p>}
          </div>
          <span className={`dash-status is-${a.state}`}>{STATE_LABELS[a.state]}</span>
        </div>
        <p className="dash-explain">{EXPLAIN[a.key]}</p>
        {a.state === "done" && a.doc ? (
          <>
            <AnalysisResults kind={a.key} doc={a.doc} />
            {figures?.[a.key] && <ReleasedMaps kind={a.key} maps={figures[a.key]} />}
          </>
        ) : a.state === "failed" ? (
          figures ? (
            <p className="dash-analysis-empty">This analysis did not finish. The report explains what that means for the study.</p>
          ) : (
            <Retry analysisId={a.id} fetcher={fetcher} onDone={onChanged} />
          )
        ) : (
          <p className="dash-analysis-empty">{a.state === "running" ? "Running now. This page updates by itself when it finishes." : "Waiting to start."}</p>
        )}
      </section>
    </div>
  );
}

/** A failed analysis: run it again (POST /api/analysis/retry), in place. */
function Retry({ analysisId, fetcher, onDone }: { analysisId: string; fetcher?: typeof fetch; onDone: () => void }) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  async function retry() {
    setState("busy");
    try {
      await apiFetch("/api/analysis/retry", { method: "POST", json: { analysis_id: analysisId } }, fetcher);
      onDone();
    } catch {
      setState("failed");
    }
  }
  return (
    <div className="dash-retry">
      <p className="dash-analysis-empty">This analysis didn&apos;t finish. Running it again usually works.</p>
      {analysisId && (
        <button type="button" className="dash-btn is-solid is-small" onClick={() => void retry()} disabled={state === "busy"}>
          {state === "busy" ? "Starting…" : "Run it again"}
        </button>
      )}
      {state === "failed" && (
        <p className="dash-form-error" role="alert">
          We couldn&apos;t start it again. Please try later, or email our team.
        </p>
      )}
    </div>
  );
}

function About({ project: p, support, contact = true }: { project: ProjectDetail; support: string; contact?: boolean }) {
  return (
    <div className="dash-grid is-about">
      <section className="dash-card" aria-labelledby="details-title">
        <h2 id="details-title" className="dash-card-title">
          The project
        </h2>
        <dl className="dash-details">
          <Detail label="Type" value={p.type} />
          <Detail label="Country" value={p.country} />
          <Detail label="Size" value={p.size} />
          <Detail label="Method" value={p.method} />
          <Detail label="Ownership" value={p.ownership} />
          <Detail label="Legal rights" value={p.legalRights} />
          <Detail label="Tenure" value={p.tenure} />
          <Detail label="Biome" value={p.biome} />
          <Detail label="Ecoregion" value={p.ecoregion} wide />
          <Detail label="Description" value={p.description} wide />
        </dl>
      </section>
      {contact ? (
      <section className="dash-card" aria-labelledby="contact-title">
        <h2 id="contact-title" className="dash-card-title">
          Contact
        </h2>
        <dl className="dash-details">
          <Detail label="Name" value={p.contact.name} />
          <Detail label="Role" value={p.contact.title} />
          <Detail label="Email" value={p.contact.email} />
          <Detail label="Phone" value={p.contact.phone} />
        </dl>
      </section>
      ) : (
        <section className="dash-card" aria-labelledby="questions-title">
          <h2 id="questions-title" className="dash-card-title">
            Questions
          </h2>
          <p className="dash-card-sub">
            Questions about this study? <a href={`mailto:${support}`}>Email our team</a>.
          </p>
        </section>
      )}
    </div>
  );
}

function Figure({ label, value, unit, note }: { label: string; value: string; unit?: string; note?: string }) {
  return (
    <div className="dash-figure">
      <dt>{label}</dt>
      <dd className="dash-figure-value">
        {value}
        {unit && <span> {unit}</span>}
      </dd>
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
