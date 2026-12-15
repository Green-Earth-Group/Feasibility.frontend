/**
 * The submission page's checks and its one request (static/js/submit_project.js), as plain functions: the messages
 * are the backend's own (data-msg, read from its page); the request is POST /api/intake/submit (src/api/intake.py)
 * with the form as multipart, as the original sends it.
 */

export const SUBMIT_MESSAGES = {
  tooMany: "Too many submissions from this network. Try again in an hour.",
  closed: "Submissions are closed for now. Use https://www.green.earth/projects/rfp instead.",
  server: "Something went wrong on our side. Your answers are still here: please try again in a minute.",
  network: "The submission did not reach us. Check your connection and try again; your answers are still here.",
  fix: "Some answers need another look. They are marked below.",
  busy: "Uploading and checking the boundary. This can take up to half a minute.",
} as const;

export const SUBMIT_ENDPOINT = "/api/intake/submit";
const KML_EXTENSIONS = ["kml", "kmz"];

export function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  if (bytes < 1000000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1000000).toFixed(1)} MB`;
}

export interface KmlMessages {
  max_bytes: number;
  missing: string;
  extension: string;
  too_large: string;
}

export function kmlProblem(file: File | null | undefined, kml: KmlMessages): string {
  if (!file) return kml.missing;
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!file.name.includes(".") || !KML_EXTENSIONS.includes(ext)) return kml.extension;
  if (file.size > kml.max_bytes) return kml.too_large;
  return "";
}

const digits = (s: string) => (s.match(/[0-9]/g) || []).length;

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * The message for one field box ([data-field]) of the form, or "" when its answer can be sent. Hidden boxes (an
 * "Other" description not asked for) and disabled controls are skipped, as in the original.
 */
export function problemOf(form: HTMLFormElement, box: HTMLElement, kml: KmlMessages): string {
  if (box.hidden) return "";
  const name = box.dataset.field ?? "";
  const message = box.dataset.msg || "";
  if (name === "kml_file") {
    const input = form.querySelector<HTMLInputElement>("#kml_file");
    return kmlProblem(input?.files?.[0], kml);
  }
  const controls = Array.from(form.querySelectorAll<Control>("[name]")).filter((el) => el.name === name && !el.disabled);
  if (!controls.length) return "";
  const first = controls[0];
  if (first.type === "radio") return first.required && !controls.some((el) => (el as HTMLInputElement).checked) ? message : "";
  if (first.type === "checkbox") return first.required && !(first as HTMLInputElement).checked ? message : "";
  const value = first.value.trim();
  if (!value) return first.required || first.validity?.badInput ? message : "";
  if (first.validity && !first.validity.valid) return message;
  if (box.dataset.check === "phone" && (!/^[0-9+()./\-\s]+$/.test(value) || digits(value) < 7 || digits(value) > 20)) return message;
  if (box.dataset.check === "web" && (/\s/.test(value) || !value.includes("."))) return message;
  return "";
}

/** Every field's problem, in the page's order (only the fields that have one). */
export function validateForm(form: HTMLFormElement, kml: KmlMessages): Array<[string, string]> {
  return Array.from(form.querySelectorAll<HTMLElement>("[data-field]"))
    .map((box) => [box.dataset.field ?? "", problemOf(form, box, kml)] as [string, string])
    .filter(([, problem]) => problem);
}

export type SubmitResult =
  | { kind: "thanks"; reference: string }
  | { kind: "invalid"; errors: Array<{ field: string; msg: string }> }
  | { kind: "alert"; message: string };

export async function sendSubmission(body: FormData, fetcher: typeof fetch = fetch): Promise<SubmitResult> {
  let response: Response;
  try {
    response = await fetcher(SUBMIT_ENDPOINT, {
      method: "POST",
      body,
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    });
  } catch {
    return { kind: "alert", message: SUBMIT_MESSAGES.network };
  }
  let json: { ok?: unknown; reference?: unknown; errors?: unknown } | null = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  if (response.status === 201 && json?.ok) return { kind: "thanks", reference: typeof json.reference === "string" ? json.reference : "" };
  if (response.status === 422 && json && Array.isArray(json.errors)) {
    return {
      kind: "invalid",
      errors: (json.errors as Array<{ field?: unknown; msg?: unknown }>).map((e) => ({
        field: typeof e.field === "string" ? e.field : "",
        msg: typeof e.msg === "string" ? e.msg : "",
      })),
    };
  }
  if (response.status === 429) return { kind: "alert", message: SUBMIT_MESSAGES.tooMany };
  if (response.status === 404) return { kind: "alert", message: SUBMIT_MESSAGES.closed };
  return { kind: "alert", message: SUBMIT_MESSAGES.server };
}
