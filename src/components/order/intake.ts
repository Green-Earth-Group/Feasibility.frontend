/**
 * Step 1 of an order, the logic without the page (a port of static/js/order_intake.js): the messages, the boundary
 * file's checks, the line under the drop zone, the answers' checks and what each answer of POST /api/intake/submit
 * means. The field messages are the server's (the context's ``messages``), never repeated here.
 */

export const INTAKE_MESSAGES = {
  tooMany: "Too many attempts from this network. Please try again later.",
  closed: "New orders are closed right now. Please try again later.",
  server: "Something went wrong on our side. Your answers are still here: please try again in a minute.",
  network: "The form did not reach us. Check your connection and try again; your answers are still here.",
  fix: "Some answers need another look. They are marked below.",
  busy: "Checking your boundary. This takes a few seconds.",
  reload: "Reload the page",
  toMethod: "Back to the method",
  checking: "Checking your boundary. This takes a few seconds.",
  checkFailed: "We could not check this file just now. Choose it again, or continue and we check it then.",
  spamCheck: "Wait a moment for the spam check below to finish, then press Continue again.",
  spamMissing:
    "The spam check did not load. Check that nothing blocks challenges.cloudflare.com, reload the page and press Continue again. Your answers are kept in this browser.",
  spamError: "The spam check could not run. Reload the page and try again; your answers are kept in this browser.",
} as const;

export const KML_EXTENSIONS = ["kml", "kmz"];

export interface KmlMessages {
  max_bytes: number;
  missing: string;
  extension: string;
  too_large: string;
}

export type Boundary =
  | { state: "none" | "checking" | "ok" | "unchecked" | "kept" }
  | { state: "refused"; message: string };

export function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  if (bytes < 1000000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1000000).toFixed(1)} MB`;
}

export function hectares(value: unknown): string {
  return Math.round(Number(value) || 0).toLocaleString("en-GB");
}

/** The message for the boundary file, or "" when it can be sent. ``serverDecides``: the method check's form. */
export function kmlProblem(
  file: { name: string; size: number } | null | undefined,
  kml: KmlMessages,
  boundary: Boundary,
  serverDecides: boolean,
): string {
  if (!file) return boundary.state === "kept" || serverDecides ? "" : kml.missing;
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!file.name.includes(".") || !KML_EXTENSIONS.includes(ext)) return kml.extension;
  if (file.size > kml.max_bytes) return kml.too_large;
  if (boundary.state === "refused") return boundary.message || kml.missing;
  return "";
}

export interface BoundaryAnswer {
  ok?: boolean;
  polygons?: number;
  hectares?: number;
  largest_used?: boolean;
  zones?: { parts?: Array<{ polygons?: number }> } | null;
}

/** The line under the drop zone after a passed check (checkBoundary). ``merged``: the list's own note. */
export function boundaryOkLine(body: BoundaryAnswer, listsZones: boolean, merged = ""): string {
  const parts = listsZones && Array.isArray(body.zones?.parts) ? body.zones!.parts! : [];
  if (parts.length) {
    if (parts.some((p) => (p.polygons ?? 0) > 1)) {
      return `Boundary OK: ${Number(body.polygons).toLocaleString("en-GB")} polygons, about ${hectares(body.hectares)} ha in all. ${merged}`;
    }
    return parts.length > 1
      ? `Boundary OK: ${parts.length} areas, about ${hectares(body.hectares)} ha in all. Tell us below what each area is.`
      : `Boundary OK: one area, about ${hectares(body.hectares)} ha. Tell us below what it is.`;
  }
  return (body.polygons ?? 0) > 1 && body.largest_used
    ? `Several areas found: we analyse the largest one, about ${hectares(body.hectares)} ha. Areas drawn inside it are analysed as part of it, at one rate; areas outside it are left out.`
    : `Boundary OK: one area, about ${hectares(body.hectares)} ha.`;
}

/** A text answer's message, or "" (problemOf for inputs, selects and textareas). */
export function textProblem(value: string, required: boolean, msg: string, validity?: { valid: boolean }): string {
  const v = value.trim();
  if (!v) return required ? msg : "";
  if (validity && !validity.valid) return msg;
  return "";
}

export type SubmitOutcome =
  | { kind: "next"; to: string; order?: string }
  | { kind: "fields"; errors: Array<{ field: string; msg: string }> }
  | { kind: "conflict"; msg: string; code?: string; next?: string }
  | { kind: "alert"; msg: string };

export interface SubmitBody {
  ok?: boolean;
  next?: unknown;
  order?: unknown;
  code?: string;
  msg?: string;
  errors?: Array<{ field: string; msg: string }>;
}

/** What an answer of POST /api/intake/submit means for the page (the submit handler). */
export function submitOutcome(status: number, body: SubmitBody | null): SubmitOutcome {
  if (status === 201 && body?.ok && typeof body.next === "string" && body.next.startsWith("/order/")) {
    return { kind: "next", to: body.next, order: typeof body.order === "string" && body.order ? body.order : undefined };
  }
  if (status === 422 && body && Array.isArray(body.errors)) return { kind: "fields", errors: body.errors };
  if (status === 409 && body?.msg) {
    return { kind: "conflict", msg: body.msg, code: body.code, next: typeof body.next === "string" ? body.next : undefined };
  }
  if (body?.msg && (status === 422 || status === 503 || status === 429)) return { kind: "alert", msg: body.msg };
  if (status === 429) return { kind: "alert", msg: INTAKE_MESSAGES.tooMany };
  if (status === 404) return { kind: "alert", msg: INTAKE_MESSAGES.closed };
  return { kind: "alert", msg: INTAKE_MESSAGES.server };
}
