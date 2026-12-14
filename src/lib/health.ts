/**
 * Health checks of the backend this app depends on. Each check calls one public endpoint and says whether the
 * answer is the one a healthy backend gives. None needs an account, and none changes anything.
 *
 * - version: GET /version answers {"version": "x.y.z"}: the API process is up.
 * - auth: signing in as an address no account has answers 401 INVALID_CREDENTIALS, not 5xx: the API reached
 *   its database to look the address up.
 * - origin-check: a sign-in from a foreign origin is refused (403 ORIGIN_REFUSED): the CSRF guard is on.
 */
export interface HealthCheckResult {
  name: string;
  ok: boolean;
  status: number;
  detail: string;
  ms: number;
}

export interface HealthReport {
  ok: boolean;
  version: string | null;
  checks: HealthCheckResult[];
}

/** An address on example.com (RFC 2606): no real account has it. */
export const PROBE_EMAIL = "health-probe@example.com";

type Fetcher = typeof fetch;

async function timed(
  name: string,
  run: () => Promise<{ ok: boolean; status: number; detail: string }>,
): Promise<HealthCheckResult> {
  const start = Date.now();
  try {
    const out = await run();
    return { name, ...out, ms: Date.now() - start };
  } catch (err) {
    return { name, ok: false, status: 0, detail: `unreachable: ${(err as Error).message}`, ms: Date.now() - start };
  }
}

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function checkBackend(baseUrl: string, fetcher: Fetcher = fetch): Promise<HealthReport> {
  const base = baseUrl.replace(/\/+$/, "");
  let version: string | null = null;

  const checks = await Promise.all([
    timed("version", async () => {
      const res = await fetcher(`${base}/version`, { cache: "no-store" });
      const body = await readJson(res);
      version = typeof body?.version === "string" ? body.version : null;
      return { ok: res.ok && version !== null, status: res.status, detail: version ?? "no version in answer" };
    }),
    timed("auth", async () => {
      const res = await fetcher(`${base}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: PROBE_EMAIL, password: "not-a-password" }),
        cache: "no-store",
      });
      const body = await readJson(res);
      const ok = res.status === 401 && body?.code === "INVALID_CREDENTIALS";
      return { ok, status: res.status, detail: String(body?.code ?? "no code") };
    }),
    timed("origin-check", async () => {
      const res = await fetcher(`${base}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://health-probe.invalid" },
        body: "{}",
        cache: "no-store",
      });
      const body = await readJson(res);
      const ok = res.status === 403 && body?.code === "ORIGIN_REFUSED";
      return { ok, status: res.status, detail: String(body?.code ?? "no code") };
    }),
  ]);

  return { ok: checks.every((c) => c.ok), version, checks };
}
