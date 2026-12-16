"use client";

import Link from "next/link";
import type { ChangeEvent, DragEvent, FormEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import { COUNTRIES, flag } from "@/lib/countries";
import { STEPS } from "@/lib/dashboard";
import {
  EMPTY_PROJECT,
  type FieldErrors,
  LEGAL_RIGHTS,
  MAX_LENGTHS,
  type NewProject,
  type NewProjectField,
  OWNERSHIP_TYPES,
  PROJECT_SIZES,
  PROJECT_TYPES,
  TENURES,
  checkBoundaryFile,
  createErrorMessage,
  createForm,
  phoneNumber,
  serverFieldErrors,
  validateProject,
} from "@/lib/projects";

/**
 * GET /projects/new: a new project on a page of its own (the backend's modal, grown up), as a wizard that fits the
 * screen: the project; the land and the rights over it; the person we talk to; the boundary file and optional notes;
 * then a review of it all. Continue checks only the step on screen; the stepper goes back to any step reached. The
 * contact starts as the signed-in account's name and email.
 *
 * Everything is sent as one multipart form to POST /api/project/create: the fields in the body with the file, never
 * in the address. The browser checks what it can first; the backend checks it all again, and its answers show under
 * the fields they are about. A created project opens on its own page.
 */
export interface NewProjectViewProps {
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
  /** For tests: where a created project goes. */
  navigate?: (url: string) => void;
}

/** The wizard's steps and the fields each one asks for, in the order they appear (the first one to fix gets the focus). */
export const WIZARD = [
  { key: "project", title: "The project", sub: "What you plan to do, and where.", fields: ["project_name", "project_type", "country", "project_size", "project_description"] },
  { key: "land", title: "Land and rights", sub: "Who holds the land, and on what terms.", fields: ["ownership_type", "ownership_tenure_duration", "legal_rights"] },
  { key: "contact", title: "Contact", sub: "Who we talk to about this project. We use these details only for this study.", fields: ["full_name", "email", "phone", "job_title", "company_name", "company_website"] },
  { key: "boundary", title: "Boundary", sub: "The project area as a KML or KMZ file, up to 20 MB, and anything we should know.", fields: ["kml_file", "project_detail", "callback_url"] },
  { key: "review", title: "Review", sub: "Check the details, then create the project.", fields: [] },
] as const satisfies readonly { key: string; title: string; sub: string; fields: readonly NewProjectField[] }[];

const LAST = WIZARD.length - 1;

/** The first step holding one of these errors, or -1. */
function stepWithError(errs: FieldErrors): number {
  return WIZARD.findIndex((s) => (s.fields as readonly NewProjectField[]).some((f) => errs[f]));
}

const DIAL_CODES = [...COUNTRIES].sort((a, b) => Number(a.dial) - Number(b.dial) || a.name.localeCompare(b.name));

export function NewProjectView({ support, privacyUrl, fetcher, navigate }: NewProjectViewProps) {
  const account = useAccount(fetcher);
  const [values, setValues] = useState<NewProject>(EMPTY_PROJECT);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [step, setStep] = useState(0);
  /** The furthest step reached: the stepper lets the visitor go back to any step up to it. */
  const [reached, setReached] = useState(0);
  const [focusField, setFocusField] = useState<NewProjectField | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // The contact starts as the signed-in person, unless they have typed something already.
  useEffect(() => {
    if (!account) return;
    setValues((v) => ({ ...v, full_name: v.full_name || account.name, email: v.email || account.email }));
  }, [account]);

  // After a step changes: the field to fix, or else the step's heading, gets the focus.
  useEffect(() => {
    if (focusField) {
      formRef.current?.querySelector<HTMLElement>(`[name="${focusField}"]`)?.focus();
      setFocusField(null);
    } else if (moved.current) {
      headingRef.current?.focus();
    }
    moved.current = false;
  }, [step, focusField]);

  function set<K extends keyof NewProject>(key: K) {
    return (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      setValues((v) => ({ ...v, [key]: value }));
      if (errors[key]) setErrors((errs) => ({ ...errs, [key]: undefined }));
    };
  }

  function chooseFile(chosen: File | null) {
    setFile(chosen);
    setErrors((errs) => ({ ...errs, kml_file: chosen ? (checkBoundaryFile(chosen) ?? undefined) : undefined }));
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    chooseFile(e.dataTransfer.files?.[0] ?? null);
  }

  function goTo(next: number) {
    moved.current = true;
    setFormError("");
    setStep(next);
    setReached((r) => Math.max(r, next));
  }

  /** Shows the errors on the step that holds the first of them, focused. */
  function showErrors(errs: FieldErrors, message: string) {
    setErrors(errs);
    setFormError(message);
    const at = stepWithError(errs);
    if (at >= 0) {
      setStep(at);
      setFocusField((WIZARD[at].fields as readonly NewProjectField[]).find((f) => errs[f]) ?? null);
    }
  }

  function next() {
    const fields = WIZARD[step].fields as readonly NewProjectField[];
    const all = validateProject(values, file);
    const here = Object.fromEntries(fields.filter((f) => all[f]).map((f) => [f, all[f]])) as FieldErrors;
    if (Object.keys(here).length) {
      showErrors(here, `${countFields(here)} on this step need${Object.keys(here).length === 1 ? "s" : ""} another look.`);
      return;
    }
    setErrors({});
    goTo(step + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step < LAST) {
      next();
      return;
    }
    if (sending) return;
    const found = validateProject(values, file);
    if (Object.keys(found).length || !file) {
      showErrors(found, `${countFields(found)} need${Object.keys(found).length === 1 ? "s" : ""} another look.`);
      return;
    }
    setFormError("");
    setSending(true);
    try {
      const body = await apiFetch<{ _id?: string }>("/api/project/create", { method: "POST", form: createForm(values, file) }, fetcher);
      const id = body.data?._id;
      (navigate ?? ((url: string) => window.location.assign(url)))(id ? `/project/${encodeURIComponent(id)}` : "/projects-list");
    } catch (err) {
      setSending(false);
      if (err instanceof ApiError && err.status === 401) {
        setFormError("Your session has ended. Sign in again in another tab, then send the form again; nothing you typed is lost.");
        return;
      }
      const fromServer = serverFieldErrors(err);
      if (err instanceof ApiError && err.code === "PROJECT_ALREADY_EXISTS") fromServer.project_name = err.message;
      if (Object.keys(fromServer).length) showErrors(fromServer, createErrorMessage(err));
      else setFormError(createErrorMessage(err));
    }
  }

  const current = WIZARD[step];

  return (
    <DashboardShell current="/projects/new" page="New project" account={account} support={support} privacyUrl={privacyUrl}>
      <div className="dash-wizard-head">
        <div className="dash-head">
          <h1 className="dash-title">New project</h1>
          <p className="dash-sub">The feasibility analyses start as soon as you create it.</p>
        </div>
        <ol className="dash-stepper" aria-label="Steps">
          {WIZARD.map((s, i) => {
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
        <form ref={formRef} className="dash-card dash-wizard" noValidate onSubmit={submit} aria-labelledby="wizard-step-title">
          <div className="dash-wizard-top">
            <p className="dash-wizard-count">
              Step {step + 1} of {WIZARD.length}
            </p>
            <h2 id="wizard-step-title" className="dash-card-title" ref={headingRef} tabIndex={-1}>
              {current.title}
            </h2>
            <p className="dash-card-sub">{current.sub}</p>
          </div>

          {formError && (
            <p id="form-error" className="dash-form-alert" role="alert">
              {formError}
            </p>
          )}

          <div className="dash-fields">
            {current.key === "project" && (
              <>
                <Row>
                  <TextField name="project_name" label="Project name" value={values.project_name} onChange={set("project_name")} error={errors.project_name} placeholder="e.g. Upper Tana reforestation" />
                  <SelectField name="project_type" label="Project type" value={values.project_type} onChange={set("project_type")} error={errors.project_type} options={PROJECT_TYPES} placeholder="Choose a type" />
                </Row>
                <Row>
                  <SelectField name="country" label="Country" value={values.country} onChange={set("country")} error={errors.country} options={COUNTRIES.map((c) => c.name)} placeholder="Choose a country" />
                  <SelectField name="project_size" label="Size" value={values.project_size} onChange={set("project_size")} error={errors.project_size} options={PROJECT_SIZES} placeholder="Choose a size" />
                </Row>
                <TextArea name="project_description" label="Description" hint="The project's goals and scope, in a few sentences." value={values.project_description} onChange={set("project_description")} error={errors.project_description} />
              </>
            )}

            {current.key === "land" && (
              <>
                <SelectField name="ownership_type" label="Ownership" value={values.ownership_type} onChange={set("ownership_type")} error={errors.ownership_type} options={OWNERSHIP_TYPES} placeholder="Choose the ownership" />
                <SelectField name="ownership_tenure_duration" label="Tenure" value={values.ownership_tenure_duration} onChange={set("ownership_tenure_duration")} error={errors.ownership_tenure_duration} options={TENURES} placeholder="Choose the tenure" />
                <SelectField name="legal_rights" label="Legal rights" value={values.legal_rights} onChange={set("legal_rights")} error={errors.legal_rights} options={LEGAL_RIGHTS} placeholder="Choose the rights" />
              </>
            )}

            {current.key === "contact" && (
              <>
                <Row>
                  <TextField name="full_name" label="Full name" value={values.full_name} onChange={set("full_name")} error={errors.full_name} autoComplete="name" />
                  <TextField name="email" label="Email" type="email" value={values.email} onChange={set("email")} error={errors.email} autoComplete="email" />
                </Row>
                <Row>
                  <Control name="phone" label="Phone" error={errors.phone}>
                    {(p) => (
                      <span className="dash-phone">
                        <select className="dash-input" aria-label="Country code" value={values.dial} onChange={set("dial")} autoComplete="tel-country-code">
                          {DIAL_CODES.map((c) => (
                            <option key={c.iso} value={c.iso}>
                              {`${flag(c.iso)} +${c.dial} ${c.name}`}
                            </option>
                          ))}
                        </select>
                        <input {...p} type="tel" className="dash-input" value={values.phone} onChange={set("phone")} maxLength={MAX_LENGTHS.phone} placeholder="712 345 678" autoComplete="tel-national" />
                      </span>
                    )}
                  </Control>
                  <TextField name="job_title" label="Job title" value={values.job_title} onChange={set("job_title")} error={errors.job_title} autoComplete="organization-title" />
                </Row>
                <Row>
                  <TextField name="company_name" label="Organisation" value={values.company_name} onChange={set("company_name")} error={errors.company_name} autoComplete="organization" />
                  <TextField name="company_website" label="Website" optional type="url" value={values.company_website} onChange={set("company_website")} error={errors.company_website} placeholder="https://" autoComplete="url" />
                </Row>
              </>
            )}

            {current.key === "boundary" && (
              <>
                <div className="dash-field">
                  <label
                    className={["dash-drop", dragging ? "is-over" : "", file && !errors.kml_file ? "has-file" : "", errors.kml_file ? "is-invalid" : ""].filter(Boolean).join(" ")}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                  >
                    <input
                      ref={fileInput}
                      name="kml_file"
                      type="file"
                      accept=".kml,.kmz"
                      className="dash-drop-input"
                      aria-label="Boundary file"
                      aria-invalid={errors.kml_file ? true : undefined}
                      aria-describedby="kml_file-error"
                      onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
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
                        <strong>Choose the boundary file</strong> or drop it here (.kml or .kmz, up to 20 MB)
                      </span>
                    )}
                  </label>
                  {file && (
                    <button
                      type="button"
                      className="dash-link dash-drop-clear"
                      onClick={() => {
                        chooseFile(null);
                        if (fileInput.current) fileInput.current.value = "";
                      }}
                    >
                      Remove the file
                    </button>
                  )}
                  <p className="dash-field-error" id="kml_file-error" hidden={!errors.kml_file}>
                    {errors.kml_file}
                  </p>
                </div>
                <TextArea name="project_detail" label="Notes for our team" optional hint="Methodology context, known constraints, anything we should know." value={values.project_detail} onChange={set("project_detail")} error={errors.project_detail} />
                <TextField name="callback_url" label="Callback URL" optional type="url" hint="For integrations: we call this https address when the analyses finish." value={values.callback_url} onChange={set("callback_url")} error={errors.callback_url} placeholder="https://" />
              </>
            )}

            {current.key === "review" && <Review values={values} file={file} onEdit={goTo} />}
          </div>

          <div className="dash-wizard-actions">
            {step === 0 ? (
              <Link className="dash-btn is-quiet" href="/projects-list">
                Cancel
              </Link>
            ) : (
              <button type="button" className="dash-btn is-quiet" onClick={() => goTo(step - 1)} disabled={sending}>
                Back
              </button>
            )}
            <button type="submit" className="dash-btn is-solid" disabled={sending}>
              {step < LAST ? "Continue" : sending ? "Creating the project…" : "Create project"}
            </button>
          </div>
        </form>

        <aside className="dash-stack is-side" aria-label="What happens next">
          <section className="dash-card">
            <h2 className="dash-card-title">What happens next</h2>
            <ol className="dash-next">
              {STEPS.map((s) => (
                <li key={s.key}>{STEP_NOTES[s.key] ?? s.label}</li>
              ))}
              <li>Your feasibility report, when every analysis is done.</li>
            </ol>
            <p className="dash-card-sub dash-next-help">
              Questions about the boundary or the rights? <a href={`mailto:${support}`}>Email our team</a>.
            </p>
          </section>
        </aside>
      </div>
    </DashboardShell>
  );
}

/** The last step: everything entered, by step, each with a way back to change it. */
function Review({ values, file, onEdit }: { values: NewProject; file: File | null; onEdit: (step: number) => void }) {
  const groups: { step: number; rows: [string, string][] }[] = [
    {
      step: 0,
      rows: [
        ["Project", values.project_name],
        ["Type", values.project_type],
        ["Country", values.country],
        ["Size", values.project_size],
        ["Description", values.project_description],
      ],
    },
    {
      step: 1,
      rows: [
        ["Ownership", values.ownership_type],
        ["Tenure", values.ownership_tenure_duration],
        ["Legal rights", values.legal_rights],
      ],
    },
    {
      step: 2,
      rows: [
        ["Contact", [values.full_name, values.job_title].filter((v) => v.trim()).join(", ")],
        ["Email", values.email],
        ["Phone", phoneNumber(values)],
        ["Organisation", [values.company_name, values.company_website].filter((v) => v.trim()).join(" · ")],
      ],
    },
    {
      step: 3,
      rows: [
        ["Boundary", file ? `${file.name} (${formatBytes(file.size)})` : ""],
        ["Notes", values.project_detail],
        ["Callback", values.callback_url],
      ],
    },
  ];
  return (
    <div className="dash-review">
      {groups.map((g) => (
        <section key={g.step} className="dash-review-group" aria-label={WIZARD[g.step].title}>
          <div className="dash-review-head">
            <h3>{WIZARD[g.step].title}</h3>
            <button type="button" className="dash-link" onClick={() => onEdit(g.step)} aria-label={`Edit ${WIZARD[g.step].title.toLowerCase()}`}>
              Edit
            </button>
          </div>
          <dl>
            {g.rows
              .filter(([, v]) => v.trim())
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

const STEP_NOTES: Record<string, string> = {
  Eligibility: "Eligibility: which parts of the area qualify.",
  LULC: "Land use and land cover, now and over time.",
  Topography: "Topography: elevation and slope.",
  Soil: "Soil: its carbon and texture.",
  Climatology: "Climate: rainfall and temperature.",
  Species: "Species suited to the site.",
  CarbonSequestration: "Carbon: the expected removals over the crediting period.",
};

function countFields(errs: FieldErrors): string {
  const n = Object.keys(errs).length;
  return n === 1 ? "1 field" : `${n} fields`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

// ── Form pieces ───────────────────────────────────────────────────────────────────────────────────────────────

function Row({ children }: { children: ReactNode }) {
  return <div className="dash-row">{children}</div>;
}

interface ControlProps {
  id: string;
  name: string;
  "aria-invalid"?: true;
  "aria-describedby": string;
}

function Control({
  name,
  label,
  optional,
  hint,
  error,
  children,
}: {
  name: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: (p: ControlProps) => ReactNode;
}) {
  const id = `field-${name}`;
  const describedBy = [hint ? `${id}-hint` : "", `${id}-error`].filter(Boolean).join(" ");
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
      {children({ id, name, "aria-describedby": describedBy, ...(error ? { "aria-invalid": true as const } : {}) })}
      <p className="dash-field-error" id={`${id}-error`} hidden={!error}>
        {error}
      </p>
    </div>
  );
}

type Change = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;

function TextField({
  name,
  label,
  value,
  onChange,
  error,
  type = "text",
  optional,
  hint,
  placeholder,
  autoComplete,
}: {
  name: keyof NewProject;
  label: string;
  value: string;
  onChange: Change;
  error?: string;
  type?: string;
  optional?: boolean;
  hint?: string;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <Control name={name} label={label} optional={optional} hint={hint} error={error}>
      {(p) => (
        <input {...p} type={type} className="dash-input" value={value} onChange={onChange} maxLength={MAX_LENGTHS[name]} placeholder={placeholder} autoComplete={autoComplete} />
      )}
    </Control>
  );
}

function TextArea({
  name,
  label,
  value,
  onChange,
  error,
  optional,
  hint,
}: {
  name: keyof NewProject;
  label: string;
  value: string;
  onChange: Change;
  error?: string;
  optional?: boolean;
  hint?: string;
}) {
  return (
    <Control name={name} label={label} optional={optional} hint={hint} error={error}>
      {(p) => <textarea {...p} className="dash-input" rows={3} value={value} onChange={onChange} maxLength={MAX_LENGTHS[name]} />}
    </Control>
  );
}

function SelectField({
  name,
  label,
  value,
  onChange,
  error,
  options,
  placeholder,
}: {
  name: keyof NewProject;
  label: string;
  value: string;
  onChange: Change;
  error?: string;
  options: readonly string[];
  placeholder: string;
}) {
  return (
    <Control name={name} label={label} error={error}>
      {(p) => (
        <select {...p} className="dash-input" value={value} onChange={onChange}>
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
    </Control>
  );
}
