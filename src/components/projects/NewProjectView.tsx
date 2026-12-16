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
  serverFieldErrors,
  validateProject,
} from "@/lib/projects";

/**
 * GET /projects/new: a new project on a page of its own (the backend's modal, grown up). The project, the land and
 * the rights over it, the person we talk to, the boundary file, and optional notes, with what happens next beside
 * the form. The contact starts as the signed-in account's name and email.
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

/** The order the fields appear in, so the first one to fix gets the focus. */
const FIELD_ORDER: NewProjectField[] = [
  "project_name",
  "project_type",
  "country",
  "project_size",
  "project_description",
  "ownership_type",
  "ownership_tenure_duration",
  "legal_rights",
  "full_name",
  "email",
  "phone",
  "job_title",
  "company_name",
  "company_website",
  "kml_file",
  "project_detail",
  "callback_url",
];

const DIAL_CODES = [...COUNTRIES].sort((a, b) => Number(a.dial) - Number(b.dial) || a.name.localeCompare(b.name));

export function NewProjectView({ support, privacyUrl, fetcher, navigate }: NewProjectViewProps) {
  const account = useAccount(fetcher);
  const [values, setValues] = useState<NewProject>(EMPTY_PROJECT);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // The contact starts as the signed-in person, unless they have typed something already.
  useEffect(() => {
    if (!account) return;
    setValues((v) => ({ ...v, full_name: v.full_name || account.name, email: v.email || account.email }));
  }, [account]);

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

  function focusFirst(errs: FieldErrors) {
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (!first) return;
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const found = validateProject(values, file);
    setErrors(found);
    if (Object.keys(found).length || !file) {
      setFormError(`${countFields(found)} need${Object.keys(found).length === 1 ? "s" : ""} another look. They are marked below.`);
      focusFirst(found);
      return;
    }
    setFormError("");
    setSending(true);
    try {
      const body = await apiFetch<{ _id?: string }>("/api/project/create", { method: "POST", form: createForm(values, file) }, fetcher);
      const id = body.data?._id;
      (navigate ?? ((url: string) => window.location.assign(url)))(id ? `/project/${encodeURIComponent(id)}` : "/projects-list");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setFormError("Your session has ended. Sign in again in another tab, then send the form again; nothing you typed is lost.");
        setSending(false);
        return;
      }
      const fromServer = serverFieldErrors(err);
      if (err instanceof ApiError && err.code === "PROJECT_ALREADY_EXISTS") fromServer.project_name = err.message;
      setErrors(fromServer);
      setFormError(createErrorMessage(err));
      focusFirst(fromServer);
      setSending(false);
    }
  }

  return (
    <DashboardShell current="/projects/new" page="New project" account={account} support={support} privacyUrl={privacyUrl}>
      <div className="dash-head">
        <p className="dash-back">
          <Link className="dash-link" href="/projects-list">
            ← All projects
          </Link>
        </p>
        <h1 className="dash-title">New project</h1>
        <p className="dash-sub">Tell us about the land and upload its boundary. The feasibility analyses start as soon as you send it.</p>
      </div>

      <div className="dash-grid is-form">
        <form ref={formRef} className="dash-form" noValidate onSubmit={submit} aria-describedby={formError ? "form-error" : undefined}>
          {formError && (
            <div id="form-error" className="dash-card dash-form-alert" role="alert">
              {formError}
            </div>
          )}

          <FormSection title="The project" sub="What you plan to do, and where.">
            <Row>
              <TextField name="project_name" label="Project name" value={values.project_name} onChange={set("project_name")} error={errors.project_name} placeholder="e.g. Upper Tana reforestation" />
              <SelectField name="project_type" label="Project type" value={values.project_type} onChange={set("project_type")} error={errors.project_type} options={PROJECT_TYPES} placeholder="Choose a type" />
            </Row>
            <Row>
              <SelectField
                name="country"
                label="Country"
                value={values.country}
                onChange={set("country")}
                error={errors.country}
                options={COUNTRIES.map((c) => c.name)}
                placeholder="Choose a country"
              />
              <SelectField name="project_size" label="Size" value={values.project_size} onChange={set("project_size")} error={errors.project_size} options={PROJECT_SIZES} placeholder="Choose a size" />
            </Row>
            <TextArea
              name="project_description"
              label="Description"
              hint="The project's goals and scope, in a few sentences."
              value={values.project_description}
              onChange={set("project_description")}
              error={errors.project_description}
            />
          </FormSection>

          <FormSection title="Land and rights" sub="Who holds the land, and on what terms.">
            <Row>
              <SelectField name="ownership_type" label="Ownership" value={values.ownership_type} onChange={set("ownership_type")} error={errors.ownership_type} options={OWNERSHIP_TYPES} placeholder="Choose the ownership" />
              <SelectField name="ownership_tenure_duration" label="Tenure" value={values.ownership_tenure_duration} onChange={set("ownership_tenure_duration")} error={errors.ownership_tenure_duration} options={TENURES} placeholder="Choose the tenure" />
            </Row>
            <Row>
              <SelectField name="legal_rights" label="Legal rights" value={values.legal_rights} onChange={set("legal_rights")} error={errors.legal_rights} options={LEGAL_RIGHTS} placeholder="Choose the rights" />
              <span />
            </Row>
          </FormSection>

          <FormSection title="Contact" sub="Who we talk to about this project. We use these details only for this study.">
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
          </FormSection>

          <FormSection title="Boundary" sub="The project area as a KML or KMZ file, up to 20 MB. Draw it in Google Earth, QGIS or similar.">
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
                  <strong>Choose a file</strong> or drop it here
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
          </FormSection>

          <FormSection title="More details" sub="Optional.">
            <TextArea name="project_detail" label="Notes for our team" optional hint="Methodology context, known constraints, anything we should know." value={values.project_detail} onChange={set("project_detail")} error={errors.project_detail} />
            <TextField name="callback_url" label="Callback URL" optional type="url" hint="For integrations: we call this https address when the analyses finish." value={values.callback_url} onChange={set("callback_url")} error={errors.callback_url} placeholder="https://" />
          </FormSection>

          <div className="dash-form-actions">
            <Link className="dash-btn is-quiet" href="/projects-list">
              Cancel
            </Link>
            <button type="submit" className="dash-btn is-solid" disabled={sending}>
              {sending ? "Creating the project…" : "Create project"}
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
          </section>
          <section className="dash-card">
            <h2 className="dash-card-title">Questions?</h2>
            <p className="dash-card-sub">
              Not sure about the boundary or the rights? <a href={`mailto:${support}`}>Email our team</a>.
            </p>
          </section>
        </aside>
      </div>
    </DashboardShell>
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

function FormSection({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <fieldset className="dash-card dash-fieldset">
      <legend className="dash-card-title">{title}</legend>
      {sub && <p className="dash-card-sub">{sub}</p>}
      <div className="dash-fields">{children}</div>
    </fieldset>
  );
}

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
      {(p) => <textarea {...p} className="dash-input" rows={4} value={value} onChange={onChange} maxLength={MAX_LENGTHS[name]} />}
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
