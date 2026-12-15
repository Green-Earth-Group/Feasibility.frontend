/**
 * Following a report update (static/js/report_runs.js): the generate endpoints answer 202 with a run, polled at
 * GET /api/report/runs/{id} until Completed (its sections come back as `data`) or Failed; a 409 REPORT_RUN_ACTIVE
 * means one is already running, which is followed instead. While the live socket is up (subscribe, from
 * src/lib/realtime) a signal fetches the run at once and the poll only backs it up.
 */
export const POLL_MS = 3000;
export const LIVE_POLL_MS = 30000;
const MAX_WAIT_MS = 30 * 60 * 1000;
const MAX_POLL_ERRORS = 5;

export type Subscribe = (topic: string, handler: (why?: string) => void, opts?: { onState?: (state: string) => void }) => () => void;
/* eslint-disable @typescript-eslint/no-explicit-any */
export type RunBody = Record<string, any>;

export interface RunOptions {
  projectId?: string;
  onStatus?: (status: string) => void;
  onActive?: (msg: string) => void;
  fetcher?: typeof fetch;
  subscribe?: Subscribe;
  sleep?: (ms: number) => Promise<void>;
}

export function message(body: any, fallback: string): string {
  if (!body) return fallback;
  const d = body.detail;
  return (d && (d.message || (typeof d === "string" ? d : ""))) || body.msg || fallback;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function follow(projectId: string | undefined, subscribe: Subscribe | undefined, sleep?: (ms: number) => Promise<void>) {
  let live = false;
  let pending = false;
  let wake: (() => void) | null = null;
  let unsubscribe = () => {};
  if (projectId && subscribe) {
    try {
      unsubscribe = subscribe(`project:${projectId}`, () => (wake ? wake() : (pending = true)), { onState: (s) => { live = s === "live"; } });
    } catch {
      /* polls as before */
    }
  }
  return {
    live: () => live,
    nap: (ms: number): Promise<void> => {
      if (pending) { pending = false; return Promise.resolve(); }
      if (sleep) return sleep(ms);
      return new Promise((resolve) => {
        const done = () => { clearTimeout(timer); wake = null; resolve(); };
        const timer = setTimeout(done, ms);
        wake = done;
      });
    },
    stop: () => { wake = null; unsubscribe(); },
  };
}

export async function wait(runId: string, opts: RunOptions = {}): Promise<RunBody> {
  const ride = follow(opts.projectId, opts.subscribe, opts.sleep);
  const f = opts.fetcher ?? fetch;
  try {
    const deadline = Date.now() + MAX_WAIT_MS;
    let errors = 0;
    while (Date.now() < deadline) {
      let res: Response | null = null;
      let body: RunBody | null = null;
      try {
        res = await f(`/api/report/runs/${encodeURIComponent(runId)}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
        body = await res.json().catch(() => null);
      } catch {
        res = null;
      }
      if (res && res.status === 404) throw new Error("The report update could not be found. Reload the page.");
      if (!res || !res.ok || !body || !body.run) {
        errors += 1;
        if (errors >= MAX_POLL_ERRORS) throw new Error("Lost track of the report update. Reload the page to see it.");
      } else {
        errors = 0;
        const status = body.run.status;
        if (status === "Completed") return body;
        if (status === "Failed") throw new Error(body.run.error || "The report update failed.");
        opts.onStatus?.(status);
      }
      await ride.nap(ride.live() ? LIVE_POLL_MS : POLL_MS);
    }
    throw new Error("The report update is taking longer than expected. Reload the page later to see it.");
  } finally {
    ride.stop();
  }
}

/** A 202 run or a 409 REPORT_RUN_ACTIVE is followed to its end; any other answer resolves null for the caller. */
export async function settle(res: Response, opts: RunOptions = {}): Promise<RunBody | null> {
  if (res.status !== 202 && res.status !== 409) return null;
  const body = await res.clone().json().catch(() => ({}));
  const run = body?.run;
  if (!run?.id) return null;
  if (res.status === 409) {
    if (body.code !== "REPORT_RUN_ACTIVE") return null;
    opts.onActive?.(message(body, ""));
  }
  return wait(run.id, opts);
}
