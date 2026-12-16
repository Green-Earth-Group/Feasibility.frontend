/**
 * The feasibility report on the project page: its sections from the full project (GET /api/project/{id}, which holds
 * the report's text), and writing it again (POST /api/report/generate-report/{id}, then GET /api/report/runs/{run}
 * until the run ends), as feasibility-earth-app static/js/report_render.js and report_runs.js do for the old page.
 */
import { arr, obj, str } from "@/lib/dashboard";

/** The report's sections, in reading order (report_render.js REPORT_MD_ORDER), with their titles. */
export const SECTIONS = [
  { key: "intro_report_md", title: "Introduction" },
  { key: "methodology_report_md", title: "Methodology" },
  { key: "temperature_report_md", title: "Temperature" },
  { key: "precipitation_report_md", title: "Rainfall" },
  { key: "slope_report_md", title: "Slope" },
  { key: "elevation_report_md", title: "Elevation" },
  { key: "aspect_report_md", title: "Aspect" },
  { key: "eligibility_report_md", title: "Eligibility" },
  { key: "lulc_report_md", title: "Land use and cover" },
  { key: "soil_report_md", title: "Soil" },
  { key: "species_report_md", title: "Species" },
  { key: "carbon_seq_report_md", title: "Carbon" },
  { key: "conclusion_report_md", title: "Conclusion" },
  { key: "comparables_report_md", title: "Annex A. Similar projects" },
] as const;

export interface ReportSection {
  key: string;
  title: string;
  markdown: string;
}

/** The sections a project holds: on the project itself, or on one of its analyses (top level or in .result). */
export function collectSections(project: unknown): ReportSection[] {
  const p = obj(project);
  const analyses = arr(p.analysis).map(obj);
  return SECTIONS.flatMap(({ key, title }) => {
    let md = str(p[key]);
    if (!md) {
      for (const a of analyses) {
        md = str(a[key]) || str(obj(a.result)[key]);
        if (md) break;
      }
    }
    return md ? [{ key, title, markdown: md }] : [];
  });
}

export const TONES = [
  { key: "technical", name: "Technical", text: "For methodology experts and reviewers: precise, with its datasets named." },
  { key: "investor", name: "Investor", text: "For financiers: leads with the eligible area and the carbon upside." },
  { key: "regulatory", name: "Regulatory", text: "For validators and regulators: auditable, IPCC Tier 1, conservative." },
] as const;
export type Tone = (typeof TONES)[number]["key"];

export interface ReportRequest {
  tone: Tone;
  context: string;
  include: string[];
}

export type RunStatus = "Queued" | "Running";

export class ReportError extends Error {}

const json = async (res: Response): Promise<Record<string, unknown>> => {
  try {
    return obj(await res.json());
  } catch {
    return {};
  }
};

const POLL_MS = 4000;
const MAX_WAIT_MS = 15 * 60 * 1000;

/**
 * Writes the report again and resolves once the run has finished. `onStatus` hears "Queued" and "Running".
 * Reviewed edits are never thrown away from here: a report a reviewer changed is left for our team to update.
 */
export async function generateReport(
  projectId: string,
  request: ReportRequest,
  onStatus: (s: RunStatus) => void,
  fetcher: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<void> {
  let res: Response;
  try {
    res = await fetcher(`/api/report/generate-report/${encodeURIComponent(projectId)}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ report_tone: request.tone, extra_context: request.context.trim(), include_types: request.include }),
    });
  } catch {
    throw new ReportError("We couldn't reach the server. Check your connection and try again.");
  }
  const body = await json(res);
  const run = obj(body.run);
  if (res.status === 409 && body.code === "EDITS_PRESENT") {
    throw new ReportError("Our team has reviewed and edited this report, so it isn't rewritten from here. Email us and we'll update it for you.");
  }
  // 202: a new run; 409 REPORT_RUN_ACTIVE: one is already running, which is followed instead.
  const following = (res.status === 202 || (res.status === 409 && body.code === "REPORT_RUN_ACTIVE")) && typeof run.id === "string";
  if (!following) throw new ReportError(str(body.msg, "We couldn't start the report. Please try again."));

  const deadline = Date.now() + MAX_WAIT_MS;
  let errors = 0;
  onStatus(run.status === "Running" ? "Running" : "Queued");
  while (Date.now() < deadline) {
    await sleep(POLL_MS);
    let state: Record<string, unknown> = {};
    try {
      const r = await fetcher(`/api/report/runs/${encodeURIComponent(run.id as string)}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (r.status === 404) throw new ReportError("The report update could not be found. Reload the page.");
      state = r.ok ? obj((await json(r)).run) : {};
    } catch (err) {
      if (err instanceof ReportError) throw err;
    }
    if (!state.status) {
      if (++errors >= 5) throw new ReportError("We lost track of the report update. Reload the page to see it.");
      continue;
    }
    errors = 0;
    if (state.status === "Completed") return;
    if (state.status === "Failed") throw new ReportError("The report could not be written. Please try again, or email our team.");
    onStatus(state.status === "Running" ? "Running" : "Queued");
  }
  throw new ReportError("The report is taking longer than expected. Come back to this page later to see it.");
}
