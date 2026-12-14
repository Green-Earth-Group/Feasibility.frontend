"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnalysisGrid } from "@/components/project/AnalysisGrid";
import { board as boardOf, isActive } from "@/components/project/cards";
import type { ProjectData, ProjectExtras } from "@/components/project/data";
import { ProjectHero, ProjectInfo } from "@/components/project/ProjectHero";
import { ReportActions } from "@/components/project/ReportActions";
import { MAX_POLLS, POLL_INTERVAL_MS, refreshStatus, retryAnalysis } from "@/components/project/status";
import type { Identity } from "@/components/workspace/identity";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

/**
 * /project/{id} (templates/project.html). This first part: the hero, the analysis cards, the details and contact,
 * following the analyses while they run, and Retry. The results view, the run and report dialogs, the carbon
 * comparison and the admin panels follow; until then the route stays the backend's (PROJECT_PAGE_HERE).
 */
export function ProjectPage({ identity, initial, extras, fetcher }: { identity: Identity; initial: ProjectData; extras: ProjectExtras; fetcher?: typeof fetch }) {
  const [project, setProject] = useState(initial);
  const board = useMemo(() => boardOf(project), [project]);
  const last = useRef<{ status: string | null }>({ status: null });
  const f = fetcher ?? fetch;
  const admin = project.viewer_audience === "admin";

  useEffect(() => {
    if (!isActive(board, project)) return;
    let polls = 0;
    const timer = setInterval(async () => {
      const next = await refreshStatus(project, last.current, f);
      polls += 1;
      if (next) setProject(next);
      if (polls >= MAX_POLLS) clearInterval(timer);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
    // A fresh project restarts the round only when work is still in flight.
  }, [isActive(board, project)]); // eslint-disable-line react-hooks/exhaustive-deps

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

  return (
    <WorkspaceShell
      identity={identity}
      path={`/project/${project._id}`}
      title=""
      subtitle=""
      base={["fonts", "project"]}
      sheets={["projectInline", "projectPorted", "carbonCompareInline", ...(extras.orderAdmin ? (["orderAdmin"] as const) : [])]}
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
      <ProjectHero project={project} board={board} extras={extras} actions={<ReportActions generated={!!project.intro_report_md} reviewUrl={extras.reviewUrl} onUpdate={() => {}} onView={() => {}} />} />
      <div className="layout-cols">
        <AnalysisGrid board={board} admin={admin} act={{ view: () => {}, run: () => {}, retry: (k) => void retry(k) }} onCompare={() => {}} />
        <div className="right-col"><ProjectInfo project={project} /></div>
      </div>
    </WorkspaceShell>
  );
}
