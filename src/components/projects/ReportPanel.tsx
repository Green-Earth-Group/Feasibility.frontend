"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { Markdown } from "@/lib/markdown";
import type { ProjectDetail } from "@/lib/project";
import { ReportError, type ReportSection, type RunStatus, TONES, type Tone, collectSections, generateReport } from "@/lib/report";

/**
 * The project page's Report tab: the feasibility report to read in the page (contents beside the text), its PDF, and
 * writing it again, all in place: no dialog, no other page. The report's text comes from the full project
 * (GET /api/project/{id}), read only when this tab opens, since it is large.
 */
export interface ReportPanelProps {
  project: ProjectDetail;
  support: string;
  /** Tells the page the report changed, so it reads the project again. */
  onChanged: () => void;
  fetcher?: typeof fetch;
  /** The wait between checks on a running report: the page's "until the project changes" (the live socket). */
  sleep?: (ms: number) => Promise<void>;
}

type Mode = "read" | "write" | "writing";

export function ReportPanel({ project: p, support, onChanged, fetcher, sleep }: ReportPanelProps) {
  const [sections, setSections] = useState<ReportSection[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mode, setMode] = useState<Mode>("read");
  const [status, setStatus] = useState<RunStatus>("Queued");
  const [error, setError] = useState("");
  const [pdf, setPdf] = useState<"idle" | "busy" | "failed">("idle");

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const body = await apiFetch(`/api/project/${encodeURIComponent(p.id)}`, {}, fetcher);
      setSections(collectSections(body.data));
    } catch {
      setLoadFailed(true);
    }
  }, [p.id, fetcher]);

  useEffect(() => {
    void load();
  }, [load]);

  async function download() {
    setPdf("busy");
    try {
      const body = await apiFetch<{ url?: string }>(`/api/report/${encodeURIComponent(p.id)}/pdf`, {}, fetcher);
      if (!body.data?.url) throw new Error("no url");
      window.location.assign(body.data.url);
      setPdf("idle");
    } catch {
      setPdf("failed");
    }
  }

  async function write(tone: Tone, context: string, include: string[]) {
    setError("");
    setMode("writing");
    try {
      await generateReport(p.id, { tone, context, include }, setStatus, fetcher, sleep);
      await load();
      setMode("read");
      onChanged();
    } catch (err) {
      setError(err instanceof ReportError ? err.message : "We couldn't write the report. Please try again.");
      setMode("write");
    }
  }

  const settled = p.analyses.every((a) => a.state === "done" || a.state === "failed");
  const hasText = (sections?.length ?? 0) > 0;

  if (mode === "writing" || p.reportStatus === "Generating") {
    return (
      <section className="dash-card dash-report-state" aria-live="polite" aria-busy="true">
        <span className="dash-spinner" aria-hidden="true" />
        <div>
          <h2 className="dash-card-title">Writing your report</h2>
          <p className="dash-card-sub">
            {status === "Running" ? "Writing each section from the analyses. This takes a few minutes." : "Waiting for a free writer. It starts in a moment."} You can leave this page; the
            report will be here when you come back.
          </p>
        </div>
      </section>
    );
  }

  if (mode === "write" || (sections && !hasText && settled)) {
    return (
      <WriteForm
        project={p}
        first={!hasText}
        error={error}
        onCancel={hasText ? () => setMode("read") : undefined}
        onSubmit={write}
        support={support}
      />
    );
  }

  if (!settled && !hasText) {
    return (
      <section className="dash-card dash-report-state">
        <div>
          <h2 className="dash-card-title">The report comes after the analyses</h2>
          <p className="dash-card-sub">
            {p.analyses.filter((a) => a.state === "done").length} of {p.analyses.length} analyses are done. You can write the report once they have all finished.
          </p>
        </div>
      </section>
    );
  }

  if (loadFailed) {
    return (
      <div className="dash-card dash-error" role="alert">
        <p>We couldn&apos;t load the report just now.</p>
        <button type="button" className="dash-btn is-solid" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  }

  if (!sections) {
    return (
      <div className="dash-card is-ghost dash-report-ghost" aria-busy="true">
        <span className="fe-visually-hidden">Loading the report…</span>
      </div>
    );
  }

  return <Reader sections={sections} onUpdate={() => setMode("write")} onDownload={() => void download()} pdf={pdf} />;
}

function Reader({ sections, onUpdate, onDownload, pdf }: { sections: ReportSection[]; onUpdate: () => void; onDownload: () => void; pdf: "idle" | "busy" | "failed" }) {
  const [active, setActive] = useState(sections[0]?.key ?? "");
  const body = useRef<HTMLDivElement>(null);

  // The contents follow the reading: the section nearest the top of the text is marked.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const onScroll = () => {
      const top = el.getBoundingClientRect().top;
      let current = sections[0]?.key ?? "";
      for (const s of sections) {
        const h = el.querySelector(`#report-${s.key}`);
        if (h && h.getBoundingClientRect().top - top < 80) current = s.key;
      }
      setActive(current);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [sections]);

  function go(key: string) {
    const el = body.current?.querySelector<HTMLElement>(`#report-${key}`);
    if (!el || !body.current) return;
    body.current.scrollTop = el.offsetTop - body.current.offsetTop;
    setActive(key);
    el.focus({ preventScroll: true });
  }

  return (
    <div className="dash-reader">
      <nav className="dash-card dash-reader-nav" aria-label="Report contents">
        <p className="dash-reader-nav-title">Contents</p>
        <ol>
          {sections.map((s) => (
            <li key={s.key}>
              <button type="button" aria-current={active === s.key ? "true" : undefined} onClick={() => go(s.key)}>
                {s.title}
              </button>
            </li>
          ))}
        </ol>
        <div className="dash-reader-actions">
          <button type="button" className="dash-btn is-solid" onClick={onDownload} disabled={pdf === "busy"}>
            {pdf === "busy" ? "Preparing the PDF…" : "Download PDF"}
          </button>
          {pdf === "failed" && (
            <p className="dash-form-error" role="alert">
              The PDF isn&apos;t ready yet. Try again in a minute.
            </p>
          )}
          <button type="button" className="dash-link dash-plain" onClick={onUpdate}>
            Write it again
          </button>
        </div>
      </nav>
      <article className="dash-card dash-reader-body" ref={body} tabIndex={0} aria-label="Feasibility report">
        {sections.map((s) => (
          <section key={s.key} className="dash-reader-section" aria-labelledby={`report-${s.key}`}>
            <h2 id={`report-${s.key}`} className="dash-reader-title" tabIndex={-1}>
              {s.title}
            </h2>
            <Markdown source={s.markdown} />
          </section>
        ))}
      </article>
    </div>
  );
}

function WriteForm({
  project: p,
  first,
  error,
  onCancel,
  onSubmit,
  support,
}: {
  project: ProjectDetail;
  first: boolean;
  error: string;
  onCancel?: () => void;
  onSubmit: (tone: Tone, context: string, include: string[]) => void;
  support: string;
}) {
  const done = p.analyses.filter((a) => a.state === "done");
  const [tone, setTone] = useState<Tone>("technical");
  const [include, setInclude] = useState<string[]>(done.map((a) => a.key));
  const [context, setContext] = useState("");

  return (
    <form
      className="dash-card dash-write"
      onSubmit={(e) => {
        e.preventDefault();
        if (include.length) onSubmit(tone, context, include);
      }}
      aria-labelledby="write-title"
    >
      <div>
        <h2 id="write-title" className="dash-card-title">
          {first ? "Write the feasibility report" : "Write the report again"}
        </h2>
        <p className="dash-card-sub">The introduction, methodology and conclusion are always written. It takes a few minutes.</p>
      </div>

      {error && (
        <p className="dash-form-alert" role="alert">
          {error} {error.includes("Email us") && <a href={`mailto:${support}`}>{support}</a>}
        </p>
      )}

      <div className="dash-write-grid">
        <fieldset className="dash-write-group">
          <legend>Who it is for</legend>
          {TONES.map((t) => (
            <label key={t.key} className={`dash-choice${tone === t.key ? " is-on" : ""}`}>
              <input type="radio" name="tone" value={t.key} checked={tone === t.key} onChange={() => setTone(t.key)} />
              <span>
                <strong>{t.name}</strong>
                <span className="dash-card-sub">{t.text}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <fieldset className="dash-write-group">
          <legend>What it covers</legend>
          {p.analyses.map((a) => (
            <label key={a.key} className={`dash-check${a.state === "done" ? "" : " is-off"}`}>
              <input
                type="checkbox"
                checked={include.includes(a.key)}
                disabled={a.state !== "done"}
                onChange={(e) => setInclude((list) => (e.target.checked ? [...list, a.key] : list.filter((k) => k !== a.key)))}
              />
              <span>{a.title}</span>
              {a.state !== "done" && <span className="dash-muted">{a.state === "failed" ? "Didn't finish" : "Not ready"}</span>}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="dash-field">
        <label htmlFor="report-context">
          Anything the writer should know <span className="dash-optional">(optional)</span>
        </label>
        <textarea id="report-context" className="dash-input" rows={2} maxLength={4000} value={context} onChange={(e) => setContext(e.target.value)} />
      </div>

      <div className="dash-wizard-actions">
        {onCancel ? (
          <button type="button" className="dash-btn is-quiet" onClick={onCancel}>
            Cancel
          </button>
        ) : (
          <span />
        )}
        <button type="submit" className="dash-btn is-solid" disabled={!include.length}>
          {first ? "Write the report" : "Write it again"}
        </button>
      </div>
    </form>
  );
}
