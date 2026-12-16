import type { ProjectData } from "./data";

/**
 * Following a project while its analyses run (static/js/project_detail.js "STATUS UPDATES"): ask for the light
 * status (?view=status) and fetch the whole project only when that answer changed. Returns the fresh project, or
 * null when nothing changed or a request failed (the next round tries again; the page keeps what it shows).
 */
export const POLL_INTERVAL_MS = 40_000;
export const MAX_POLLS = 45;
export const LIVE_SAFETY_MS = 300_000;
const SERVER_FLAGS = ["analyses_pending", "comparables_visible", "comparables_client_visible", "viewer_audience"];

export async function refreshStatus(p: ProjectData, last: { status: string | null }, fetcher: typeof fetch): Promise<ProjectData | null> {
  try {
    const light = await fetcher(`/api/project/${p._id}?view=status`);
    if (!light.ok) return null;
    const status = JSON.stringify((await light.json())?.data ?? null);
    if (status === last.status) return null;
    const res = await fetcher(`/api/project/${p._id}`);
    if (!res.ok) return null;
    const data = (await res.json())?.data as ProjectData | undefined;
    if (!data) return null;
    const next: ProjectData = { ...p, report_status: data.report_status };
    if (data.intro_report_md) next.intro_report_md = data.intro_report_md;
    for (const k of SERVER_FLAGS) if (k in data) next[k] = data[k];
    if (data.analysis) next.analysis = data.analysis;
    last.status = status;
    return next;
  } catch {
    return null;
  }
}

/** Re-runs a failed analysis in place: an error message, or null once queued. */
export async function retryAnalysis(analysisId: string, fetcher: typeof fetch): Promise<string | null> {
  try {
    const res = await fetcher("/api/analysis/retry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ analysis_id: analysisId }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return json?.detail?.message || json?.detail || json?.msg || "Retry failed";
    return null;
  } catch (e) {
    return (e as Error).message || "Retry failed. Please try again.";
  }
}
