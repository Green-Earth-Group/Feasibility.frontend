/**
 * Calls to the FastAPI backend, always through this app's own origin (next.config.ts proxies /api), so the
 * sign-in cookie travels with them and the backend's Origin check sees one of its trusted pages.
 *
 * The backend answers {success, code, msg, data} (feasibility-earth-app/src/errors/handlers.py). A failure becomes
 * an ApiError carrying the backend's code and message, which the pages show as the old pages did.
 */
export interface ApiEnvelope<T> {
  success: boolean;
  code?: string;
  msg?: string;
  data?: T;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly data: unknown;
  /** The backend's own `msg`, or null when it sent none (callers then use their own wording). */
  readonly serverMessage: string | null;

  constructor(status: number, code: string, message: string, data?: unknown, serverMessage: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
    this.serverMessage = serverMessage;
  }
}

/** What the old pages said when there was no usable answer (static/js/login.js and the others). */
export const NETWORK_ERROR_MESSAGE = "Network error. Check your connection and try again.";
export const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

export interface ApiRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  json?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export type Fetcher = typeof fetch;

export async function apiFetch<T = unknown>(
  path: string,
  { method = "GET", json, signal, headers }: ApiRequest = {},
  fetcher: Fetcher = fetch,
): Promise<ApiEnvelope<T>> {
  if (!path.startsWith("/")) throw new Error(`apiFetch wants a same-origin path, got ${path}`);

  let response: Response;
  try {
    response = await fetcher(path, {
      method,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(json === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      body: json === undefined ? undefined : JSON.stringify(json),
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(0, "NETWORK_ERROR", NETWORK_ERROR_MESSAGE);
  }

  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await response.json()) as ApiEnvelope<T>;
  } catch {
    body = null;
  }

  if (!response.ok || !body || body.success === false) {
    // The proxy in front of the backend answers 413 itself, with no JSON (FET-48).
    const code = body?.code ?? (response.status === 413 ? "PAYLOAD_TOO_LARGE" : `HTTP_${response.status}`);
    const message = body?.msg ?? GENERIC_ERROR_MESSAGE;
    throw new ApiError(response.status, code, message, body?.data, body?.msg ?? null);
  }
  return body;
}

/**
 * A same-origin JSON POST that returns the status and whatever JSON came back, success or not. For the endpoints
 * whose answers carry fields outside the envelope (/api/auth/link/*: state, purpose, redirect…). Throws an
 * ApiError(0, "NETWORK_ERROR") only when no answer came at all.
 */
export async function postJson<T = Record<string, unknown>>(
  path: string,
  json: unknown,
  fetcher: Fetcher = fetch,
): Promise<{ status: number; ok: boolean; body: T }> {
  if (!path.startsWith("/")) throw new Error(`postJson wants a same-origin path, got ${path}`);
  let response: Response;
  try {
    response = await fetcher(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(json),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", NETWORK_ERROR_MESSAGE);
  }
  let body = {} as T;
  try {
    body = (await response.json()) as T;
  } catch {
    /* no JSON: an empty body */
  }
  return { status: response.status, ok: response.ok, body };
}
