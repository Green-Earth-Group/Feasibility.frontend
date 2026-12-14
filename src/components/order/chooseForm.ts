/**
 * Step 2's study form (#chooseForm): the behaviour of the backend's static/js/order.js, bound to the markup
 * OrderChoosePage renders (the same ids and classes). Kept as the original's DOM code, not React state, because the
 * method check (methodCheck.ts) locks and unlocks the same form from outside, as order_method.js does.
 *
 * - Choosing a study marks its card and sets the button ("Continue to secure payment: $500", "Continue to Stripe: $0"
 *   once a code makes it free).
 * - "Apply": POST /api/order/{id}/quote {tier, code}; says what the server found (valid, an invitation, for the other
 *   study with a switch button, paused, not valid in the server's own words).
 * - Continue: both boxes ticked, then POST /api/order/{id}/checkout and on to the URL the server answers when it is
 *   checkout.stripe.com or the staging stub's page (data-checkout-prefix). Every refusal is said above the button.
 * - With the method check: the button reads the form's data-lock while the study is locked ("fe:study-lock" says when
 *   that changes); 409 METHOD_NOT_CONFIRMED asks the check to read again ("fe:method-refresh"); 409
 *   DETAILS_REQUIRED goes to "Your details".
 * Everything the server answers is written with textContent.
 */

export const CHOOSE_TEXT = {
  invalid: "This code is not valid.",
  paused: (support: string) => `Codes are paused right now. Please contact ${support}.`,
  tooMany: "Too many attempts from this network. Please try again later.",
  unavailable: "Payments are briefly unavailable. Your order is saved; please try again in a few minutes.",
  paid: "This order is already paid. Reload this page to see what happens next.",
  invitationApplied: "Invitation code applied: ",
  network: "We could not reach the server. Check your connection and try again.",
  server: "Something went wrong on our side. Your order is saved; please try again in a minute.",
  chooseTier: "Choose a study to continue.",
  business: "Tick this box to order. Studies are sold to businesses and organisations only.",
  terms: "Tick this box to accept the Terms of Service.",
};

const CHECKOUT_PREFIX = "https://checkout.stripe.com/";

type Answer = { status: number; data: Record<string, unknown> | null };

export interface ChooseFormOptions {
  /** Where the browser goes (default: location.assign). */
  navigate?: (url: string) => void;
}

export function dollars(cents: unknown): string {
  const value = Math.round(Number(cents) || 0) / 100;
  return "$" + value.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Binds the form; returns the cleanup (listeners off). */
export function bindChooseForm(form: HTMLFormElement, opts: ChooseFormOptions = {}): () => void {
  const navigate = opts.navigate ?? ((url: string) => window.location.assign(url));
  const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const orderId = form.dataset.order ?? "";
  const support = form.dataset.support || "info@feasibility.earth";
  const base = "/api/order/" + encodeURIComponent(orderId);
  const radios = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="tier"]'));
  const codeInput = byId<HTMLInputElement>("codeInput");
  const codeApply = byId<HTMLButtonElement>("codeApply");
  const codeStatus = byId<HTMLElement>("codeStatus");
  const codeSwitch = byId<HTMLButtonElement>("codeSwitch");
  const alertBox = byId<HTMLElement>("chooseAlert");
  const payBtn = byId<HTMLButtonElement>("payBtn");
  const payLabel = byId<HTMLElement>("payLabel");
  const paySpinner = byId<HTMLElement>("paySpinner");
  const business = byId<HTMLInputElement>("business_confirmation");
  const terms = byId<HTMLInputElement>("terms_accepted");
  const serverPrefix = form.dataset.checkoutPrefix || CHECKOUT_PREFIX;
  let applied: { code: string; tier: string; total: unknown } = { code: "", tier: "", total: null };
  let live = true;

  const followable = (url: unknown) => typeof url === "string" && (url.startsWith(CHECKOUT_PREFIX) || url.startsWith(serverPrefix));
  const selected = () => radios.find((r) => r.checked) ?? null;

  function refresh() {
    radios.forEach((r) => r.closest(".order-tier")?.classList.toggle("is-selected", r.checked));
    const radio = selected();
    const free = !!radio && !!applied.code && applied.tier === radio.value && applied.total === 0;
    form.querySelectorAll<HTMLElement>("[data-recommended]").forEach((badge) => {
      badge.hidden = !!(applied.code && applied.tier === "eligibility");
    });
    if (!radio) payLabel.textContent = "Continue to secure payment";
    else if (free) payLabel.textContent = "Continue to Stripe: $0";
    else payLabel.textContent = "Continue to secure payment: " + dollars(radio.dataset.amount);
    if (form.dataset.lock) payLabel.textContent = form.dataset.lock;
  }

  function say(message: string, tone: string) {
    codeStatus.textContent = message;
    codeStatus.className = "order-code-status" + (tone ? " is-" + tone : "");
  }

  function refuse(message: string) {
    say(message, "warn");
    codeInput.setAttribute("aria-invalid", "true");
  }

  function showAlert(message: string) {
    alertBox.textContent = message;
    alertBox.hidden = false;
    alertBox.focus({ preventScroll: true });
    alertBox.scrollIntoView?.({ block: "center" });
  }

  function hideAlert() {
    alertBox.textContent = "";
    alertBox.hidden = true;
  }

  function fieldError(name: string, message: string) {
    const err = document.getElementById(name + "-error");
    if (!err) return;
    err.textContent = message;
    err.hidden = !message;
    const inputs = name === "tier" ? radios : [document.getElementById(name)].filter((x): x is HTMLElement => !!x);
    inputs.forEach((input) => {
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    });
  }

  async function post(path: string, body: unknown): Promise<Answer> {
    const response = await fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    let data: Record<string, unknown> | null = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return { status: response.status, data };
  }

  async function quote() {
    codeSwitch.hidden = true;
    codeInput.removeAttribute("aria-invalid");
    const code = (codeInput.value || "").trim();
    applied = { code: "", tier: "", total: null };
    if (!code) {
      say("", "");
      refresh();
      return;
    }
    const radio = selected();
    if (!radio) {
      say("Choose a study first, then apply the code.", "warn");
      refresh();
      return;
    }
    say("Checking the code…", "");
    let answer: Answer;
    try {
      answer = await post("/quote", { tier: radio.value, code });
    } catch {
      say(CHOOSE_TEXT.network, "warn");
      return;
    }
    if (!live) return;
    const data = answer.data || {};
    if (answer.status === 429) {
      say(CHOOSE_TEXT.tooMany, "warn");
    } else if (answer.status !== 200) {
      say(str(data.msg) || CHOOSE_TEXT.server, "warn");
    } else if (data.code_status === "valid" && data.code_kind === "invitation") {
      applied = { code: str(data.code) || code.toUpperCase(), tier: str(data.tier), total: data.total };
      say(CHOOSE_TEXT.invitationApplied + radio.dataset.label + ", " + dollars(data.total) + ".", "ok");
    } else if (data.code_status === "valid") {
      applied = { code: str(data.code) || code.toUpperCase(), tier: str(data.tier), total: data.total };
      say("Code " + applied.code + " applied: " + radio.dataset.label + " " + dollars(data.total) + ".", "ok");
    } else if (data.code_status === "wrong_tier") {
      const other = radios.find((r) => r.value === data.code_tier);
      const label = other ? other.dataset.label : "the other study";
      say("This code is for the " + label + ".", "warn");
      if (other) {
        codeSwitch.textContent = "Switch to " + label;
        codeSwitch.dataset.tier = other.value;
        codeSwitch.hidden = false;
      }
    } else if (data.code_status === "paused") {
      say(CHOOSE_TEXT.paused(support), "warn");
    } else if (data.code_status === "invalid") {
      refuse(str(data.message) || CHOOSE_TEXT.invalid);
    } else {
      say("", "");
    }
    refresh();
  }

  function setBusy(on: boolean) {
    payBtn.disabled = on;
    payBtn.setAttribute("aria-busy", on ? "true" : "false");
    paySpinner.hidden = !on;
    if (on) payLabel.textContent = "Opening Stripe…";
    else refresh();
  }

  async function submit(event: Event) {
    event.preventDefault();
    if (payBtn.disabled || form.dataset.lock) return;
    hideAlert();
    const radio = selected();
    const okBusiness = business.checked;
    const okTerms = terms.checked;
    fieldError("tier", radio ? "" : CHOOSE_TEXT.chooseTier);
    fieldError("business_confirmation", okBusiness ? "" : CHOOSE_TEXT.business);
    fieldError("terms_accepted", okTerms ? "" : CHOOSE_TEXT.terms);
    if (!radio) {
      radios[0]?.focus();
      return;
    }
    if (!okBusiness || !okTerms) {
      (okBusiness ? terms : business).focus();
      return;
    }
    const code = (codeInput.value || "").trim();
    setBusy(true);
    let answer: Answer;
    try {
      answer = await post("/checkout", { tier: radio.value, code: code || null, business_confirmation: true, terms_accepted: true });
    } catch {
      setBusy(false);
      showAlert(CHOOSE_TEXT.network);
      return;
    }
    if (!live) return;
    const data = answer.data || {};
    if (answer.status === 200 && followable(data.checkout_url)) {
      navigate(data.checkout_url as string);
      return;
    }
    setBusy(false);
    const msg = str(data.msg);
    if (answer.status === 409 && data.code === "DETAILS_REQUIRED" && str(data.next).startsWith("/order/")) {
      navigate(str(data.next) + (str(data.field) ? "#" + str(data.field) : ""));
      return;
    }
    if (answer.status === 409 && data.code === "METHOD_NOT_CONFIRMED") {
      showAlert(msg || CHOOSE_TEXT.server);
      document.dispatchEvent(new CustomEvent("fe:method-refresh"));
    } else if (answer.status === 409) {
      const told = data.code === "CHECKOUT_CHANGED" || data.code === "PROJECT_TYPE_NOT_SUPPORTED" || data.code === "ORDER_COMPLETED";
      showAlert(told && msg ? msg : CHOOSE_TEXT.paid);
    } else if (answer.status === 429) {
      showAlert(msg || CHOOSE_TEXT.tooMany);
    } else if (answer.status === 503) {
      showAlert(msg || CHOOSE_TEXT.unavailable);
    } else if (answer.status === 422 && data.code === "CODE_WRONG_TIER") {
      void quote();
    } else if (answer.status === 422 && data.code === "CODE_INVALID") {
      applied = { code: "", tier: "", total: null };
      refuse(msg || CHOOSE_TEXT.invalid);
      refresh();
      codeInput.focus();
    } else if (answer.status === 422 || answer.status === 404) {
      showAlert(msg || CHOOSE_TEXT.server);
    } else {
      showAlert(CHOOSE_TEXT.server);
    }
  }

  const offs: Array<() => void> = [];
  function on(target: EventTarget, type: string, fn: (e: Event) => void) {
    target.addEventListener(type, fn);
    offs.push(() => target.removeEventListener(type, fn));
  }

  radios.forEach((r) =>
    on(r, "change", () => {
      fieldError("tier", "");
      if ((codeInput.value || "").trim()) void quote();
      else refresh();
    }),
  );
  on(codeApply, "click", () => void quote());
  on(codeInput, "keydown", (event) => {
    if ((event as KeyboardEvent).key === "Enter") {
      event.preventDefault();
      void quote();
    }
  });
  on(codeSwitch, "click", () => {
    const radio = radios.find((r) => r.value === codeSwitch.dataset.tier);
    if (!radio) return;
    radio.checked = true;
    radio.focus();
    void quote();
  });
  for (const box of [business, terms]) {
    on(box, "change", () => {
      if (box.checked) fieldError(box.id, "");
    });
  }
  on(document, "fe:study-lock", refresh);
  on(form, "submit", (e) => void submit(e));

  refresh();
  if ((codeInput.value || "").trim() && selected()) void quote();

  return () => {
    live = false;
    offs.forEach((off) => off());
  };
}
