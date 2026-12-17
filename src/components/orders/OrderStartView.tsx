"use client";

import type { ChangeEvent, DragEvent, FormEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { NEW_STUDY_HREF } from "@/components/dashboard/DashboardShell";
import { OrderFrame } from "./OrderFrame";
import {
  ANYTHING_ELSE,
  type BoundaryResult,
  MAX_LENGTHS,
  OTHER_OWNERSHIP,
  type Option,
  type OrderFormData,
  type Values,
  type WizardStep,
  type ZoneAnswer,
  type ZoneOptions,
  type ZonePart,
  type ZoneRow,
  type ZonesView,
  areaText,
  asksDescribe,
  boundaryFileProblem,
  boundaryLine,
  changeTreatment,
  emptyRow,
  fieldProblem,
  givenUp,
  needsBoundary,
  nextStep,
  readBoundary,
  readOrderForm,
  rowAsks,
  startAnswers,
  startValues,
  stepOfField,
  submitBody,
  wizardSteps,
  zoneProblems,
  zonesJson,
} from "@/lib/orderForm";

/**
 * "/" with ?study= or ?code=: the first step of an order (the backend's order form), in this app's design. A signed-in
 * visitor sees it in the console (their own menu); anyone else in the console's plain frame, with a way to sign in.
 * The questions come from GET /api/intake/form; the answers go to POST /api/intake/submit as one multipart body, and
 * the next step (the method check, the study, payment) is the backend's /order/{id} page.
 *
 * ISO/IEC 27001:2022 A.8.28 secure coding, A.8.12 data leakage prevention; GDPR Art. 5(1)(c), Art. 13, Art. 25: the
 * page asks only the backend's fields, shows its privacy notice before anything is sent, sends the answers in the
 * request body (never the address), keeps nothing in the browser, and goes on only to the order's own pages.
 */
export interface OrderStartViewProps {
  /** The address's query string ("?study=…"): the form's data depends on it (an invitation's code, a chosen study). */
  search: string;
  signedIn: boolean;
  menu?: "client" | "customer";
  support: string;
  privacyUrl: string;
  /** For tests. */
  fetcher?: typeof fetch;
  navigate?: (url: string) => void;
}

const MESSAGES = {
  load: "The order form did not load. Check your connection and reload the page.",
  tooMany: "Too many attempts from this network. Please try again later.",
  closed: "New orders are closed right now. Please try again later.",
  server: "Something went wrong on our side. Your answers are still here: please try again in a minute.",
  network: "The form did not reach us. Check your connection and try again; your answers are still here.",
  fix: "Some answers need another look. They are marked below.",
  checking: "Checking your boundary. This takes a few seconds.",
  checkFailed: "We could not check this file just now. Choose it again, or continue and we check it then.",
  spamCheck: "Wait a moment for the spam check below to finish, then send again.",
  spamMissing: "The spam check did not load. Check that nothing blocks challenges.cloudflare.com, reload the page and send again.",
  spamError: "The spam check could not run. Reload the page and try again.",
  reload: "Reload the page",
  toMethod: "Back to the method",
} as const;

type Errors = Record<string, string>;
type Boundary = { state: "none" | "checking" | "ok" | "refused" | "unchecked"; line: string; result?: BoundaryResult };
type Conflict = { kind: "reload" } | { kind: "method"; href: string } | null;

async function getJson(fetcher: typeof fetch, path: string, init: RequestInit = {}): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const response = await fetcher(path, { credentials: "same-origin", headers: { Accept: "application/json" }, ...init });
  let body: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = await response.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

export function OrderStartView({ search, signedIn, menu = "customer", support, privacyUrl, fetcher, navigate }: OrderStartViewProps) {
  const doFetch = fetcher ?? fetch;
  const [form, setForm] = useState<OrderFormData | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let live = true;
    const query = search.startsWith("?") ? search : search ? `?${search}` : "";
    getJson(doFetch, `/api/intake/form${query}`)
      .then(({ status, body }) => {
        if (!live) return;
        if (status === 200 && body?.ok === true) setForm(readOrderForm(body));
        else if (status === 429) setLoadError(MESSAGES.tooMany);
        else setLoadError(MESSAGES.load);
      })
      .catch(() => live && setLoadError(MESSAGES.load));
    return () => {
      live = false;
    };
  }, [search, doFetch]);

  const content = !form ? (
    <div className="dash-head">
      <h1 className="dash-title">Start a new study</h1>
      {loadError ? (
        <p className="dash-form-alert" role="alert">
          {loadError}
        </p>
      ) : (
        <p className="dash-sub" role="status">
          Loading the order form…
        </p>
      )}
    </div>
  ) : !form.ordersOpen ? (
    <Closed form={form} />
  ) : (
    <OrderWizard form={form} fetcher={doFetch} navigate={navigate} />
  );

  return (
    <OrderFrame signedIn={signedIn} menu={menu} current={NEW_STUDY_HREF} page="New study" back={`/${search.startsWith("?") ? search : ""}`} support={support} privacyUrl={privacyUrl} fetcher={fetcher}>
      {content}
    </OrderFrame>
  );
}

function Closed({ form }: { form: OrderFormData }) {
  return (
    <>
      <div className="dash-head">
        <h1 className="dash-title">New orders open soon</h1>
        <p className="dash-sub">We are not taking new orders online right now.</p>
      </div>
      <section className="dash-card dash-settings-card">
        <p>
          Write to <a href={`mailto:${form.support}`}>{form.support}</a> and we will help you with your project
          {form.rfpUrl && (
            <>
              , or send it to our <a href={form.rfpUrl}>request for proposals</a>
            </>
          )}
          .
        </p>
      </section>
    </>
  );
}

// ── The wizard ────────────────────────────────────────────────────────────────────────────────────────────────

/** Refilled answers ("Your details" saved already: GET /api/order/{id}/draft), else the signed-in person's own. */
export interface WizardStart {
  values: Values;
  communications: boolean;
}

export function OrderWizard({ form, fetcher, navigate, start }: { form: OrderFormData; fetcher: typeof fetch; navigate?: (url: string) => void; start?: WizardStart }) {
  const steps = wizardSteps(form);
  const last = steps.length - 1;
  const [values, setValues] = useState<Values>(() => ({ ...startValues(form), ...(start?.values ?? {}) }));
  const [file, setFile] = useState<File | null>(null);
  const [boundary, setBoundary] = useState<Boundary>({ state: "none", line: "" });
  const [answers, setAnswers] = useState<Record<number, ZoneAnswer>>({});
  const [standard, setStandard] = useState("not_decided");
  const [communications, setCommunications] = useState(start?.communications ?? false);
  const [token, setToken] = useState("");
  const [turnstileRun, setTurnstileRun] = useState(0);
  const refused = form.recap?.errorField && stepOfField(steps, form.recap.errorField) >= 0 ? form.recap : null;
  const [errors, setErrors] = useState<Errors>(() => (refused ? { [refused.errorField]: refused.errorMsg } : {}));
  const [formError, setFormError] = useState(refused ? MESSAGES.fix : "");
  const [conflict, setConflict] = useState<Conflict>(null);
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [step, setStep] = useState(() => (refused ? stepOfField(steps, refused.errorField) : 0));
  const [reached, setReached] = useState(() => (refused ? stepOfField(steps, refused.errorField) : form.recap?.saved ? last : 0));
  const [focusOn, setFocusOn] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const checking = useRef<File | null>(null);
  const moved = useRef(false);

  const view: ZonesView | null = boundary.state === "ok" ? (boundary.result?.zones ?? null) : null;
  const zoneOpts = form.zones?.options ?? null;

  useEffect(() => {
    if (focusOn) {
      formRef.current?.querySelector<HTMLElement>(`[data-field="${CSS.escape(focusOn)}"]`)?.focus();
      setFocusOn(null);
    } else if (moved.current) {
      headingRef.current?.focus();
    }
    moved.current = false;
  }, [step, focusOn]);

  function set(name: string) {
    return (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      setValues((v) => ({ ...v, [name]: value }));
      if (errors[name]) setErrors((errs) => drop(errs, name));
    };
  }

  async function chooseFile(chosen: File | null) {
    setFile(chosen);
    setAnswers({});
    setErrors((errs) => Object.fromEntries(Object.entries(errs).filter(([k]) => k !== "kml_file" && k !== "zones" && !k.startsWith("zone-"))));
    checking.current = chosen;
    if (!chosen) {
      setBoundary({ state: "none", line: "" });
      return;
    }
    const problem = boundaryFileProblem(form, chosen, true);
    if (problem) {
      setBoundary({ state: "refused", line: "" });
      setErrors((errs) => ({ ...errs, kml_file: problem }));
      return;
    }
    setBoundary({ state: "checking", line: MESSAGES.checking });
    const body = new FormData();
    body.append("kml_file", chosen, chosen.name);
    let answer: { status: number; body: Record<string, unknown> | null } | null = null;
    try {
      answer = await getJson(fetcher, "/api/intake/boundary-check", { method: "POST", body });
    } catch {
      answer = null;
    }
    if (checking.current !== chosen) return; // another file was chosen meanwhile
    if (answer && answer.status === 200 && answer.body?.ok === true) {
      const result = readBoundary(answer.body);
      setBoundary({ state: "ok", line: boundaryLine(result, zoneOpts?.messages.merged ?? ""), result });
      if (result.zones && form.zones) setAnswers(startAnswers(result.zones));
      return;
    }
    const refused = answer?.status === 422 && Array.isArray(answer.body?.errors) ? (answer.body.errors as { msg?: unknown }[])[0] : null;
    if (refused && typeof refused.msg === "string") {
      setBoundary({ state: "refused", line: "" });
      setErrors((errs) => ({ ...errs, kml_file: refused.msg as string }));
      return;
    }
    setBoundary({ state: "unchecked", line: MESSAGES.checkFailed });
  }

  /** The problems of the fields of some steps, as {field: message}. */
  function problems(of: WizardStep[]): Errors {
    const found: Errors = {};
    for (const s of of) {
      for (const field of s.fields) {
        if (field === "turnstile" || field === "zones") continue;
        if (field === "kml_file") {
          const p = boundaryFileProblem(form, file, needsBoundary(form, values)) || (boundary.state === "refused" ? (errors.kml_file ?? "") : "");
          if (p) found.kml_file = p;
          if (zoneOpts && view && needsBoundary(form, values)) for (const [f, msg] of zoneProblems(zoneOpts, view, answers)) found[f] ??= msg;
          continue;
        }
        if (field === "project_description" && form.part === "project") continue;
        const p = fieldProblem(form, values, field);
        if (p) found[field] = p;
      }
    }
    return found;
  }

  function goTo(next: number) {
    moved.current = true;
    setFormError("");
    setConflict(null);
    setStep(next);
    setReached((r) => Math.max(r, next));
  }

  /** Shows the errors on the first step that holds one, focused there. */
  function showErrors(errs: Errors, message: string) {
    setErrors(errs);
    setFormError(message);
    const fields = Object.keys(errs);
    const at = Math.min(...fields.map((f) => stepOfField(steps, f)).filter((i) => i >= 0));
    if (Number.isFinite(at)) {
      setStep(at);
      const first = fields.filter((f) => stepOfField(steps, f) === at && f !== "zones");
      setFocusOn(first.find((f) => !f.startsWith("zone-")) ?? first[0] ?? null);
    }
  }

  function next() {
    const here = problems([steps[step]]);
    if (Object.keys(here).length) {
      showErrors(here, MESSAGES.fix);
      return;
    }
    if (steps[step].key === "boundary" && boundary.state === "checking") {
      setFormError(MESSAGES.checking);
      return;
    }
    setErrors({});
    goTo(step + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step < last) {
      next();
      return;
    }
    if (sending) return;
    const found = problems(steps);
    if (Object.keys(found).length) {
      showErrors(found, MESSAGES.fix);
      return;
    }
    if (boundary.state === "checking") {
      setFormError(MESSAGES.checking);
      return;
    }
    if (form.turnstileSiteKey && !token) {
      setFormError(typeof window !== "undefined" && window.turnstile ? MESSAGES.spamCheck : MESSAGES.spamMissing);
      return;
    }
    setFormError("");
    setConflict(null);
    setSending(true);
    const body = submitBody({
      form,
      values,
      file,
      zonesJson: zoneOpts ? zonesJson(zoneOpts, view, answers, standard) : "",
      communications,
      turnstileToken: token,
      honeypot: honeypot.current?.value ?? "",
    });
    let answer: { status: number; body: Record<string, unknown> | null };
    try {
      answer = await getJson(fetcher, "/api/intake/submit", { method: "POST", body });
    } catch {
      setSending(false);
      setFormError(MESSAGES.network);
      return;
    }
    const { status, body: reply } = answer;
    const to = nextStep(reply?.next);
    if (status === 201 && reply?.ok === true && to) {
      if (form.part === "details") {
        // Saved: Back from the study opens "Your details" refilled from the order, never an empty form.
        (navigate ?? ((url: string) => window.location.assign(url)))(to);
        return;
      }
      if (form.part === "project" && typeof reply.order === "string" && reply.order) {
        // Back from the next step opens this order's short form again, never a second order.
        window.history.replaceState(null, "", `/?edit=${encodeURIComponent(reply.order)}`);
      }
      (navigate ?? ((url: string) => window.location.assign(url)))(to);
      return;
    }
    setSending(false);
    setToken("");
    setTurnstileRun((n) => n + 1);
    const msg = typeof reply?.msg === "string" ? reply.msg : "";
    if (status === 422 && Array.isArray(reply?.errors)) {
      const errs: Errors = {};
      const unplaced: string[] = [];
      for (const raw of reply.errors as { field?: unknown; msg?: unknown }[]) {
        const field = typeof raw.field === "string" ? raw.field : "";
        const text = typeof raw.msg === "string" ? raw.msg : "";
        if (field.startsWith("zone") && !view) {
          errs.kml_file = zoneOpts?.messages.no_list || text;
        } else if (field && stepOfField(steps, field) >= 0) {
          errs[field] = text;
        } else if (text) {
          unplaced.push(text);
        }
      }
      if (errs.kml_file && boundary.state !== "ok") setBoundary({ state: "refused", line: "" });
      showErrors(errs, unplaced.length ? unplaced.join(" ") : MESSAGES.fix);
      return;
    }
    if (status === 409 && msg) {
      setFormError(msg);
      const method = nextStep(reply?.next);
      if (reply?.code === "FORM_CHANGED") setConflict({ kind: "reload" });
      else if (reply?.code === "METHOD_NOT_CONFIRMED" && method) setConflict({ kind: "method", href: method });
      return;
    }
    if (msg && (status === 422 || status === 503 || status === 429)) setFormError(msg);
    else if (status === 429) setFormError(MESSAGES.tooMany);
    else if (status === 404) setFormError(MESSAGES.closed);
    else setFormError(MESSAGES.server);
  }

  const current = steps[step];
  const opt = (name: string): Option[] => form.options[name] ?? [];
  const field = (name: string) => ({ name, value: values[name] ?? "", onChange: set(name), error: errors[name] });
  const scopeHint = form.scopeHints[values.type_of_project ?? ""];

  return (
    <>
      <div className="dash-wizard-head">
        <div className="dash-head">
          {form.part === "details" && form.detailsBackUrl && (
            <a className="dash-link dash-order-back" href={form.detailsBackUrl}>
              ← {form.detailsBack || MESSAGES.toMethod}
            </a>
          )}
          <h1 className="dash-title">{form.pageHeading ? form.pageHeading.replace(/\.$/, "") : "Start a new study"}</h1>
          <p className="dash-sub">{form.lede}</p>
        </div>
        <ol className="dash-stepper" aria-label="Steps">
          {steps.map((s, i) => {
            const state = i === step ? "is-current" : i <= reached ? "is-done" : "";
            return (
              <li key={s.key} className={state}>
                {i <= reached && i !== step ? (
                  <button type="button" onClick={() => goTo(i)}>
                    <span className="dash-stepper-n">{i + 1}</span>
                    <span>{s.title}</span>
                  </button>
                ) : (
                  <span aria-current={i === step ? "step" : undefined}>
                    <span className="dash-stepper-n">{i + 1}</span>
                    <span>{s.title}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="dash-grid is-form">
        <form ref={formRef} className="dash-card dash-wizard" noValidate onSubmit={submit} aria-labelledby="wizard-step-title" aria-busy={sending}>
          <div className="dash-wizard-top">
            <p className="dash-wizard-count">
              Step {step + 1} of {steps.length}
            </p>
            <h2 id="wizard-step-title" className="dash-card-title" ref={headingRef} tabIndex={-1}>
              {current.title}
            </h2>
            <p className="dash-card-sub">{current.sub} All questions are required unless marked optional.</p>
          </div>

          {formError && (
            <div className="dash-form-alert" role="alert">
              <p>{formError}</p>
              {conflict?.kind === "reload" && (
                <button type="button" className="dash-btn is-quiet" onClick={() => window.location.reload()}>
                  {MESSAGES.reload}
                </button>
              )}
              {conflict?.kind === "method" && (
                <a className="dash-btn is-quiet" href={conflict.href}>
                  {MESSAGES.toMethod}
                </a>
              )}
            </div>
          )}

          <div className="dash-fields">
            {current.key === "more" && (
              <TextArea {...field("project_description")} label="Project description" hint="What the project does on the land, who runs it and who benefits." rows={6} />
            )}

            {current.key === "project" && (
              <>
                <TextField {...field("project_title")} label="Project name" />
                <SelectField {...field("type_of_project")} label="Project type" options={opt("type_of_project")} placeholder="Choose a project type" />
                {scopeHint && <p className="dash-order-note">{scopeHint}</p>}
                {asksDescribe(form, values) && (
                  <TextField {...field("project_type__other")} label={form.methodCheck ? form.describe.label : "Describe the project type"} hint={form.methodCheck ? form.describe.hint : undefined} />
                )}
                <SelectField {...field("country_detail_for_carbon_credit")} label="Country of the project" options={opt("country_detail_for_carbon_credit")} placeholder="Choose a country" />
                {form.part === "all" && <TextArea {...field("project_description")} label="Project description" rows={5} />}
              </>
            )}

            {current.key === "boundary" && (
              <>
                <div className="dash-field">
                  <p className="dash-hint" id="kml_file-hint">
                    {form.zones?.kml_hint || `One polygon around the project; export it from Google Earth, QGIS or ArcGIS. A .kml or .kmz file of up to ${form.kml.limit}.`}
                    {form.methodCheck && form.kmlOptionalHint}
                  </p>
                  <label
                    className={["dash-drop", dragging ? "is-over" : "", file && !errors.kml_file ? "has-file" : "", errors.kml_file ? "is-invalid" : ""].filter(Boolean).join(" ")}
                    onDragOver={(e: DragEvent<HTMLLabelElement>) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e: DragEvent<HTMLLabelElement>) => {
                      e.preventDefault();
                      setDragging(false);
                      void chooseFile(e.dataTransfer.files?.[0] ?? null);
                    }}
                  >
                    <input
                      ref={fileInput}
                      name="kml_file"
                      data-field="kml_file"
                      type="file"
                      accept=".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz"
                      className="dash-drop-input"
                      aria-label="Project boundary (KML or KMZ)"
                      aria-invalid={errors.kml_file ? true : undefined}
                      aria-describedby="kml_file-hint kml_file-check kml_file-error"
                      onChange={(e) => void chooseFile(e.target.files?.[0] ?? null)}
                    />
                    <svg className="dash-drop-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
                      <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
                    </svg>
                    {file ? (
                      <span>
                        <strong>{file.name}</strong> · {formatBytes(file.size)}
                      </span>
                    ) : (
                      <span>
                        <strong>Choose the boundary file</strong> or drop it here (.kml or .kmz, up to {form.kml.limit})
                      </span>
                    )}
                  </label>
                  {file && (
                    <button
                      type="button"
                      className="dash-link dash-drop-clear"
                      onClick={() => {
                        void chooseFile(null);
                        if (fileInput.current) fileInput.current.value = "";
                      }}
                    >
                      Remove the file
                    </button>
                  )}
                  <p className={boundary.state === "ok" ? "dash-order-check is-ok" : "dash-order-check"} id="kml_file-check" aria-live="polite">
                    {boundary.line}
                  </p>
                  <p className="dash-field-error" id="kml_file-error" hidden={!errors.kml_file}>
                    {errors.kml_file}
                  </p>
                </div>
                {form.zones && zoneOpts && view && (
                  <Zones
                    copy={form.zones}
                    opts={zoneOpts}
                    view={view}
                    answers={answers}
                    standard={standard}
                    errors={errors}
                    onStandard={setStandard}
                    onChange={(index, answer) => {
                      setAnswers((a) => ({ ...a, [index]: answer }));
                      setErrors((errs) => Object.fromEntries(Object.entries(errs).filter(([k]) => k !== "zones" && !k.startsWith(`zone-${index}-`))));
                    }}
                  />
                )}
              </>
            )}

            {current.key === "scale" && (
              <>
                <Row>
                  <SelectField {...field("project_size__eligibility")} label="Project size" options={opt("project_size__eligibility")} placeholder="Choose a size" />
                  <SelectField {...field("project_track")} label="Project track" options={opt("project_track")} placeholder="Choose a track" />
                </Row>
                <Row>
                  <TextField {...field("total_funding_requested_from_green_earth")} label="Funding requested from Green Earth (€)" type="number" inputMode="decimal" min={0} hint="Enter 0 if you are not asking Green Earth for funding." />
                  <TextField {...field("total_estimated_project_life_years")} label="Project life (years)" type="number" inputMode="numeric" min={1} max={200} step={1} />
                </Row>
                <Row>
                  <SelectField {...field("primary_unit_of_impact")} label="Primary unit of impact" options={opt("primary_unit_of_impact")} placeholder="Choose a unit" />
                  <TextField {...field("total_expected_impact_units_project_life")} label="Expected impact over the project life (units)" type="number" inputMode="decimal" min={0} hint="In the unit chosen, for example tonnes of CO2 or hectares." />
                </Row>
                <fieldset className="dash-field dash-segmented-group" aria-invalid={errors.project_readiness_level_prl ? true : undefined} aria-describedby="prl-hint field-project_readiness_level_prl-error">
                  <legend>Project readiness level</legend>
                  <p className="dash-hint" id="prl-hint">
                    {form.readinessHint}. Your best estimate is fine.
                  </p>
                  <div className="dash-segmented">
                    {opt("project_readiness_level_prl").map((o, i) => (
                      <label key={o.value} className={values.project_readiness_level_prl === o.value ? "is-on" : undefined}>
                        <input
                          type="radio"
                          name="project_readiness_level_prl"
                          value={o.value}
                          checked={values.project_readiness_level_prl === o.value}
                          onChange={set("project_readiness_level_prl")}
                          data-field={i === 0 ? "project_readiness_level_prl" : undefined}
                        />
                        <span>{o.label}</span>
                      </label>
                    ))}
                  </div>
                  <p className="dash-field-error" id="field-project_readiness_level_prl-error" hidden={!errors.project_readiness_level_prl}>
                    {errors.project_readiness_level_prl}
                  </p>
                </fieldset>
              </>
            )}

            {current.key === "land" && (
              <>
                <SelectField {...field("ownership_status")} label="Ownership status" options={opt("ownership_status")} placeholder="Choose a status" />
                {values.ownership_status === OTHER_OWNERSHIP && <TextField {...field("ownership_status__other")} label="Describe the ownership" />}
                <SelectField {...field("legal_rights")} label="Legal rights" options={opt("legal_rights")} placeholder="Choose the rights" />
                <SelectField {...field("ownership_tenure_duration")} label="Tenure duration" options={opt("ownership_tenure_duration")} placeholder="Choose a duration" />
              </>
            )}

            {current.key === "about" && (
              <>
                {current.fields.includes("organisation_name") && (
                  <>
                    <TextField {...field("organisation_name")} label="Company or organisation name" autoComplete="organization" />
                    <Row>
                      <TextField {...field("firstname")} label="First name" autoComplete="given-name" />
                      <TextField {...field("lastname")} label="Last name" autoComplete="family-name" />
                    </Row>
                  </>
                )}
                {form.part !== "project" && (
                  <Row>
                    <TextField {...field("jobtitle")} label="Job title" autoComplete="organization-title" />
                    <TextField {...field(form.tax.name)} label={form.tax.label} hint={form.tax.hint} spellCheck={false} />
                  </Row>
                )}
                {current.fields.includes("email") &&
                  (form.signedInEmail ? (
                    <TextField {...field("email")} value={form.signedInEmail} label="Email" type="email" readOnly hint={`Signed in as ${form.signedInEmail}. Your confirmation and report go to this address.`} />
                  ) : (
                    <TextField {...field("email")} label="Email" type="email" inputMode="email" autoComplete="email" spellCheck={false} hint="We send your confirmation and your report to this address." />
                  ))}
                {form.part !== "project" && (
                  <>
                    <Row>
                      <TextField {...field("phone")} label="Phone" type="tel" autoComplete="tel" hint="With the country code, for example +254 712 345 678." />
                      <TextField {...field("company_website")} label="Website or LinkedIn" inputMode="url" autoComplete="url" spellCheck={false} />
                    </Row>
                    <Row>
                      <SelectField {...field("business_country")} label="Country of your organisation" options={opt("business_country")} placeholder="Choose a country" autoComplete="country-name" />
                      <SelectField {...field("company_size")} label="Size of your organisation" options={opt("company_size").map((o) => ({ ...o, label: `${o.label} people` }))} placeholder="Choose a size" />
                    </Row>
                  </>
                )}
              </>
            )}

            {current.key === "send" && (
              <>
                {form.part !== "project" && <TextArea {...field(ANYTHING_ELSE)} label="Is there anything else you would like us to know about your project?" optional rows={3} />}
                <section className="dash-order-privacy" aria-labelledby="privacy-title">
                  <h3 id="privacy-title">Your privacy</h3>
                  <p>
                    {form.privacyNotice} See our{" "}
                    <a href={form.privacyUrl} target="_blank" rel="noopener">
                      Privacy Policy<span className="fe-visually-hidden"> (opens in a new tab)</span>
                    </a>
                    .
                  </p>
                  {form.part !== "project" && (
                    <>
                      <p>{form.communicationsText}</p>
                      <label className="dash-check">
                        <input type="checkbox" name="communications_consent" checked={communications} onChange={(e) => setCommunications(e.target.checked)} />
                        <span>
                          {form.communicationsLabel} <span className="dash-optional">(optional)</span>
                        </span>
                      </label>
                    </>
                  )}
                </section>
                {form.turnstileSiteKey && <Turnstile siteKey={form.turnstileSiteKey} run={turnstileRun} onToken={setToken} onError={() => setFormError(MESSAGES.spamError)} />}
              </>
            )}
          </div>

          <div className="dash-order-hp" aria-hidden="true">
            <label htmlFor="website_url">Leave this field empty</label>
            <input ref={honeypot} type="text" id="website_url" name="website_url" tabIndex={-1} autoComplete="off" />
          </div>

          <div className="dash-wizard-actions">
            {step === 0 ? (
              <span />
            ) : (
              <button type="button" className="dash-btn is-quiet" onClick={() => goTo(step - 1)} disabled={sending}>
                Back
              </button>
            )}
            <button type="submit" className="dash-btn is-solid" disabled={sending} aria-busy={sending}>
              {step < last ? "Continue" : sending ? "Checking…" : form.cta || "Continue"}
            </button>
          </div>
        </form>

        <aside className="dash-stack is-side" aria-label="Your order">
          <section className="dash-card">
            <h2 className="dash-card-title">Your order</h2>
            {form.recap && (
              <div className="dash-order-recap">
                <p className="dash-order-recap-line">
                  <strong>Order {form.recap.ref}</strong>
                  {[form.recap.projectName, form.recap.country, form.recap.hectares ? `about ${form.recap.hectares} ha` : ""].filter(Boolean).map((s) => ` · ${s}`)}
                </p>
                {form.recap.method && (
                  <p>
                    Method: <strong>{form.recap.method}</strong>
                  </p>
                )}
              </div>
            )}
            <ol className="dash-next">
              {form.steps.map((s, i) => {
                const now = i === form.stepCurrent - 1;
                return (
                  <li key={s} aria-current={now ? "step" : undefined} className={now ? "is-now" : i < form.stepCurrent - 1 ? "is-done" : undefined}>
                    {s}
                  </li>
                );
              })}
            </ol>
            {form.studyStrip && <p className="dash-card-sub dash-next-help">{form.studyStrip}</p>}
            <p className="dash-card-sub dash-next-help">
              Questions about your project? <a href={`mailto:${form.support}`}>Email our team</a>.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}

function drop(errs: Errors, name: string): Errors {
  const next = { ...errs };
  delete next[name];
  return next;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

// ── The areas of the file ─────────────────────────────────────────────────────────────────────────────────────

interface ZonesProps {
  copy: NonNullable<OrderFormData["zones"]>;
  opts: ZoneOptions;
  view: ZonesView;
  answers: Record<number, ZoneAnswer>;
  standard: string;
  errors: Errors;
  onStandard: (value: string) => void;
  onChange: (index: number, answer: ZoneAnswer) => void;
}

function Zones({ copy, opts, view, answers, standard, errors, onStandard, onChange }: ZonesProps) {
  const [focus, setFocus] = useState<number | null>(null);
  const largestFirst = [...view.parts].sort((a, b) => b.hectares - a.hectares);
  return (
    <section className="dash-zones" aria-labelledby="zones-title">
      <h3 id="zones-title" className="dash-zones-title">
        {copy.title}
      </h3>
      <p className="dash-hint">{copy.hint}</p>
      <p className="dash-hint">{copy.names_note}</p>
      <p className="dash-field-error" id="zones-error" role={errors.zones ? "alert" : undefined} hidden={!errors.zones}>
        {errors.zones}
      </p>
      <div className="dash-zones-layout">
        <figure className="dash-zones-map">
          <svg viewBox={view.view_box} role="img" aria-labelledby="zones-caption" focusable="false">
            {largestFirst.map((p) =>
              p.path ? <path key={`s${p.index}`} d={p.path} fillRule="evenodd" className={["dash-zone-shape", `is-${(answers[p.index]?.role || "none").replace("_", "-")}`, focus === p.index ? "is-focus" : ""].filter(Boolean).join(" ")} /> : null,
            )}
            {largestFirst.map((p) =>
              p.label_x != null && p.label_y != null ? (
                <text key={`t${p.index}`} x={p.label_x} y={p.label_y} className="dash-zone-label" textAnchor="middle" dominantBaseline="central">
                  {p.number}
                </text>
              ) : null,
            )}
          </svg>
          <figcaption id="zones-caption">{copy.caption}</figcaption>
        </figure>
        <ol className="dash-zones-list" aria-labelledby="zones-title">
          {view.parts.map((part) => (
            <ZoneItem key={part.index} part={part} view={view} opts={opts} answers={answers} errors={errors} onFocus={() => setFocus(part.index)} onChange={(a) => onChange(part.index, a)} />
          ))}
        </ol>
      </div>
      <div className="dash-field">
        <label htmlFor="zones-standard">
          {copy.standard_label} <span className="dash-optional">(optional)</span>
        </label>
        <select id="zones-standard" className="dash-input" value={standard} onChange={(e) => onStandard(e.target.value)}>
          {copy.standards.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}

function ZoneItem({ part, view, opts, answers, errors, onFocus, onChange }: { part: ZonePart; view: ZonesView; opts: ZoneOptions; answers: Record<number, ZoneAnswer>; errors: Errors; onFocus: () => void; onChange: (a: ZoneAnswer) => void }) {
  const answer = answers[part.index] ?? { role: "", rows: [emptyRow()] };
  const parent = part.inside_of != null ? view.parts.find((p) => p.index === part.inside_of) : null;
  const merged = (part.polygons ?? 0) > 1 ? `${view.parts.length > 1 ? "The other " : "All "}${(part.polygons ?? 0).toLocaleString("en-GB")} polygons of your file, taken together` : "";
  const role = opts.roles.find((r) => r.value === answer.role);
  const setRow = (r: number, row: ZoneRow) => onChange({ ...answer, rows: answer.rows.map((x, i) => (i === r ? row : x)) });
  const base = `zone-${part.index}`;
  return (
    <li className="dash-zone" id={base} onFocus={onFocus}>
      <div className="dash-zone-head">
        <span className="dash-zone-number" aria-hidden="true">
          {part.number}
        </span>
        <p className="dash-zone-name">
          <span className="fe-visually-hidden">Area {part.number}: </span>
          {part.name || merged || `Area ${part.number}`}
        </p>
        <p className="dash-zone-facts">{[`about ${areaText(part.hectares)}`, parent ? `inside area ${parent.number}` : ""].filter(Boolean).join(" · ")}</p>
      </div>
      {(part.polygons ?? 0) > 1 && <p className="dash-hint">{opts.messages.merged}</p>}
      {givenUp(view, answers, part).map((g) => {
        const other = view.parts.find((p) => p.index === g.to);
        return other ? (
          <p key={g.to} className="dash-hint">
            About {areaText(g.hectares)} of this area overlaps area {other.number}, which keeps it: an area without planting, or else the smaller area, keeps an overlap.
          </p>
        ) : null;
      })}
      <ZoneSelect id={`${base}-role`} label="What is this area?" value={answer.role} options={opts.roles} placeholder="Choose what this area is" error={errors[`${base}-role`]} hint={role?.hint} onChange={(v) => onChange({ ...answer, role: v })} />
      {answer.role === "intervention" && (
        <div className="dash-zone-rows">
          {answer.rows.map((row, r) => (
            <ZoneRowFields
              key={r}
              base={`${base}-${r}`}
              opts={opts}
              row={row}
              errors={errors}
              onChange={(x) => setRow(r, x)}
              onRemove={r > 0 ? () => onChange({ ...answer, rows: answer.rows.filter((_, i) => i !== r) }) : undefined}
            />
          ))}
          {answer.rows.length < opts.max_rows && (
            <button type="button" className="dash-link dash-zone-add" onClick={() => onChange({ ...answer, rows: [...answer.rows, emptyRow()] })}>
              Add another treatment in this area
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function ZoneRowFields({ base, opts, row, errors, onChange, onRemove }: { base: string; opts: ZoneOptions; row: ZoneRow; errors: Errors; onChange: (row: ZoneRow) => void; onRemove?: () => void }) {
  const asks = rowAsks(opts, row);
  const put = (key: keyof ZoneRow) => (v: string) => onChange({ ...row, [key]: v });
  const more: [keyof ZoneRow, string, Option[]][] = [
    ["planting_method", "Planting method", opts.planting_methods],
    ["land_use", "Land use before the project", opts.land_uses],
    ["land_use_continues", "Does that land use continue?", opts.yes_no],
    ["clearing", "Is existing woody vegetation cleared?", opts.yes_no],
    ["harvest", "Is a harvest planned?", opts.yes_no],
    ["protection", "Is the area protected from grazing or fire?", opts.yes_no],
  ];
  const anyMore = more.some(([k]) => row[k] !== "") || row.share_stopping_pct !== "" || row.start_year !== "";
  return (
    <div className="dash-zone-row">
      <ZoneSelect id={`${base}-treatment`} label="Treatment" value={row.treatment} options={opts.treatments} placeholder="Choose a treatment" error={errors[`${base}-treatment`]} hint={asks.found?.hint} onChange={(v) => onChange(changeTreatment(opts, row, v))} />
      {asks.systems.length > 0 && (
        <ZoneSelect
          id={`${base}-system`}
          label="System (IPCC agroforestry type)"
          value={row.system}
          options={asks.systems.map((k) => ({ value: k, label: opts.systems[k] ?? k }))}
          placeholder={asks.systemPlaceholder}
          error={errors[`${base}-system`]}
          hint={opts.system_hints[row.system]}
          onChange={put("system")}
        />
      )}
      <div className="dash-row">
        {asks.trees && (
          <div className="dash-field">
            <label htmlFor={`${base}-trees`}>Trees per hectare</label>
            <input
              id={`${base}-trees`}
              data-field={`${base}-trees`}
              className="dash-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={100000}
              step={1}
              value={row.trees_per_ha}
              disabled={row.trees_unknown}
              onChange={(e) => put("trees_per_ha")(e.target.value)}
              aria-invalid={errors[`${base}-trees`] ? true : undefined}
              aria-describedby={`${base}-trees-error`}
            />
            <label className="dash-check">
              <input type="checkbox" checked={row.trees_unknown} onChange={(e) => onChange({ ...row, trees_unknown: e.target.checked })} />
              <span>I don&apos;t know</span>
            </label>
            <ErrorLine id={`${base}-trees`} error={errors[`${base}-trees`]} />
          </div>
        )}
        <ZoneNumber id={`${base}-area`} label="Hectares (optional)" value={row.area_ha} placeholder="Whole area" min={0} error={errors[`${base}-area`]} onChange={put("area_ha")} />
      </div>
      {asks.km && <ZoneNumber id={`${base}-km`} label="Length of the hedgerow (km)" value={row.hedgerow_km} min={0} error={errors[`${base}-km`]} onChange={put("hedgerow_km")} />}
      <details className="dash-zone-more" open={anyMore || undefined}>
        <summary>More about this treatment (optional)</summary>
        <div className="dash-row">
          {more.map(([key, label, options]) => (
            <ZoneSelect key={key} id={`${base}-${key}`} label={label} value={String(row[key])} options={options} placeholder="Not answered" error={errors[`${base}-${key}`]} onChange={put(key)} />
          ))}
          <ZoneNumber id={`${base}-share`} label="If it stops: share of production that stops (%)" value={row.share_stopping_pct} placeholder="100" min={0} max={100} error={errors[`${base}-share`]} onChange={put("share_stopping_pct")} />
          <ZoneNumber id={`${base}-start_year`} label="Planned start year" value={row.start_year} min={1950} max={2100} step={1} error={errors[`${base}-start_year`]} onChange={put("start_year")} />
        </div>
      </details>
      {onRemove && (
        <button type="button" className="dash-link dash-zone-remove" onClick={onRemove}>
          Remove this treatment
        </button>
      )}
    </div>
  );
}

function ErrorLine({ id, error }: { id: string; error?: string }) {
  return (
    <p className="dash-field-error" id={`${id}-error`} hidden={!error}>
      {error}
    </p>
  );
}

function ZoneSelect({ id, label, value, options, placeholder, error, hint, onChange }: { id: string; label: string; value: string; options: Option[]; placeholder: string | null; error?: string; hint?: string; onChange: (v: string) => void }) {
  return (
    <div className="dash-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} data-field={id} className="dash-input" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint ${id}-error`}>
        {placeholder !== null && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <p className="dash-hint" id={`${id}-hint`} hidden={!hint}>
        {hint}
      </p>
      <ErrorLine id={id} error={error} />
    </div>
  );
}

function ZoneNumber({ id, label, value, placeholder, min, max, step, error, onChange }: { id: string; label: string; value: string; placeholder?: string; min?: number; max?: number; step?: number; error?: string; onChange: (v: string) => void }) {
  return (
    <div className="dash-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} data-field={id} className="dash-input" type="number" inputMode="decimal" step={step ?? "any"} min={min} max={max} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={`${id}-error`} />
      <ErrorLine id={id} error={error} />
    </div>
  );
}

// ── The spam check (Cloudflare Turnstile, only when the backend has a site key) ─────────────────────────────

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id: string) => void;
    };
  }
}

const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SRC}"]`);
    if (!script) {
      // Loaded by this page's own (nonced) script, which the policy's 'strict-dynamic' trusts.
      script = document.createElement("script");
      script.src = TURNSTILE_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => reject(new Error("turnstile")));
  });
}

function Turnstile({ siteKey, run, onToken, onError }: { siteKey: string; run: number; onToken: (t: string) => void; onError: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const handlers = useRef({ onToken, onError });
  handlers.current = { onToken, onError };

  useEffect(() => {
    let live = true;
    loadTurnstile()
      .then(() => {
        if (!live || !box.current || !window.turnstile) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          action: "intake",
          theme: "light",
          size: "flexible",
          callback: (t: string) => handlers.current.onToken(t),
          "expired-callback": () => handlers.current.onToken(""),
          "error-callback": () => handlers.current.onError(),
        });
      })
      .catch(() => live && handlers.current.onError());
    return () => {
      live = false;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  // After a refused send, a token is spent: the widget runs again.
  useEffect(() => {
    if (run && widget.current && window.turnstile) window.turnstile.reset(widget.current);
  }, [run]);

  return <div ref={box} className="dash-order-turnstile" />;
}

// ── Form pieces ───────────────────────────────────────────────────────────────────────────────────────────────

function Row({ children }: { children: ReactNode }) {
  return <div className="dash-row">{children}</div>;
}

type Change = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;

interface FieldProps {
  name: string;
  label: string;
  value: string;
  onChange: Change;
  error?: string;
  hint?: string;
  optional?: boolean;
}

function Box({ name, label, hint, error, optional, children }: Omit<FieldProps, "value" | "onChange"> & { children: (p: Record<string, unknown>) => ReactNode }) {
  const id = `field-${name}`;
  return (
    <div className="dash-field">
      <label htmlFor={id}>
        {label}
        {optional && <span className="dash-optional"> (optional)</span>}
      </label>
      {hint && (
        <p className="dash-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {children({
        id,
        name,
        "data-field": name,
        "aria-describedby": [hint ? `${id}-hint` : "", `${id}-error`].filter(Boolean).join(" "),
        ...(error ? { "aria-invalid": true } : {}),
      })}
      <p className="dash-field-error" id={`${id}-error`} hidden={!error}>
        {error}
      </p>
    </div>
  );
}

function TextField({
  type = "text",
  inputMode,
  autoComplete = "off",
  spellCheck,
  readOnly,
  min,
  max,
  step,
  ...f
}: FieldProps & {
  type?: string;
  inputMode?: "text" | "email" | "url" | "numeric" | "decimal" | "tel";
  autoComplete?: string;
  spellCheck?: boolean;
  readOnly?: boolean;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <Box {...f}>
      {(p) => (
        <input
          {...p}
          type={type}
          className="dash-input"
          value={f.value}
          onChange={f.onChange}
          maxLength={MAX_LENGTHS[f.name]}
          inputMode={inputMode}
          autoComplete={autoComplete}
          spellCheck={spellCheck}
          readOnly={readOnly}
          aria-readonly={readOnly || undefined}
          min={min}
          max={max}
          step={step}
        />
      )}
    </Box>
  );
}

function TextArea({ rows = 4, ...f }: FieldProps & { rows?: number }) {
  return <Box {...f}>{(p) => <textarea {...p} className="dash-input" rows={rows} value={f.value} onChange={f.onChange} maxLength={MAX_LENGTHS[f.name]} />}</Box>;
}

function SelectField({ options, placeholder, autoComplete, ...f }: FieldProps & { options: Option[]; placeholder: string; autoComplete?: string }) {
  return (
    <Box {...f}>
      {(p) => (
        <select {...p} className="dash-input" value={f.value} onChange={f.onChange} autoComplete={autoComplete}>
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Box>
  );
}
