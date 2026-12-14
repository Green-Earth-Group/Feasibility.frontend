import { subscribe as realtimeSubscribe } from "@/lib/realtime";

/**
 * The method check on step 2 (#methodCheck, templates/components/order_method_check.html as the backend rendered it):
 * the behaviour of the backend's static/js/order_method.js, bound to that markup.
 *
 * - Reads the check (GET /api/order/{id}/method-check) on load and, while it runs, every 1.5 s, every 3 s after 20 s,
 *   never while the tab is hidden. A check nobody runs (``resume``) is started again (POST .../method-check), at most
 *   once per 15 s. A failed read is tolerated (the poll goes on, and says so after three); after 90 s "Try again".
 * - While it runs, the page follows the order's topic on the live socket (src/lib/realtime.ts, FET-80): a signal reads
 *   the check at once, and the poll only backs it up (every 30 s) while the socket is live.
 * - When the check finishes, the card is built with the markup the server renders; focus moves to its heading.
 * - "My project is different", the warnings to tick, Confirm (POST .../method {check_id, method_key, acknowledged}),
 *   "Change", "Try again"; the study's lock (the form's data-lock, "fe:study-lock") and a split order's
 *   "Next: your details" follow the check.
 * Everything is written with textContent and DOM nodes.
 */

export const METHOD_TEXT = {
  checking: "Checking your project",
  checked: "What we checked",
  wait: "Usually 5 to 15 seconds. You have not been charged.",
  slow: "Still checking: large areas can take up to a minute.",
  stuck: "This is taking longer than it should. Keep waiting, or try again.",
  confirm: "Yes, this is my project – continue",
  confirm_other: "Continue with ",
  different: "My project is different",
  choice: "Which describes your project best?",
  suggested: "Suggested",
  none: "None of these",
  acks: "Before you continue, tick each point to confirm you have read it",
  covers: "What the study covers",
  not_covered: "Not covered",
  words: "Words we found",
  method: "Method: ",
  confirmed: "Confirmed",
  change: "Change",
  change_hidden: " the method",
  retry: "Try again",
  edit: "Edit details",
  edit_project: "Edit project",
  email: "Email us",
  contact_known: "We have your details and will contact you about this project.",
  review_headline: "Our team needs to review your project first.",
  lock_waiting: "Waiting for the check…",
  lock_confirm: "Confirm the method first",
  announce_confirmed: "Method confirmed: {label}. Now choose your study.",
  announce_details: "Method confirmed: {label}. Next, add your details.",
  network: "We could not reach the server. We keep trying.",
  server: "Something went wrong on our side. Your order is saved; please try again in a minute.",
  too_many: "Too many attempts from this network. Please try again later.",
  paid: "This order is already paid. Reload this page to see what happens next.",
  closed: "This order can no longer be continued here.",
  ack_error: "Tick each point to confirm you have read it.",
  none_headline: "We can't run a study for this project yet.",
  none_hint: "If we have read your project wrong, use Edit details to change the type or the description.",
  none_hint_split: "If we have read your project wrong, use Edit project to change the type or the description.",
  charged: "You have not been charged.",
};

const STATUS: Record<string, string> = {
  done: "done",
  running: "in progress",
  pending: "waiting",
  failed: "could not finish",
  skipped: "not needed",
};
const STEPS = ["answers", "site", "match"];
const SVG = "http://www.w3.org/2000/svg";
export const FAST_MS = 1500;
const SLOW_MS = 3000;
const SLOW_AFTER_MS = 20000;
const STUCK_AFTER_MS = 90000;
const RESUME_EVERY_MS = 15000;
const FAILURES_BEFORE_NOTE = 3;
const LIVE_MS = 30000;

interface Option {
  key: string;
  label: string;
  suggested?: boolean;
  info?: { text: string }[];
  warnings?: { code: string; text: string }[];
  covers?: string[];
  not_covered?: string[];
  standard?: string;
}
interface Card {
  verdict?: string;
  headline?: string;
  why?: string[];
  lines?: string[];
  words?: string[];
  hint?: string;
  action?: string;
  charged?: string;
  retry?: boolean;
  chips?: string[];
}
/** The customer's view of the check (the backend's MethodCheckView). */
export interface MethodView {
  state: string;
  required: boolean;
  check_id?: string;
  current?: boolean;
  verdict?: string;
  steps?: Record<string, string>;
  card?: Card;
  options?: Option[];
  confirmed?: { key?: string; label?: string; acknowledged?: string[] } | null;
  resume?: boolean;
  retry?: boolean;
}

type Answer = { status: number; data: Record<string, unknown> | null };
type Attrs = Record<string, string | boolean | null | undefined>;

export interface MethodCheckOptions {
  subscribe?: typeof realtimeSubscribe;
  /** Reloads the page at #study (the re-check confirmed: step 4 is the server's page). */
  reload?: () => void;
}

/** Binds the check to its section; returns the cleanup (timers, listeners and the topic let go). */
export function bindMethodCheck(root: HTMLElement, opts: MethodCheckOptions = {}): () => void {
  const subscribe = opts.subscribe ?? realtimeSubscribe;
  const reload =
    opts.reload ??
    (() => {
      window.history.replaceState(null, "", window.location.pathname + "#study");
      window.location.reload();
    });
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
  const form = $<HTMLFormElement>("chooseForm");
  const study = $<HTMLFieldSetElement>("studyFieldset");
  const studyTitle = $("studyTitle");
  const studyLock = $("studyLock");
  const live = $("methodLive")!;
  const alertBox = $("methodAlert")!;
  const result = $("methodResult")!;
  const checked = $<HTMLDetailsElement>("methodChecked")!;
  const summary = $("methodSummary")!;
  const facts = $("methodFacts")!;
  const chips = $("methodChips")!;
  const wait = $("methodWait")!;
  const stuck = $("methodStuck")!;
  const orderId = root.dataset.order ?? "";
  const base = "/api/order/" + encodeURIComponent(orderId);
  const EDIT_URL = root.dataset.edit || "/";
  const CLARIFY_URL = root.dataset.clarify || EDIT_URL;
  const MAILTO = root.dataset.mailto || "";
  const DETAILS = root.dataset.details === "needed";
  const RECHECK = root.dataset.recheck === "1";
  const CONTACT_KNOWN = root.dataset.contact === "known";
  const detailsNext = $("detailsNext");
  const pageLede = RECHECK ? $("pageLede") : null;
  const detailsGo = $("detailsGo");
  const detailsLock = $("detailsLock");
  const contactLater = $("contactLater");
  const contactNone = $("contactNone");
  const TEXT = DETAILS ? { ...METHOD_TEXT, edit: METHOD_TEXT.edit_project, none_hint: METHOD_TEXT.none_hint_split } : METHOD_TEXT;

  let view: MethodView | null = null;
  let shownKey = root.dataset.key || "";
  let phaseNow = shownKey.split("|")[0] || "checking";
  let since = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastResume = 0;
  let failures = 0;
  let busy = false;
  let reading = false;
  let again = false;
  let unfollow: (() => void) | null = null;
  let liveNow = false;
  let alive = true;
  const timeouts = new Set<ReturnType<typeof setTimeout>>();

  /* ── what the card shows ── */
  function phaseOf(v: MethodView) {
    if (v.confirmed) return "confirmed";
    if ((v.state === "done" || v.state === "failed") && v.current) return "result";
    return "checking";
  }

  function keyOf(v: MethodView, phase: string) {
    const verdict = v.verdict || (v.state === "failed" ? "undetermined" : "");
    const confirmed = (v.confirmed && v.confirmed.key) || "";
    return [phase, v.check_id || "", phase !== "checking" ? verdict : "", confirmed].join("|");
  }

  function rowStates(v: MethodView, phase: string) {
    const steps = v.current ? v.steps || {} : {};
    let active = phase === "checking";
    return STEPS.map((key) => {
      let state = typeof steps[key] === "string" && key in steps && steps[key] in STATUS ? steps[key] : "";
      if (!state) state = active ? "running" : "pending";
      else if (state === "running" && !active) state = phase === "checking" ? "pending" : "failed";
      if (state === "running") active = false;
      return { key, state };
    });
  }

  /* ── building nodes ── */
  function h(tag: string, attrs?: Attrs | null, children?: Array<Node | string | null | undefined | false>) {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs || {})) {
      if (value === false || value === null || value === undefined) continue;
      if (name === "className") el.className = String(value);
      else if (name === "text") el.textContent = String(value);
      else if (name === "hidden") el.hidden = true;
      else if (name === "checked") (el as HTMLInputElement).checked = true;
      else if (name === "open") (el as HTMLDetailsElement).open = true;
      else el.setAttribute(name, value === true ? "" : String(value));
    }
    for (const child of children || []) {
      if (child === null || child === undefined || child === false) continue;
      el.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    }
    return el;
  }

  const clear = (el: Element) => {
    while (el.firstChild) el.removeChild(el.firstChild);
  };

  function tick() {
    const svg = document.createElementNS(SVG, "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 16 16", width: "14", height: "14", fill: "none", focusable: "false" })) svg.setAttribute(k, v);
    const path = document.createElementNS(SVG, "path");
    for (const [k, v] of Object.entries({ d: "M3.5 8.5l3 3 6-7", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" }))
      path.setAttribute(k, v);
    svg.appendChild(path);
    return svg;
  }

  function fillDot(span: Element, state: string) {
    clear(span);
    if (state === "done") span.appendChild(tick());
    else if (state === "failed") span.textContent = "!";
    else if (state === "skipped") span.textContent = "–";
  }

  function dot(state: string) {
    const span = h("span", { className: "order-method-dot", "aria-hidden": "true" });
    fillDot(span, state);
    return span;
  }

  const paragraphs = (lines: string[] | undefined, className?: string) => (lines || []).map((line) => h("p", { className: className || null, text: line }));
  const list = (items: string[] | undefined, className?: string) => h("ul", { className: className || null }, (items || []).map((item) => h("li", { text: item })));
  const headline = (t: string | undefined) => h("h3", { className: "order-method-headline", tabindex: "-1", text: t || "" });
  const charged = (card: Card | null) => h("p", { className: "order-method-charged", text: (card && card.charged) || TEXT.charged });

  function busyButton(className: string, action: string, label: string) {
    return h("button", { type: "button", className, "data-action": action }, [
      h("span", { className: "order-spinner", "aria-hidden": "true", hidden: true }),
      h("span", { "data-label": true, text: label }),
    ]);
  }

  const contactActions = () =>
    h("div", { className: "order-method-actions" }, [
      h("a", { className: "fe-btn fe-btn-primary", href: EDIT_URL, text: TEXT.edit }),
      h("a", { className: "fe-btn fe-btn-outline", href: MAILTO, text: TEXT.email }),
    ]);

  const contactKnown = () => (CONTACT_KNOWN ? h("p", { className: "order-method-contact", text: TEXT.contact_known }) : null);

  function confirmLabel(v: MethodView, key: string) {
    const options = v.options || [];
    const chosen = options.find((o) => o.key === key);
    if (!chosen || !options.length || chosen.key === options[0].key) return TEXT.confirm;
    return TEXT.confirm_other + chosen.label;
  }

  function supportedCard(v: MethodView, phase: string) {
    const card = v.card || {};
    const options = v.options || [];
    const confirmed = v.confirmed || {};
    const selected = confirmed.key || options[0].key;
    const acknowledged = confirmed.acknowledged || [];
    const nodes: HTMLElement[] = [];
    nodes.push(
      h("div", { className: "order-method-done", id: "methodDone", hidden: phase !== "confirmed" }, [
        h("p", { className: "order-method-done-line" }, [
          dot("done"),
          h("span", null, [TEXT.method, h("strong", { text: confirmed.label || "" })]),
          " ",
          h("span", { className: "order-method-tag is-green", text: TEXT.confirmed }),
        ]),
        h("button", { type: "button", className: "order-link-button order-method-change", "data-action": "change" }, [
          TEXT.change,
          h("span", { className: "fe-visually-hidden", text: TEXT.change_hidden }),
        ]),
      ]),
    );

    const choices = options.map((option) =>
      h("label", { className: "order-method-option", for: "methodChoice-" + option.key }, [
        h("input", { type: "radio", name: "methodChoice", id: "methodChoice-" + option.key, value: option.key, "data-label": option.label, checked: option.key === selected }),
        " ",
        h("span", null, [option.label, option.suggested ? " " : null, option.suggested ? h("span", { className: "order-method-tag", text: TEXT.suggested }) : null]),
      ]),
    );
    choices.push(
      h("label", { className: "order-method-option", for: "methodChoice-none" }, [
        h("input", { type: "radio", name: "methodChoice", id: "methodChoice-none", value: "" }),
        " ",
        h("span", { text: TEXT.none }),
      ]),
    );

    const children: Array<HTMLElement> = [headline(card.headline)];
    if (card.why && card.why.length) children.push(list(card.why, "order-method-why"));
    children.push(
      h("details", { className: "order-method-different", open: selected !== options[0].key }, [
        h("summary", { text: TEXT.different }),
        h("fieldset", { className: "order-method-choice" }, [h("legend", { text: TEXT.choice }), ...choices]),
      ]),
    );
    options.forEach((option) => {
      const panel: HTMLElement[] = paragraphs((option.info || []).map((i) => i.text), "order-method-info");
      if (option.warnings && option.warnings.length) {
        panel.push(
          h("fieldset", { className: "order-method-acks" }, [
            h("legend", { text: TEXT.acks }),
            ...option.warnings.map((warning) => {
              const id = "ack-" + option.key + "-" + warning.code;
              return h("label", { className: "fe-check order-method-ack", for: id }, [
                h("input", {
                  type: "checkbox",
                  id,
                  name: "ack",
                  value: warning.code,
                  "aria-describedby": "methodAckError",
                  checked: option.key === selected && acknowledged.includes(warning.code),
                }),
                " ",
                h("span", { text: warning.text }),
              ]);
            }),
          ]),
        );
      }
      children.push(h("div", { className: "order-method-panel", "data-panel": option.key, hidden: option.key !== selected }, panel));
    });
    children.push(
      h("div", { className: "order-method-panel order-method-stop", "data-panel": "", hidden: true }, [
        h("p", { className: "order-method-stop-head", text: TEXT.none_headline }),
        h("p", { text: TEXT.none_hint }),
        contactActions(),
      ]),
    );
    children.push(h("p", { className: "fe-field-error", id: "methodAckError", hidden: true }));
    const confirmButton = busyButton("fe-btn fe-btn-amber order-method-confirm", "confirm", confirmLabel(v, selected));
    confirmButton.id = "methodConfirm";
    children.push(h("div", { className: "order-method-actions order-method-confirm-row", "data-confirm-row": true }, [confirmButton]));
    options.forEach((option) => {
      children.push(
        h("div", { className: "order-method-scope", "data-panel": option.key, hidden: option.key !== selected }, [
          h("details", null, [h("summary", { text: TEXT.covers }), list(option.covers)]),
          h("details", null, [h("summary", { text: TEXT.not_covered }), list(option.not_covered)]),
          h("p", { className: "order-method-standard", text: option.standard || "" }),
        ]),
      );
    });
    children.push(charged(null));
    nodes.push(h("div", { className: "order-method-card is-supported", "data-card": "supported", hidden: phase === "confirmed" }, children));
    return nodes;
  }

  function clarifyCard(card: Card) {
    const children: Array<HTMLElement | null> = [headline(card.headline), ...paragraphs(card.lines)];
    if (card.words && card.words.length) {
      children.push(h("p", { className: "order-method-words-label", text: TEXT.words }));
      children.push(list(card.words, "order-method-words"));
    }
    children.push(contactKnown());
    children.push(
      h("div", { className: "order-method-actions" }, [
        h("a", { className: "fe-btn fe-btn-amber", href: CLARIFY_URL, text: card.action || "" }),
        CONTACT_KNOWN ? h("a", { className: "fe-btn fe-btn-outline", href: MAILTO, text: TEXT.email }) : null,
      ]),
    );
    children.push(charged(card));
    return h("div", { className: "order-method-card is-clarify", "data-card": "clarify" }, children);
  }

  function stopCard(card: Card) {
    const children: Array<HTMLElement | null> = [headline(card.headline), ...paragraphs(card.lines)];
    if (card.hint) children.push(h("p", { className: "order-method-hint", text: card.hint }));
    children.push(contactKnown());
    children.push(contactActions());
    children.push(charged(card));
    return h("div", { className: "order-method-card is-stop", "data-card": "not_supported" }, children);
  }

  function undeterminedCard(card: Card) {
    const children: Array<HTMLElement | null> = [headline(card.headline), ...paragraphs(card.lines)];
    if (card.retry) {
      if (card.headline === TEXT.review_headline) children.push(contactKnown());
      children.push(h("div", { className: "order-method-actions" }, [busyButton("fe-btn fe-btn-amber", "retry", TEXT.retry)]));
    } else {
      children.push(contactKnown());
      children.push(contactActions());
    }
    children.push(charged(card));
    return h("div", { className: "order-method-card is-undetermined", "data-card": "undetermined" }, children);
  }

  /* ── drawing ── */
  function drawRows(v: MethodView, phase: string) {
    rowStates(v, phase).forEach((row) => {
      const item = root.querySelector('.order-method-row[data-step="' + row.key + '"]');
      if (!item) return;
      const className = "order-method-row is-" + row.state;
      if (item.className === className) return;
      item.className = className;
      const glyph = item.querySelector(".order-method-dot");
      if (glyph) fillDot(glyph, row.state);
      const status = item.querySelector("[data-status]");
      if (status) status.textContent = ": " + STATUS[row.state];
    });
  }

  function drawChips(v: MethodView) {
    const items = v.current && v.card && Array.isArray(v.card.chips) ? v.card.chips : [];
    const now = Array.from(chips.children)
      .map((li) => li.textContent)
      .join("\n");
    if (now !== items.join("\n")) {
      clear(chips);
      items.forEach((item) => chips.appendChild(h("li", { text: item })));
    }
    facts.hidden = !items.length;
  }

  function drawResult(v: MethodView, phase: string) {
    clear(result);
    if (phase === "checking") {
      result.hidden = true;
      return;
    }
    const card = v.card || {};
    if (v.options && v.options.length) supportedCard(v, phase).forEach((node) => result.appendChild(node));
    else if (card.verdict === "clarify") result.appendChild(clarifyCard(card));
    else if (card.verdict === "not_supported") result.appendChild(stopCard(card));
    else result.appendChild(undeterminedCard(card));
    result.hidden = false;
  }

  function setWait(t: string) {
    if (wait.textContent !== t) wait.textContent = t;
  }

  function drawPhase(phase: string) {
    phaseNow = phase;
    const checking = phase === "checking";
    checked.open = checking;
    summary.textContent = checking ? TEXT.checking : TEXT.checked;
    wait.hidden = !checking;
    if (checking) setWait(TEXT.wait);
    stuck.hidden = true;
  }

  const notifyLock = () => document.dispatchEvent(new CustomEvent("fe:study-lock"));

  function lockStudy(label: string) {
    if (!form || !study) return;
    study.disabled = true;
    if (studyLock) studyLock.hidden = false;
    form.dataset.lock = label;
    notifyLock();
  }

  function unlockStudy() {
    if (!form || !study) return;
    study.disabled = false;
    if (studyLock) studyLock.hidden = true;
    delete form.dataset.lock;
    notifyLock();
  }

  function drawDetails(shown: boolean, open: boolean) {
    if (contactLater) contactLater.hidden = !shown;
    if (contactNone) contactNone.hidden = shown;
    if (!detailsNext) return;
    detailsNext.hidden = !shown;
    if (detailsGo) detailsGo.hidden = !open;
    if (detailsLock) detailsLock.hidden = open;
  }

  function drawStudy(v: MethodView, phase: string) {
    const shown = phase !== "result" || !!(v.options && v.options.length) || !!v.retry;
    drawDetails(shown, phase === "confirmed");
    if (!form) return;
    form.hidden = !shown;
    if (phase === "confirmed") unlockStudy();
    else lockStudy(phase === "checking" ? TEXT.lock_waiting : TEXT.lock_confirm);
  }

  function later(fn: () => void, ms: number) {
    const t = setTimeout(() => {
      timeouts.delete(t);
      fn();
    }, ms);
    timeouts.add(t);
    return t;
  }

  function announce(t: string) {
    live.textContent = "";
    later(() => {
      live.textContent = t;
    }, 60);
  }

  function visibleHeadline() {
    const card = Array.from(result.querySelectorAll<HTMLElement>(".order-method-card")).find((el) => !el.hidden);
    return card ? card.querySelector<HTMLElement>(".order-method-headline") : null;
  }

  function showAlert(message: string) {
    alertBox.textContent = message;
    alertBox.hidden = false;
    alertBox.focus();
  }

  function hideAlert() {
    alertBox.textContent = "";
    alertBox.hidden = true;
  }

  function drawLede(v: MethodView, phase: string) {
    if (!pageLede) return;
    const done = phase === "result" && !(v.options && v.options.length);
    const t = done ? pageLede.dataset.done : pageLede.dataset.running;
    if (t && pageLede.textContent !== t) pageLede.textContent = t;
  }

  function apply(v: MethodView, options: { force?: boolean; silent?: boolean; confirmed?: boolean } = {}) {
    view = v;
    const phase = phaseOf(v);
    const key = keyOf(v, phase);
    if (RECHECK && phase === "confirmed") {
      stop();
      reload();
      return;
    }
    drawRows(v, phase);
    drawChips(v);
    if (key !== shownKey || options.force) {
      const before = phaseNow;
      shownKey = key;
      root.dataset.key = key;
      drawResult(v, phase);
      drawPhase(phase);
      drawStudy(v, phase);
      drawLede(v, phase);
      if (phase === "checking" && before !== "checking") since = Date.now();
      if (phase === "result" && !options.silent) {
        const head = visibleHeadline();
        if (head) {
          announce(head.textContent ?? "");
          head.focus();
        }
      } else if (phase === "confirmed" && options.confirmed) {
        const label = (v.confirmed && v.confirmed.label) || "";
        if (DETAILS && detailsNext) {
          announce(TEXT.announce_details.replace("{label}", label));
          const next = detailsGo && !detailsGo.hidden ? detailsGo : $("detailsTitle");
          next?.focus();
        } else {
          announce(TEXT.announce_confirmed.replace("{label}", label));
          studyTitle?.focus();
        }
      }
    }
    if (v.resume) void resume();
    if (phase === "checking") {
      follow();
      schedule();
    } else {
      stop();
      letGo();
    }
  }

  /* ── talking to the server ── */
  async function send(method: string, path: string, body?: unknown): Promise<Answer> {
    const headers: Record<string, string> = { Accept: "application/json" };
    const init: RequestInit = { method, headers, credentials: "same-origin", cache: "no-store" };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    const response = await fetch(base + path, init);
    let data: Record<string, unknown> | null = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return { status: response.status, data };
  }

  const isView = (data: unknown): data is MethodView =>
    !!data && typeof data === "object" && typeof (data as MethodView).state === "string" && "required" in (data as object);

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function follow() {
    if (unfollow || !orderId) return;
    try {
      unfollow = subscribe(
        "order:" + orderId,
        () => {
          if (document.hidden || phaseNow !== "checking") return;
          if (reading) {
            again = true;
            return;
          }
          stop();
          void poll();
        },
        {
          onState: (state) => {
            const was = liveNow;
            liveNow = state === "live";
            if (was !== liveNow && timer) schedule();
          },
        },
      );
    } catch {
      unfollow = null;
    }
  }

  function letGo() {
    if (unfollow) unfollow();
    unfollow = null;
    liveNow = false;
  }

  function schedule() {
    stop();
    if (!alive || document.hidden) return;
    const elapsed = Date.now() - since;
    if (failures < FAILURES_BEFORE_NOTE) setWait(elapsed >= SLOW_AFTER_MS ? TEXT.slow : TEXT.wait);
    if (elapsed >= STUCK_AFTER_MS && stuck.hidden) {
      setWait(TEXT.stuck);
      stuck.hidden = false;
    }
    const pace = elapsed < SLOW_AFTER_MS ? FAST_MS : SLOW_MS;
    timer = setTimeout(() => void poll(), liveNow ? LIVE_MS : pace);
  }

  async function poll() {
    timer = null;
    reading = true;
    let answer: Answer | null;
    try {
      answer = await send("GET", "/method-check");
    } catch {
      answer = null;
    } finally {
      reading = false;
    }
    if (!alive) return;
    if (answer && answer.status === 200 && isView(answer.data)) {
      failures = 0;
      apply(answer.data);
      if (again && phaseNow === "checking") {
        again = false;
        stop();
        void poll();
      }
      again = false;
      return;
    }
    if (answer && answer.status === 404) {
      stop();
      showAlert(TEXT.closed);
      return;
    }
    failures += 1;
    if (failures >= FAILURES_BEFORE_NOTE) setWait(TEXT.network);
    if (phaseNow === "checking" || !view) schedule();
  }

  async function resume() {
    if (Date.now() - lastResume < RESUME_EVERY_MS) return;
    lastResume = Date.now();
    let answer: Answer;
    try {
      answer = await send("POST", "/method-check");
    } catch {
      return;
    }
    if (alive && answer.status === 200 && isView(answer.data)) apply(answer.data);
  }

  async function refresh(options?: { force?: boolean; silent?: boolean }) {
    let answer: Answer;
    try {
      answer = await send("GET", "/method-check");
    } catch {
      return false;
    }
    if (alive && answer.status === 200 && isView(answer.data)) {
      apply(answer.data, options);
      return true;
    }
    return false;
  }

  function setButtonBusy(button: HTMLButtonElement, on: boolean) {
    busy = on;
    button.disabled = on;
    button.setAttribute("aria-busy", on ? "true" : "false");
    const spinner = button.querySelector<HTMLElement>(".order-spinner");
    if (spinner) spinner.hidden = !on;
  }

  const msgOf = (data: Record<string, unknown>) => (typeof data.msg === "string" ? data.msg : "");

  async function retry(button: HTMLButtonElement) {
    if (busy) return;
    hideAlert();
    setButtonBusy(button, true);
    let answer: Answer;
    try {
      answer = await send("POST", "/method-check");
    } catch {
      setButtonBusy(button, false);
      showAlert(TEXT.network);
      return;
    }
    if (!alive) return;
    setButtonBusy(button, false);
    const data = answer.data || {};
    if (answer.status === 200 && isView(data)) {
      lastResume = Date.now();
      since = Date.now();
      apply(data, { force: true });
    } else if (answer.status === 429) showAlert(msgOf(data) || TEXT.too_many);
    else if (answer.status === 409 && data.code === "ORDER_COMPLETED") showAlert(msgOf(data) || TEXT.paid);
    else if (answer.status === 404) showAlert(TEXT.closed);
    else showAlert(msgOf(data) || TEXT.server);
  }

  /* ── choosing and confirming ── */
  function selection() {
    const radio = root.querySelector<HTMLInputElement>('input[name="methodChoice"]:checked');
    if (radio) return radio.value;
    const options = (view && view.options) || [];
    return options.length ? options[0].key : "";
  }

  const panelOf = (key: string) => Array.from(root.querySelectorAll<HTMLElement>(".order-method-panel")).find((el) => el.dataset.panel === key) || null;

  function ackError(message: string, missing: HTMLInputElement[]) {
    const error = $("methodAckError");
    if (error) {
      error.textContent = message;
      error.hidden = !message;
    }
    root.querySelectorAll<HTMLInputElement>('input[name="ack"]').forEach((box) => {
      if (message && missing.includes(box)) box.setAttribute("aria-invalid", "true");
      else box.removeAttribute("aria-invalid");
    });
  }

  function showChoice(key: string) {
    root.querySelectorAll<HTMLElement>("[data-panel]").forEach((el) => {
      el.hidden = el.dataset.panel !== key;
    });
    const row = root.querySelector<HTMLElement>("[data-confirm-row]");
    if (row) row.hidden = !key;
    const label = root.querySelector("#methodConfirm [data-label]");
    if (label && view) label.textContent = confirmLabel(view, key);
    ackError("", []);
  }

  async function confirm(button: HTMLButtonElement) {
    if (busy) return;
    hideAlert();
    if (!view && !(await refresh({ silent: true }))) {
      showAlert(TEXT.network);
      return;
    }
    const key = selection();
    if (!key) return;
    const panel = panelOf(key);
    const boxes = panel ? Array.from(panel.querySelectorAll<HTMLInputElement>('input[name="ack"]')) : [];
    const missing = boxes.filter((box) => !box.checked);
    if (missing.length) {
      ackError(TEXT.ack_error, missing);
      missing[0].focus();
      return;
    }
    ackError("", []);
    setButtonBusy(button, true);
    let answer: Answer;
    try {
      answer = await send("POST", "/method", { check_id: view!.check_id, method_key: key, acknowledged: boxes.map((box) => box.value) });
    } catch {
      setButtonBusy(button, false);
      showAlert(TEXT.network);
      return;
    }
    if (!alive) return;
    setButtonBusy(button, false);
    const data = answer.data || {};
    if (answer.status === 200 && isView(data)) {
      apply(data, { force: true, confirmed: true });
    } else if (answer.status === 422 && data.code === "ACKNOWLEDGMENT_REQUIRED") {
      const codes = Array.isArray(data.missing) ? (data.missing as string[]) : [];
      const unticked = boxes.filter((box) => codes.includes(box.value));
      ackError(msgOf(data) || TEXT.ack_error, unticked);
      unticked[0]?.focus();
    } else if (answer.status === 409 && data.code === "ORDER_COMPLETED") {
      showAlert(msgOf(data) || TEXT.paid);
    } else if (answer.status === 409 || answer.status === 422) {
      await refresh({ force: true, silent: true });
      showAlert(msgOf(data) || TEXT.server);
    } else if (answer.status === 429) showAlert(msgOf(data) || TEXT.too_many);
    else if (answer.status === 404) showAlert(TEXT.closed);
    else showAlert(msgOf(data) || TEXT.server);
  }

  function change() {
    const done = $("methodDone");
    const card = result.querySelector<HTMLElement>('[data-card="supported"]');
    if (!card) return;
    if (done) done.hidden = true;
    card.hidden = false;
    lockStudy(TEXT.lock_confirm);
    drawDetails(true, false);
    card.querySelector<HTMLElement>(".order-method-headline")?.focus();
  }

  const onClick = (event: Event) => {
    const target = (event.target as Element | null)?.closest<HTMLButtonElement>("[data-action]");
    if (!target || !root.contains(target)) return;
    const action = target.dataset.action;
    if (action === "confirm") void confirm(target);
    else if (action === "retry") void retry(target);
    else if (action === "change") change();
  };
  const onChange = (event: Event) => {
    const el = event.target as HTMLInputElement;
    if (el.name === "methodChoice") showChoice(el.value);
    else if (el.name === "ack" && el.checked) {
      el.removeAttribute("aria-invalid");
      const panel = el.closest(".order-method-panel");
      const left = panel ? Array.from(panel.querySelectorAll<HTMLInputElement>('input[name="ack"]')).filter((box) => !box.checked) : [];
      if (!left.length) ackError("", []);
    }
  };
  const onVisible = () => {
    if (!document.hidden && phaseNow === "checking" && !timer) void poll();
  };
  const onRefresh = () => void refresh({ force: true, silent: true });

  root.addEventListener("click", onClick);
  root.addEventListener("change", onChange);
  document.addEventListener("visibilitychange", onVisible);
  document.addEventListener("fe:method-refresh", onRefresh);

  if (window.location.hash === "#study" && studyTitle && form && !form.hidden && study && !study.disabled) {
    studyTitle.focus({ preventScroll: true });
    studyTitle.scrollIntoView?.({ block: "start" });
  }

  void poll();

  return () => {
    alive = false;
    stop();
    letGo();
    timeouts.forEach((t) => clearTimeout(t));
    root.removeEventListener("click", onClick);
    root.removeEventListener("change", onChange);
    document.removeEventListener("visibilitychange", onVisible);
    document.removeEventListener("fe:method-refresh", onRefresh);
  };
}
