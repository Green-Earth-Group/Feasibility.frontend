"use client";

import { Fragment, useEffect, useRef, useState, type DragEvent, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import type { SubmitContext } from "@/lib/api/submitContext";
import { SUBMIT_MESSAGES, formatSize, kmlProblem, problemOf, sendSubmission, validateForm } from "./submitProject";

/**
 * The free submission form (templates/submit_project.html, static/js/submit_project.js): the same markup, checks
 * and request. 201: the thank-you replaces the form, focus on its heading; 422: each message under its field, focus
 * on the first; 429, 404, 5xx, no network: one message above the form. Every answer stays in the form on an error.
 */
type Errors = Record<string, string>;

const describedBy = (...ids: string[]) => ids.join(" ");

function hasFiles(event: DragEvent | globalThis.DragEvent) {
  const types = event.dataTransfer?.types;
  return !!types && Array.prototype.indexOf.call(types, "Files") !== -1;
}

export function SubmitProjectForm({ context: c }: { context: SubmitContext }) {
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const thanksRef = useRef<HTMLHeadingElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<{ message: string; n: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [dragover, setDragover] = useState(false);
  const [sources, setSources] = useState<Record<string, string>>({ type_of_project: "", ownership_status: "" });
  const [thanks, setThanks] = useState<{ name: string; reference: string } | null>(null);
  const kml = c.kml;

  const shown = (field: string, source: string) => sources[source] === c.show_values[field];
  const err = (name: string) => errors[name] ?? "";
  const invalid = (name: string) => (errors[name] ? true : undefined);

  // A file dropped beside the zone must not open in the tab and lose every answer.
  useEffect(() => {
    const stop = (event: globalThis.DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  useEffect(() => {
    if (!alert || !alertRef.current) return;
    alertRef.current.focus({ preventScroll: true });
    alertRef.current.scrollIntoView?.({ block: "center" });
  }, [alert]);

  useEffect(() => {
    if (!thanks) return;
    window.scrollTo(0, 0);
    thanksRef.current?.focus();
  }, [thanks]);

  function focusField(name: string) {
    const form = formRef.current;
    if (!form) return;
    const target =
      name === "kml_file" ? form.querySelector<HTMLElement>("#kmlChoose") : Array.from(form.querySelectorAll<HTMLElement & { name: string }>("[name]")).find((el) => el.name === name);
    if (!target) return;
    // An instant jump, not a smooth scroll: it always lands, and nothing moves for people who reduce motion.
    target.focus({ preventScroll: true });
    (form.querySelector<HTMLElement>(`[data-field="${name}"]`) ?? target).scrollIntoView?.({ block: "center" });
  }

  function showAlert(message: string) {
    setAlert((a) => ({ message, n: (a?.n ?? 0) + 1 }));
  }

  // Once a field has been flagged, re-check it as it is corrected.
  function onEdit(event: FormEvent<HTMLFormElement>) {
    const el = event.target as HTMLInputElement;
    if (!el?.name || el.name === "kml_file" || !errors[el.name] || !formRef.current) return;
    const box = formRef.current.querySelector<HTMLElement>(`[data-field="${el.name}"]`);
    if (!box) return;
    const problem = problemOf(formRef.current, box, kml);
    setErrors((e) => ({ ...e, [el.name]: problem }));
  }

  function onSource(name: string, value: string) {
    setSources((s) => ({ ...s, [name]: value }));
    const field = name === "type_of_project" ? "project_type__other" : "ownership_status__other";
    if (value !== c.show_values[field]) setErrors((e) => ({ ...e, [field]: "" }));
  }

  function takeFile(next: File | null) {
    setFile(next);
    setErrors((e) => ({ ...e, kml_file: next ? kmlProblem(next, kml) : "" }));
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragover(false);
    const dropped = event.dataTransfer.files[0];
    if (!dropped || !fileRef.current) return;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(dropped);
      fileRef.current.files = transfer.files;
    } catch {
      fileRef.current.files = event.dataTransfer.files;
    }
    takeFile(dropped);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = formRef.current;
    if (busy || !form) return;
    setAlert(null);
    const problems = validateForm(form, kml);
    setErrors(Object.fromEntries(problems));
    if (problems.length) {
      focusField(problems[0][0]);
      return;
    }
    setBusy(true);
    const result = await sendSubmission(new FormData(form));
    setBusy(false);
    if (result.kind === "thanks") {
      setThanks({ name: (form.elements.namedItem("project_title") as HTMLInputElement).value.trim(), reference: result.reference });
    } else if (result.kind === "alert") {
      showAlert(result.message);
    } else {
      const placed: Errors = {};
      const unplaced: string[] = [];
      for (const e of result.errors) {
        if (e.field && document.getElementById(`${e.field}-error`)) placed[e.field] ??= e.msg;
        else if (e.msg) unplaced.push(e.msg);
      }
      setErrors(placed);
      const first = Object.keys(placed)[0];
      if (unplaced.length) showAlert(unplaced.join(" "));
      if (first) setTimeout(() => focusField(first), 0);
      else if (!unplaced.length) showAlert(SUBMIT_MESSAGES.fix);
    }
  }

  const fieldError = (name: string) => (
    <p className="field-error" id={`${name}-error`} hidden={!err(name)}>
      {err(name)}
    </p>
  );

  function select({ name, label, choose, autoComplete, onChange }: { name: string; label: string; choose: string; autoComplete?: string; onChange?: (v: string) => void }) {
    return (
      <div className="field" data-field={name} data-msg={c.messages[name]}>
        <label htmlFor={name}>{label}</label>
        <select id={name} name={name} required autoComplete={autoComplete} aria-describedby={`${name}-error`} aria-invalid={invalid(name)} onChange={onChange ? (e) => onChange(e.target.value) : undefined} defaultValue="">
          <option value="">{choose}</option>
          {(c.options[name] ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {fieldError(name)}
      </div>
    );
  }

  function input({ name, label, hint, optional, check, ...rest }: { name: string; label: ReactNode; hint?: string; optional?: boolean; check?: string } & InputHTMLAttributes<HTMLInputElement>) {
    return (
      <div className="field" data-field={name} data-msg={c.messages[name]} data-check={check}>
        <label htmlFor={name}>
          {label}
          {optional && (
            <>
              {" "}
              <span className="optional">(optional)</span>
            </>
          )}
        </label>
        {hint && (
          <p className="hint" id={`${name}-hint`}>
            {hint}
          </p>
        )}
        <input id={name} name={name} required={!optional} aria-describedby={hint ? describedBy(`${name}-hint`, `${name}-error`) : `${name}-error`} aria-invalid={invalid(name)} {...rest} />
        {fieldError(name)}
      </div>
    );
  }

  return (
    <>
      <div className="intro" id="intro" hidden={!!thanks}>
        <h1>Submit a nature project</h1>
        <p className="lede">Green Earth develops and co-funds nature projects with the people who run them. Tell us about yours and upload the boundary of the site.</p>
        <p className="note">All questions are required unless marked optional.</p>
      </div>

      <form
        ref={formRef}
        id="submitForm"
        className="submit-form"
        action="/api/intake/submit"
        method="post"
        encType="multipart/form-data"
        noValidate
        hidden={!!thanks}
        aria-busy={busy ? "true" : "false"}
        onSubmit={(e) => void onSubmit(e)}
        onInput={onEdit}
        onChange={onEdit}
      >
        <div className="form-alert" id="formAlert" role="alert" tabIndex={-1} hidden={!alert} ref={alertRef}>
          {alert?.message}
        </div>

        <fieldset className="section">
          <legend>
            <h2>Your project</h2>
          </legend>

          {input({ name: "project_title", label: "Project name", type: "text", maxLength: 200, autoComplete: "off" })}

          {select({ name: "type_of_project", label: "Project type", choose: "Choose a project type", onChange: (v) => onSource("type_of_project", v) })}

          <div className="field" data-field="project_type__other" data-msg={c.messages.project_type__other} data-show-when="type_of_project" data-show-value={c.show_values.project_type__other} hidden={!shown("project_type__other", "type_of_project")}>
            <label htmlFor="project_type__other">Describe the project type</label>
            <input type="text" id="project_type__other" name="project_type__other" maxLength={200} required disabled={!shown("project_type__other", "type_of_project")} aria-describedby="project_type__other-error" aria-invalid={invalid("project_type__other")} />
            {fieldError("project_type__other")}
          </div>

          {select({ name: "country_detail_for_carbon_credit", label: "Country of the project", choose: "Choose a country" })}

          <div className="field" data-field="kml_file" data-msg={kml.missing} data-msg-extension={kml.extension} data-msg-size={kml.too_large}>
            <label htmlFor="kml_file">Project boundary (KML)</label>
            <p className="hint" id="kml_file-hint">
              {kml.hint}
            </p>
            <div
              className={["dropzone", file && "has-file", dragover && "is-dragover", err("kml_file") && "is-invalid"].filter(Boolean).join(" ")}
              id="kmlDrop"
              onDragEnter={(e) => {
                if (!hasFiles(e)) return;
                e.preventDefault();
                setDragover(true);
              }}
              onDragOver={(e) => {
                if (!hasFiles(e)) return;
                e.preventDefault();
                setDragover(true);
              }}
              onDragLeave={() => setDragover(false)}
              onDragEnd={() => setDragover(false)}
              onDrop={onDrop}
            >
              <input
                ref={fileRef}
                type="file"
                id="kml_file"
                name="kml_file"
                className="visually-hidden"
                accept=".kml,.kmz"
                required
                tabIndex={-1}
                data-max-bytes={kml.max_bytes}
                aria-describedby="kml_file-hint kmlStatus kml_file-error"
                aria-invalid={invalid("kml_file")}
                onChange={(e) => takeFile(e.target.files?.[0] ?? null)}
              />
              <p className="dropzone-text">Drag the file here, or</p>
              <button type="button" className="btn-secondary" id="kmlChoose" aria-describedby="kml_file-hint kmlStatus kml_file-error" onClick={() => fileRef.current?.click()}>
                {file ? "Choose another file" : "Choose file"}
              </button>
              <p className="file-status" id="kmlStatus" aria-live="polite">
                {file ? `${file.name} · ${formatSize(file.size)}` : ""}
              </p>
            </div>
            {fieldError("kml_file")}
          </div>

          <div className="field" data-field="project_description" data-msg={c.messages.project_description}>
            <label htmlFor="project_description">Project description</label>
            <p className="hint" id="project_description-hint">
              What the project does on the land, who runs it and who benefits.
            </p>
            <textarea id="project_description" name="project_description" rows={6} maxLength={5000} required aria-describedby="project_description-hint project_description-error" aria-invalid={invalid("project_description")} />
            {fieldError("project_description")}
          </div>
        </fieldset>

        <fieldset className="section">
          <legend>
            <h2>Scale and impact</h2>
          </legend>

          {select({ name: "project_size__eligibility", label: "Project size", choose: "Choose a size" })}
          {select({ name: "project_track", label: "Project track", choose: "Choose a track" })}
          {input({ name: "total_funding_requested_from_green_earth", label: "Funding requested from Green Earth (€)", type: "number", inputMode: "decimal", min: "0", step: "any" })}
          {input({ name: "total_estimated_project_life_years", label: "Project life (years)", type: "number", inputMode: "numeric", min: "1", max: "200", step: "1" })}
          {select({ name: "primary_unit_of_impact", label: "Primary unit of impact", choose: "Choose a unit" })}
          {input({ name: "total_expected_impact_units_project_life", label: "Expected impact over the project life (units)", hint: "In the unit chosen above, for example tonnes of CO2 or hectares.", type: "number", inputMode: "decimal", min: "0", step: "any" })}

          <fieldset className="field field-group" data-field="project_readiness_level_prl" data-msg={c.messages.project_readiness_level_prl} aria-describedby="project_readiness_level_prl-hint project_readiness_level_prl-error">
            <legend className="field-label">Project readiness level</legend>
            <p className="hint" id="project_readiness_level_prl-hint">
              {c.readiness_hint}
            </p>
            <div className="segmented">
              {(c.options.project_readiness_level_prl ?? []).map((o) => (
                <Fragment key={o.value}>
                  {/* The original marks the radios invalid too (controlsOf → aria-invalid). */}
                  {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props */}
                  <input type="radio" className="visually-hidden" id={`prl-${o.value}`} name="project_readiness_level_prl" value={o.value} required aria-invalid={invalid("project_readiness_level_prl")} />
                  <label htmlFor={`prl-${o.value}`}>{o.label}</label>
                </Fragment>
              ))}
            </div>
            {fieldError("project_readiness_level_prl")}
          </fieldset>
        </fieldset>

        <fieldset className="section">
          <legend>
            <h2>Land and rights</h2>
          </legend>

          {select({ name: "ownership_status", label: "Ownership status", choose: "Choose a status", onChange: (v) => onSource("ownership_status", v) })}

          <div className="field" data-field="ownership_status__other" data-msg={c.messages.ownership_status__other} data-show-when="ownership_status" data-show-value={c.show_values.ownership_status__other} hidden={!shown("ownership_status__other", "ownership_status")}>
            <label htmlFor="ownership_status__other">Describe the ownership</label>
            <input type="text" id="ownership_status__other" name="ownership_status__other" maxLength={100} required disabled={!shown("ownership_status__other", "ownership_status")} aria-describedby="ownership_status__other-error" aria-invalid={invalid("ownership_status__other")} />
            {fieldError("ownership_status__other")}
          </div>

          {select({ name: "legal_rights", label: "Legal rights", choose: "Choose the rights" })}
          {select({ name: "ownership_tenure_duration", label: "Tenure duration", choose: "Choose a duration" })}
        </fieldset>

        <fieldset className="section">
          <legend>
            <h2>About you</h2>
          </legend>

          {input({ name: "firstname", label: "First name", type: "text", maxLength: 100, autoComplete: "given-name" })}
          {input({ name: "lastname", label: "Last name", optional: true, type: "text", maxLength: 100, autoComplete: "family-name" })}
          {input({ name: "email", label: "Email", type: "email", maxLength: 254, autoComplete: "email", inputMode: "email", spellCheck: false })}
          {input({ name: "phone", label: "Phone", check: "phone", hint: "With the country code, for example +254 712 345 678.", type: "tel", maxLength: 32, autoComplete: "tel" })}
          {input({ name: "jobtitle", label: "Job title", type: "text", maxLength: 100, autoComplete: "organization-title" })}
          {input({ name: "organisation_name", label: "Organisation", type: "text", maxLength: 200, autoComplete: "organization" })}
          {input({ name: "company_website", label: "Website or LinkedIn", check: "web", type: "text", maxLength: 200, autoComplete: "url", inputMode: "url", spellCheck: false })}
          {select({ name: "business_country", label: "Country of your organisation", choose: "Choose a country", autoComplete: "country-name" })}
          {select({ name: "company_size", label: "Size of your organisation", choose: "Choose a size" })}
        </fieldset>

        <fieldset className="section">
          <legend>
            <h2>Anything else</h2>
          </legend>

          <div className="field" data-field="is_there_anything_else_you_would_like_us_to_know_about_your_project_" data-msg={c.messages.is_there_anything_else_you_would_like_us_to_know_about_your_project_}>
            <label htmlFor="is_there_anything_else_you_would_like_us_to_know_about_your_project_">
              Is there anything else you would like us to know about your project? <span className="optional">(optional)</span>
            </label>
            <textarea
              id="is_there_anything_else_you_would_like_us_to_know_about_your_project_"
              name="is_there_anything_else_you_would_like_us_to_know_about_your_project_"
              rows={4}
              maxLength={5000}
              aria-describedby="is_there_anything_else_you_would_like_us_to_know_about_your_project_-error"
              aria-invalid={invalid("is_there_anything_else_you_would_like_us_to_know_about_your_project_")}
            />
            {fieldError("is_there_anything_else_you_would_like_us_to_know_about_your_project_")}
          </div>
        </fieldset>

        <fieldset className="section">
          <legend>
            <h2>Consent</h2>
          </legend>

          <p className="legal">{c.consent.to_process_text}</p>
          <div className="field check" data-field="consent_to_process" data-msg={c.messages.consent_to_process}>
            <div className="check-row">
              <input type="checkbox" id="consent_to_process" name="consent_to_process" value="true" required aria-describedby="consent_to_process-error" aria-invalid={invalid("consent_to_process")} />
              <label htmlFor="consent_to_process">{c.consent.to_process_label}</label>
            </div>
            {fieldError("consent_to_process")}
          </div>

          <p className="legal">{c.consent.communications_text}</p>
          <div className="field check" data-field="communications_consent">
            <div className="check-row">
              <input type="checkbox" id="communications_consent" name="communications_consent" value="true" />
              <label htmlFor="communications_consent">
                {c.consent.communications_label} <span className="optional">(optional)</span>
              </label>
            </div>
          </div>

          <p className="legal">
            {c.consent.privacy_text}{" "}
            <a href={c.consent.privacy_url} target="_blank" rel="noopener">
              {c.consent.privacy_link_text}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
            .
          </p>
        </fieldset>

        <div className="hp" aria-hidden="true">
          <label htmlFor="website_url">Leave this field empty</label>
          <input type="text" id="website_url" name="website_url" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        </div>

        <div className="submit-row">
          <button type="submit" className="btn-submit" id="submitBtn" disabled={busy} aria-busy={busy ? "true" : "false"}>
            <svg className="spinner" id="submitSpinner" viewBox="0 0 20 20" fill="none" aria-hidden="true" {...({ hidden: !busy } as object)}>
              <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.8" strokeDasharray="22 22" strokeLinecap="round" />
            </svg>
            <span id="submitLabel">{busy ? "Submitting…" : "Submit project"}</span>
          </button>
          <p className="submit-note" id="submitNote" aria-live="polite">
            {busy ? SUBMIT_MESSAGES.busy : ""}
          </p>
        </div>
      </form>

      <section className="thanks" id="thanks" aria-labelledby="thanksTitle" hidden={!thanks}>
        <h1 id="thanksTitle" tabIndex={-1} ref={thanksRef}>
          Thank you — we have received <span id="thanksName">{thanks?.name}</span>
        </h1>
        <p>Our team reviews every submission and will contact you about next steps.</p>
        <p className="reference">
          Reference <strong id="thanksRef">{thanks?.reference}</strong>
        </p>
      </section>
    </>
  );
}
