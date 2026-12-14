/**
 * The answers step 1 keeps in this browser (static/js/order_intake.js "The answers kept in this browser"), and where
 * the visitor came from. Typed answers live in localStorage under fe_intake_draft_v1 for 7 days, never the file,
 * the honeypot, the tokens, the address, the study and code, or the attribution; they are dropped once the order
 * is created. Each order's "Your details" copy (fe_intake_draft_v1:details:<order>) goes after 7 days wherever
 * this runs. The attribution (utm_*, gclid, cta) is kept for the tab's session (sessionStorage fe_attribution_v1).
 */
export const BASE_KEY = "fe_intake_draft_v1";
export const DETAILS_PREFIX = `${BASE_KEY}:details:`;
export const ATTRIBUTION_KEY = "fe_attribution_v1";
export const STORE_DAYS = 7;
const DAY_MS = 86_400_000;

export const NOT_STORED = ["kml_file", "website_url", "cf-turnstile-response", "order", "study", "code", "email", "communications_consent"];

export type Fields = Record<string, string | boolean>;

function read(store: Storage, key: string): { at?: number; fields?: Fields } | null {
  try {
    const v = JSON.parse(store.getItem(key) || "null");
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

export function isStale(saved: { at?: number } | null, now = Date.now()): boolean {
  return !saved || !saved.at || now - saved.at > STORE_DAYS * DAY_MS;
}

/** The form's answers worth keeping (storedFields): named, not hidden, not a file, enabled, not in NOT_STORED. */
export function storedFields(form: HTMLFormElement, notStored: readonly string[] = NOT_STORED): Fields {
  const out: Fields = {};
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name || notStored.includes(el.name) || el.type === "file" || el.type === "hidden" || el.disabled) continue;
    if (el.type === "radio") {
      if (el.checked) out[el.name] = el.value;
    } else if (el.type === "checkbox") out[el.name] = el.checked;
    else if (el.value) out[el.name] = el.value;
  }
  return out;
}

export function save(store: Storage, fields: Fields, now = Date.now()) {
  try {
    store.setItem(BASE_KEY, JSON.stringify({ at: now, fields }));
  } catch {
    /* storage off or full: nothing to keep */
  }
}

export function forget(store: Storage) {
  try {
    store.removeItem(BASE_KEY);
  } catch {
    /* nothing to forget */
  }
}

/** Every order's kept "Your details" older than 7 days or unreadable; with ``all`` (signing out) everything. */
export function forgetKept(store: Storage, all = false, now = Date.now()) {
  try {
    const gone: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i) || "";
      if (all && key === BASE_KEY) gone.push(key);
      else if (key.startsWith(DETAILS_PREFIX) && (all || isStale(read(store, key), now))) gone.push(key);
    }
    gone.forEach((k) => store.removeItem(k));
  } catch {
    /* storage off: nothing kept */
  }
}

/**
 * The kept answers to put back (restore): none when older than 7 days (then dropped), never the marketing box, and
 * never over a field the page already fills (an account's prefill wins).
 */
export function restorable(store: Storage, prefilled: readonly string[], now = Date.now()): Fields | null {
  const saved = read(store, BASE_KEY);
  if (!saved || !saved.fields || !saved.at) return null;
  if (isStale(saved, now)) {
    forget(store);
    return null;
  }
  const fields = { ...saved.fields };
  delete fields.communications_consent;
  for (const name of prefilled) delete fields[name];
  for (const name of NOT_STORED) delete fields[name];
  return fields;
}

/** Puts kept answers back into the form's controls (fill): text, selects, radios and checkboxes. */
export function fill(form: HTMLFormElement, fields: Fields) {
  for (const [name, value] of Object.entries(fields)) {
    for (const el of Array.from(form.elements) as HTMLInputElement[]) {
      if (el.name !== name || el.readOnly || el.type === "file" || el.type === "hidden") continue;
      if (el.type === "radio") el.checked = el.value === String(value);
      else if (el.type === "checkbox") el.checked = value === true || value === "true";
      else el.value = String(value ?? "");
    }
  }
}

/**
 * The attribution to send (keepAttribution): what the address gave this page is kept for the session; with none,
 * what the session kept earlier comes back.
 */
export function keepAttribution(store: Storage, given: Record<string, string>): Record<string, string> {
  const sent = Object.fromEntries(Object.entries(given).filter(([, v]) => v));
  try {
    if (Object.keys(sent).length) {
      store.setItem(ATTRIBUTION_KEY, JSON.stringify(sent));
      return given;
    }
    const kept = JSON.parse(store.getItem(ATTRIBUTION_KEY) || "null");
    if (!kept || typeof kept !== "object") return given;
    const out = { ...given };
    for (const name of Object.keys(out)) if (typeof kept[name] === "string") out[name] = kept[name];
    return out;
  } catch {
    return given;
  }
}

/** The address without the attribution's parameters, or null when it has none. */
export function withoutAttribution(href: string, names: readonly string[]): string | null {
  const url = new URL(href);
  let changed = false;
  for (const n of names) {
    if (url.searchParams.has(n)) {
      url.searchParams.delete(n);
      changed = true;
    }
  }
  return changed ? url.pathname + url.search + url.hash : null;
}
