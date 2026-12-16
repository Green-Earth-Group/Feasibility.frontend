"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { subscribe as realtimeSubscribe } from "@/lib/realtime";
import { AnalysisGrid } from "@/components/project/AnalysisGrid";
import { board as boardOf, isActive, studyCard } from "@/components/project/cards";
import type { ProjectData, ProjectExtras } from "@/components/project/data";
import { NetScreenPanel } from "@/components/project/panels/NetScreenPanel";
import { OrderAdminPanel } from "@/components/project/panels/OrderAdminPanel";
import type { NetScreenData, OrderAdminData, ZonesData } from "@/components/project/panels/read";
import { ZonesPanel } from "@/components/project/panels/ZonesPanel";
import { ProjectHero, ProjectInfo } from "@/components/project/ProjectHero";
import { GenerateReportDialog, ReportPreviewDialog } from "@/components/project/ReportDialogs";
import { ReportActions } from "@/components/project/ReportActions";
import { ResultsDialog } from "@/components/project/ResultsDialog";
import { CarbonCompare } from "@/components/project/results/CarbonCompare";
import { CarbonRunForm } from "@/components/project/results/CarbonRunForm";
import { RunModal } from "@/components/project/RunModal";
import { LIVE_SAFETY_MS, MAX_POLLS, POLL_INTERVAL_MS, refreshStatus, retryAnalysis } from "@/components/project/status";
import type { Identity } from "@/components/workspace/identity";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

export interface ProjectPanels {
  orderAdmin: OrderAdminData | null;
  zones: ZonesData | null;
  netScreen: NetScreenData | null;
}

type Dialog =
  | { kind: "view"; key: string }
  | { kind: "run"; key: string; study?: boolean }
  | { kind: "generate" }
  | { kind: "preview" }
  | { kind: "compare" }
  | null;

/**
 * /project/{id} (templates/project.html and static/js/project_detail*.js): the hero and report actions, the admin
 * panels the server renders, the analysis cards with their results, run and retry, the carbon study comparison,
 * Update Report with its preview and PDFs, and live updates (the project's socket topic, with a safety poll).
 */
export function ProjectPage({ identity, initial, extras, panels, fetcher, subscribe = realtimeSubscribe }: {
  identity: Identity; initial: ProjectData; extras: ProjectExtras; panels?: ProjectPanels; fetcher?: typeof fetch; subscribe?: typeof realtimeSubscribe;
}) {
  const [project, setProject] = useState(initial);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [stale, setStale] = useState(false);
  const board = useMemo(() => boardOf(project), [project]);
  const f = fetcher ?? fetch;
  const admin = project.viewer_audience === "admin";
  const generated = !!project.intro_report_md;
  const active = isActive(board, project);

  // ── Live updates: a socket signal refreshes the status; the poll backs it up (40 s, or 5 min while live). ──
  const projectRef = useRef(project);
  projectRef.current = project;
  const last = useRef<{ status: string | null }>({ status: null });
  const [live, setLive] = useState(false);
  const refresh = useCallback(async () => {
    const next = await refreshStatus(projectRef.current, last.current, f);
    if (next) setProject(next);
  }, [f]);

  useEffect(() => {
    if (!active) return;
    let polls = 0;
    const timer = setInterval(async () => {
      await refresh();
      polls += 1;
      if (!live && polls >= MAX_POLLS) clearInterval(timer);
    }, live ? LIVE_SAFETY_MS : POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [active, live, refresh]);

  useEffect(() => {
    if (!initial._id) return;
    try {
      return subscribe(`project:${initial._id}`, async (why) => {
        // An idle page only records the status to compare later signals with (a full fetch costs megabytes, FET-57).
        if (why === "connected" && last.current.status === null && !isActive(boardOf(projectRef.current), projectRef.current)) {
          try {
            const light = await f(`/api/project/${initial._id}?view=status`);
            if (light.ok) last.current.status = JSON.stringify((await light.json())?.data ?? null);
          } catch { /* the next signal tries again */ }
          return;
        }
        await refresh();
      }, { onState: (state) => setLive(state === "live") });
    } catch {
      return undefined;
    }
  }, [initial._id, subscribe, f, refresh]);

  // ── Card actions ──
  const retry = async (key: string) => {
    const doc = key.startsWith("study:") ? board.studies.find((s) => `study:${s._id}` === key) : board.analyses[key];
    if (!doc?._id || !window.confirm("Retry this analysis? It will be re-queued for processing.")) return;
    const problem = await retryAnalysis(String(doc._id), f);
    const title = key.startsWith("study:") ? "" : (board.cards.find((c) => c.key === key)?.title ?? "");
    if (problem) {
      window.alert((title ? `${title}: ` : "") + problem);
      return;
    }
    setProject((p) => ({ ...p, analysis: (p.analysis ?? []).map((a) => (a._id === doc._id ? { ...a, status: "Pending", error: null } : a)) }));
    setTimeout(() => window.location.reload(), 1200);
  };
  const queued = (key: string, study: boolean) => {
    if (study) { setDialog({ kind: "compare" }); return; }
    const now = new Date().toISOString();
    setProject((p) => {
      const others = (p.analysis ?? []).filter((a) => a.type !== key);
      const mine = (p.analysis ?? []).find((a) => a.type === key);
      return { ...p, analysis: [...others, { ...(mine ?? {}), type: key, status: "Running", created_at: now, updated_at: now }] };
    });
    setDialog(null);
  };

  const viewKey = dialog?.kind === "view" ? dialog.key : null;
  const viewDoc = viewKey ? (viewKey.startsWith("study:") ? board.studies.find((s) => `study:${s._id}` === viewKey) : board.analyses[viewKey]) : null;
  const viewCfg = viewKey && viewDoc ? (viewKey.startsWith("study:") ? studyCard(viewDoc) : board.cards.find((c) => c.key === viewKey)) : null;
  const runCfg = dialog?.kind === "run" ? board.cards.find((c) => c.key === dialog.key) : null;

  return (
    <WorkspaceShell
      identity={identity}
      path={`/project/${project._id}`}
      title=""
      subtitle=""
      base={["fonts", "project"]}
      sheets={["projectInline", "projectPorted", "carbonCompareInline", "reportRender", ...(panels?.orderAdmin ? (["orderAdmin"] as const) : [])]}
      rightClass="pd-topbar-right"
      head={
        <div className="breadcrumb">
          <a href="/dashboard">Overview</a>
          <span className="breadcrumb-sep">›</span>
          <a href="/projects">Projects</a>
          <span className="breadcrumb-sep">›</span>
          <span className="breadcrumb-current" id="bcTitle">{project.project_name || "—"}</span>
        </div>
      }
    >
      <ProjectHero
        project={project}
        board={board}
        extras={extras}
        actions={<ReportActions generated={generated} stale={stale} reviewUrl={extras.reviewUrl} onUpdate={() => setDialog({ kind: "generate" })} onView={() => setDialog({ kind: "preview" })} />}
      />
      {panels?.orderAdmin && <OrderAdminPanel data={panels.orderAdmin} fetcher={f} />}
      {panels?.zones && <ZonesPanel data={panels.zones} fetcher={f} />}
      {panels?.netScreen && <NetScreenPanel data={panels.netScreen} fetcher={f} subscribe={subscribe} />}
      <div className="layout-cols">
        <AnalysisGrid
          board={board}
          admin={admin}
          act={{ view: (k) => setDialog({ kind: "view", key: k }), run: (k) => setDialog({ kind: "run", key: k }), retry: (k) => void retry(k) }}
          onCompare={() => setDialog({ kind: "compare" })}
        />
        <div className="right-col"><ProjectInfo project={project} /></div>
      </div>

      {viewCfg && viewDoc && viewKey && (
        <ResultsDialog cardKey={viewKey} cfg={viewCfg} doc={viewDoc} project={project} admin={admin} fetcher={f} onClose={() => setDialog(null)} />
      )}
      {runCfg && dialog?.kind === "run" && (
        <RunModal
          cfg={runCfg}
          project={project}
          hasDoc={!!board.analyses[runCfg.key]}
          studyMode={!!dialog.study}
          carbonForm={(onPayload) => <CarbonRunForm project={project} onPayload={onPayload} fetcher={f} />}
          onClose={() => setDialog(null)}
          fetcher={f}
          onQueued={queued}
        />
      )}
      {dialog?.kind === "compare" && (
        <CarbonCompare
          project={project}
          studies={board.studies}
          admin={admin}
          fetcher={f}
          onClose={() => setDialog(null)}
          onNewStudy={() => setDialog({ kind: "run", key: "CarbonSequestration", study: true })}
          onSelected={(study) => {
            setProject((p) => ({ ...p, selected_carbon_study_id: study ? study._id ?? study.id : null }));
            if (generated) setStale(true);
          }}
        />
      )}
      {dialog?.kind === "generate" && (
        <GenerateReportDialog
          project={project}
          board={board}
          configs={board.cards}
          generated={generated}
          carbonOnly={stale}
          fetcher={f}
          subscribe={subscribe}
          onClose={() => setDialog(null)}
          onProject={setProject}
          onDone={(json) => {
            const data = json.data && typeof json.data === "object" ? (json.data as Partial<ProjectData>) : {};
            const analyses = json.analyses && typeof json.analyses === "object" ? (json.analyses as Record<string, Record<string, unknown>>) : null;
            setProject((p) => ({
              ...p,
              ...data,
              analysis: analyses ? (p.analysis ?? []).map((a) => (analyses[a.type] ? { ...a, ...analyses[a.type] } : a)) : p.analysis,
            }));
            setStale(false);
            setTimeout(() => setDialog({ kind: "preview" }), 500);
          }}
        />
      )}
      {dialog?.kind === "preview" && (
        <ReportPreviewDialog project={project} analyses={board.analyses} fetcher={f} onClose={() => setDialog(null)} />
      )}
    </WorkspaceShell>
  );
}
