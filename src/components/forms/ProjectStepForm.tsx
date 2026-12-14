"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Turnstile, type TurnstileHandle } from "@/components/ui/Turnstile";
import * as kept from "@/components/order/kept";
import { ArrowIcon } from "@/components/ui/Button";
import { BoundaryDrop } from "@/components/order/BoundaryDrop";
import {
  INTAKE_MESSAGES,
  boundaryOkLine,
  formatSize,
  kmlProblem,
  submitOutcome,
  textProblem,
  type Boundary,
  type SubmitBody,
} from "@/components/order/intake";
import { OrderSelectField, OrderTextField } from "@/components/order/OrderFields";
import { ZonesBox } from "@/components/order/ZonesBox";
import { initialState, parseSettings, zoneAnswers, zoneProblems, type ZoneState, type ZoneView } from "@/components/order/zones";
import type { OrderIntakeContext } from "@/lib/api/startContext";

/**
 * The short step 1 of an order ("Your project", part "project"; templates/order_intake.html with
 * static/js/order_intake.js): the project, its boundary file (checked at choice), "About you", the privacy notice,
 * posted to POST /api/intake/submit. 201 goes to the method step; 422 puts each message under its field; 409, 429,
 * 404 and 5xx say one thing above the form. The answers stay in the form on any error.
 */
const TEXT_FIELDS = ["project_title", "type_of_project", "project_type__other", "country_detail_for_carbon_credit"];
const ABOUT_FIELDS = ["firstname", "lastname", "organisation_name", "email"];
const ORDER = [...TEXT_FIELDS, "kml_file", "zones", ...ABOUT_FIELDS];

/** Field names in page order: an area's fields sit with the list, right after the boundary file. */
function rank(name: string): number {
  return name.startsWith("zone-") ? ORDER.indexOf("zones") + 0.5 : ORDER.indexOf(name);
}
export function inPageOrder(names: string[]): string[] {
  return names.filter((n) => rank(n) >= 0).sort((a, b) => rank(a) - rank(b));
}
/** The field to focus: an area's own field before the list's summary (firstToFocus). */
export function firstToFocus(names: string[]): string | undefined {
  if (names[0] === "zones") return names.find((n) => n.startsWith("zone-")) ?? "zones";
  return names[0];
}

export function ProjectStepForm({
  context: c,
  fetcher = fetch,
  nonce,
}: {
  context: OrderIntakeContext;
  fetcher?: typeof fetch;
  nonce?: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<{ msg: string; action?: { kind: "reload" } | { kind: "link"; href: string } } | null>(null);
  const [busy, setBusy] = useState(false);
  const turnstile = useRef<TurnstileHandle>(null);
  const [token, setToken] = useState("");
  const [spamLoaded, setSpamLoaded] = useState(true);
  const [spamMsg, setSpamMsg] = useState("");
  const [attribution, setAttribution] = useState(c.attribution);
  const dirty = useRef(false);
  const sending = useRef(false);
  const saveTimer = useRef<number | undefined>(undefined);
  // A new order keeps its typed answers in this browser; an edited order keeps them on the server.
  const keeps = !c.edit;

  /* Start: the attribution for this tab's session, out of the address bar; the answers kept here, back in. */
  useEffect(() => {
    try {
      setAttribution(kept.keepAttribution(window.sessionStorage, c.attribution));
      const clean = kept.withoutAttribution(window.location.href, Object.keys(c.attribution));
      if (clean) window.history.replaceState(null, "", clean);
    } catch {
      /* storage or history off: the hidden fields keep what the address gave them */
    }
    try {
      kept.forgetKept(window.localStorage);
      if (!keeps || !form.current) return;
      const prefilled = (Array.from(form.current.elements) as HTMLInputElement[]).filter((el) => el.name && el.defaultValue).map((el) => el.name);
      const fields = kept.restorable(window.localStorage, prefilled);
      if (!fields) return;
      kept.fill(form.current, fields);
      const type = typeof fields.type_of_project === "string" ? fields.type_of_project : "";
      typeRef.current = type;
      setScope(flagged.includes(type) ? c.scope_hint : "");
    } catch {
      /* storage off: nothing kept */
    }
    // Once, on the first render of this form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Leaving with unsaved changes asks first; going on after a send does not. Back from the next step (the
     browser's page cache): the button is ready again. */
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!dirty.current || sending.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const shown = (e: PageTransitionEvent) => {
      if (e.persisted) {
        sending.current = false;
        setBusy(false);
      }
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("pageshow", shown);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("pageshow", shown);
      window.clearTimeout(saveTimer.current);
    };
  }, []);

  function saveSoon() {
    if (!keeps) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      if (form.current) kept.save(window.localStorage, kept.storedFields(form.current));
    }, 400);
  }
  const [scope, setScope] = useState("");
  const [boundary, setBoundary] = useState<Boundary>({ state: c.edit ? "kept" : "none" });
  const [status, setStatus] = useState("");
  const [check, setCheck] = useState<{ text: string; tone: "" | "ok" | "bad" }>({ text: "", tone: "" });
  const serverDecides = c.method_check;
  const msgs = c.messages;
  const flagged = Object.keys(c.scope_hints ?? {});
  const settings = useMemo(() => parseSettings(c.zones?.options ?? ""), [c.zones?.options]);
  const [zView, setZView] = useState<ZoneView | null>(null);
  const [zState, setZState] = useState<ZoneState | null>(null);
  const [zForced, setZForced] = useState(false);
  const typeRef = useRef("");

  /** Whether the areas' answers are asked before sending: with the method check, only for a land project type. */
  function zonesAskedHere(): boolean {
    return !serverDecides || c.land_types.includes(typeRef.current);
  }

  function clearZones() {
    setZView(null);
    setZState(null);
    setZForced(false);
  }

  function showAlert(msg: string, action?: { kind: "reload" } | { kind: "link"; href: string }) {
    setAlert({ msg, action });
    requestAnimationFrame(() => {
      alertRef.current?.focus({ preventScroll: true });
      alertRef.current?.scrollIntoView?.({ block: "center" });
    });
  }

  function focusField(name: string) {
    const target =
      name === "kml_file"
        ? document.getElementById("kmlChoose")
        : name === "zones"
          ? document.getElementById("zonesTitle")
          : document.getElementById(name.startsWith("zone-") ? `zf-${name}` : name);
    if (!target) return;
    // A field folded away in "More about this treatment" is unfolded first.
    const folded = target.closest("details");
    if (folded && !folded.open) folded.open = true;
    target.focus({ preventScroll: true });
    if (name === "zones") target.scrollIntoView?.({ block: "start" });
    else if (name.startsWith("zone-")) (target.closest(".order-zone-field") ?? target).scrollIntoView?.({ block: "center" });
    else (target.closest("[data-field]") ?? target).scrollIntoView?.({ block: "center" });
  }

  function setFieldError(name: string, msg: string) {
    setErrors((e) => {
      const next = { ...e };
      if (msg) next[name] = msg;
      else delete next[name];
      return next;
    });
  }

  function validate(): Record<string, string> {
    const el = form.current!.elements;
    const found: Record<string, string> = {};
    for (const name of [...TEXT_FIELDS, ...ABOUT_FIELDS]) {
      const control = el.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
      if (!control || control.disabled) continue;
      const box = control.closest<HTMLElement>("[data-field]");
      const problem = textProblem(control.value, control.required, box?.dataset.msg ?? "", control.validity);
      if (problem) found[name] = problem;
    }
    const kml = kmlProblem(fileRef.current, c.kml, boundary, serverDecides);
    if (kml) found.kml_file = kml;
    if (zonesAskedHere()) for (const [field, msg] of zoneProblems(zView, zState, settings)) found[field] ??= msg;
    return found;
  }

  async function checkBoundary(file: File) {
    setBoundary({ state: "checking" });
    setCheck({ text: INTAKE_MESSAGES.checking, tone: "" });
    const data = new FormData();
    data.append("kml_file", file, file.name);
    let res: Response | null = null;
    let body: (SubmitBody & Parameters<typeof boundaryOkLine>[0] & { zones?: ZoneView | null }) | null = null;
    try {
      res = await fetcher("/api/intake/boundary-check", { method: "POST", body: data, headers: { Accept: "application/json" }, credentials: "same-origin" });
      body = await res.json();
    } catch {
      body = null;
    }
    if (fileRef.current !== file) return; // another file was chosen meanwhile
    if (res?.ok && body?.ok) {
      setBoundary({ state: "ok" });
      const listed = !!c.zones && Array.isArray(body.zones?.parts) && body.zones!.parts.length > 0;
      setCheck({ text: boundaryOkLine(body, listed, settings.messages.merged ?? ""), tone: "ok" });
      setFieldError("kml_file", "");
      if (listed) {
        setZView(body.zones!);
        setZState(initialState(body.zones!));
        setZForced(false);
      }
      return;
    }
    if (res?.status === 422 && Array.isArray(body?.errors) && body!.errors!.length) {
      const msg = body!.errors![0].msg;
      setBoundary({ state: "refused", message: msg });
      setCheck({ text: msg, tone: "bad" });
      setFieldError("kml_file", msg);
      return;
    }
    setBoundary({ state: "unchecked" });
    setCheck({ text: INTAKE_MESSAGES.checkFailed, tone: "" });
  }

  function onFile(file: File | null) {
    fileRef.current = file;
    clearZones(); // another file: its own areas come with its check
    if (!file) {
      setStatus("");
      return;
    }
    setStatus(`${file.name} · ${formatSize(file.size)}`);
    setCheck({ text: "", tone: "" });
    const problem = kmlProblem(file, c.kml, { state: "none" }, serverDecides);
    if (problem) {
      setBoundary({ state: "refused", message: problem });
      setCheck({ text: problem, tone: "bad" });
      setFieldError("kml_file", problem);
      return;
    }
    setFieldError("kml_file", "");
    void checkBoundary(file);
  }

  /** After an error is shown, each edit says at once whether that answer is right now (onEdit). */
  function onEdit(e: FormEvent<HTMLFormElement>) {
    const el = e.target as HTMLInputElement;
    if (el.name && el.name !== "kml_file" && el.name !== "website_url") {
      dirty.current = true;
      saveSoon();
    }
    if (!el.name || el.name === "kml_file" || !errors[el.name]) return;
    const box = el.closest<HTMLElement>("[data-field]");
    setFieldError(el.name, textProblem(el.value, el.required, box?.dataset.msg ?? "", el.validity));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setAlert(null);
    const found = validate();
    setErrors(found);
    const invalid = inPageOrder(Object.keys(found));
    if (invalid.length) {
      focusField(firstToFocus(invalid)!);
      return;
    }
    if (c.turnstile_site_key && !token) {
      showAlert(spamLoaded ? INTAKE_MESSAGES.spamCheck : INTAKE_MESSAGES.spamMissing);
      return;
    }
    if (boundary.state === "checking") {
      showAlert(INTAKE_MESSAGES.checking);
      return;
    }
    setBusy(true);
    sending.current = true;
    let res: Response;
    let body: SubmitBody | null = null;
    try {
      res = await fetcher("/api/intake/submit", {
        method: "POST",
        body: new FormData(form.current!),
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
    } catch {
      setBusy(false);
      sending.current = false;
      showAlert(INTAKE_MESSAGES.network);
      return;
    }
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    const outcome = submitOutcome(res.status, body);
    if (outcome.kind === "next") {
      window.clearTimeout(saveTimer.current);
      try {
        kept.forget(window.localStorage);
      } catch {
        /* storage off */
      }
      dirty.current = false;
      if (outcome.order) {
        // Back from step 2 opens this order's short form again, never a second order.
        try {
          window.history.replaceState(null, "", `/?edit=${encodeURIComponent(outcome.order)}`);
        } catch {
          /* the address stays as it is */
        }
      }
      window.location.assign(outcome.to);
      return;
    }
    setBusy(false);
    sending.current = false;
    // A token is good for one send: the widget gives a new one.
    setToken("");
    turnstile.current?.reset();
    if (outcome.kind === "fields") {
      const placed: Record<string, string> = {};
      const unplaced: string[] = [];
      for (const err of outcome.errors) {
        if (err.field === "kml_file") setBoundary({ state: "refused", message: err.msg });
        const zoneField = err.field === "zones" || err.field.startsWith("zone-");
        if (zoneField && !zView) {
          // No list of areas on the page (the check could not run): say how to get one.
          setZForced(true);
          placed.zones = settings.messages.no_list || err.msg;
        } else if (rank(err.field) >= 0) placed[err.field] = err.msg;
        else if (err.msg) unplaced.push(err.msg);
      }
      setErrors(placed);
      if (unplaced.length) showAlert(unplaced.join(" "));
      const first = firstToFocus(inPageOrder(Object.keys(placed)));
      if (first) requestAnimationFrame(() => focusField(first));
      else if (!unplaced.length) showAlert(INTAKE_MESSAGES.fix);
    } else if (outcome.kind === "conflict") {
      const action =
        outcome.code === "FORM_CHANGED"
          ? ({ kind: "reload" } as const)
          : outcome.code === "METHOD_NOT_CONFIRMED" && outcome.next?.startsWith("/order/")
            ? ({ kind: "link", href: outcome.next } as const)
            : undefined;
      showAlert(outcome.msg, action);
    } else {
      showAlert(outcome.msg);
    }
  }


  return (
    <form
      ref={form}
      id="orderForm"
      className="fe-card order-form"
      action="/api/intake/submit"
      method="post"
      encType="multipart/form-data"
      noValidate
      data-edit={c.edit}
      data-part={c.part}
      aria-busy={busy ? true : undefined}
      onSubmit={onSubmit}
      onInput={onEdit}
      onChange={onEdit}
    >
      <Alert tone="error" id="formAlert" ref={alertRef} hidden={!alert}>
        {alert?.msg}
        {alert?.action && (
          <p className="order-alert-action">
            {alert.action.kind === "reload" ? (
              <button type="button" className="fe-btn fe-btn-outline" onClick={() => window.location.reload()}>
                {INTAKE_MESSAGES.reload}
              </button>
            ) : (
              <a className="fe-btn fe-btn-outline" href={alert.action.href}>
                {INTAKE_MESSAGES.toMethod}
              </a>
            )}
          </p>
        )}
      </Alert>
      <p className="order-note order-form-note">All questions are required unless marked optional.</p>
      <fieldset className="order-section">
        <legend>
          <h2>Your project</h2>
        </legend>
        <OrderTextField name="project_title" label="Project name" msg={msgs.project_title} error={errors.project_title} />
        <OrderSelectField
          name="type_of_project"
          label="Project type"
          placeholder="Choose a project type"
          options={c.options.type_of_project}
          msg={msgs.type_of_project}
          error={errors.type_of_project}
          flagged={flagged}
          after={c.scope_hint || undefined}
          land={c.land_types}
          scope={scope}
          onChange={(v) => {
            typeRef.current = v;
            setScope(flagged.includes(v) ? c.scope_hint : "");
          }}
        />
        <OrderTextField
          name="project_type__other"
          label={c.describe.label}
          hint={c.describe.hint}
          msg={msgs.project_type__other}
          error={errors.project_type__other}
        />
        <OrderSelectField
          name="country_detail_for_carbon_credit"
          label="Country of the project"
          placeholder="Choose a country"
          options={c.options.country_detail_for_carbon_credit}
          msg={msgs.country_detail_for_carbon_credit}
          error={errors.country_detail_for_carbon_credit}
        />
        <BoundaryDrop
          label="Project boundary (KML or KMZ)"
          hint={c.kml.hint}
          msg={c.kml.missing}
          msgExtension={c.kml.extension}
          msgSize={c.kml.too_large}
          maxBytes={c.kml.max_bytes}
          serverDecides={serverDecides}
          icon={c.part === "project"}
          status={status}
          check={check}
          error={errors.kml_file}
          onFile={onFile}
        />
        {c.zones && (
          <ZonesBox
            zones={c.zones}
            settings={settings}
            view={zView}
            state={zState}
            forced={zForced}
            value={zView && zState ? JSON.stringify(zoneAnswers(zView, zState, settings)) : ""}
            errors={errors}
            onChange={(next, field) => {
              setZState(next);
              if (field && errors[field]) setFieldError(field, "");
            }}
          />
        )}
      </fieldset>
      <fieldset className="order-section order-about">
        <legend>
          <h2>{c.about_you}</h2>
        </legend>
        <div className="order-row">
          <OrderTextField name="firstname" label="First name" maxLength={100} autoComplete="given-name" msg={msgs.firstname} error={errors.firstname} />
          <OrderTextField name="lastname" label="Last name" maxLength={100} autoComplete="family-name" msg={msgs.lastname} error={errors.lastname} />
        </div>
        <OrderTextField
          name="organisation_name"
          label="Company or organisation name"
          autoComplete="organization"
          msg={msgs.organisation_name}
          error={errors.organisation_name}
        />
        <OrderTextField
          name="email"
          label="Email"
          type="email"
          maxLength={254}
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          hint="We send your confirmation and your report to this address."
          msg={msgs.email}
          error={errors.email}
        />
      </fieldset>
      <fieldset className="order-section">
        <legend>
          <h2>Your privacy</h2>
        </legend>
        <p className="order-legal">
          {c.privacy_notice} See our{" "}
          <a href={c.privacy_url} target="_blank" rel="noopener">
            Privacy Policy<span className="fe-visually-hidden"> (opens in a new tab)</span>
          </a>
          .
        </p>
        {c.turnstile_site_key && (
          <>
            <Turnstile
              ref={turnstile}
              className="order-turnstile"
              siteKey={c.turnstile_site_key}
              action="intake"
              nonce={nonce}
              onToken={(t) => {
                setToken(t);
                setSpamMsg("");
              }}
              onExpired={() => {
                setToken("");
                setSpamMsg("");
              }}
              onError={() => {
                setToken("");
                setSpamMsg(INTAKE_MESSAGES.spamError);
              }}
              onMissing={() => setSpamLoaded(false)}
            />
            <p className="fe-field-error" id="turnstileError" role="alert" hidden={!spamMsg}>
              {spamMsg}
            </p>
          </>
        )}
      </fieldset>
      <div className="order-hp" aria-hidden="true">
        <label htmlFor="website_url">Leave this field empty</label>
        <input type="text" id="website_url" name="website_url" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      </div>
      <input type="hidden" name="study" id="study" value={c.preselect.study} />
      <input type="hidden" name="code" id="code" value={c.preselect.code} />
      {Object.entries(attribution).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} data-attribution="" />
      ))}
      <input type="hidden" name="order" id="editOrder" value={c.edit} />
      <input type="hidden" name="form_part" value={c.part} />
      <div className="order-submit">
        <button type="submit" className="fe-btn fe-btn-amber order-cta" id="submitBtn" disabled={busy} aria-busy={busy ? true : undefined}>
          <span className="order-spinner" id="submitSpinner" aria-hidden="true" hidden={!busy} />
          <span id="submitLabel">{busy ? "Checking…" : c.cta}</span>
          <ArrowIcon />
        </button>
        <p className="order-note" id="submitNote" aria-live="polite">
          {busy ? INTAKE_MESSAGES.busy : ""}
        </p>
      </div>
    </form>
  );
}
