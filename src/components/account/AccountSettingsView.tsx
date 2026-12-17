"use client";

import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ApiError, GENERIC_ERROR_MESSAGE, apiFetch } from "@/lib/api/client";
import { type Account, readAccount } from "@/lib/dashboard";

/**
 * GET /account: the signed-in holder's own settings. Their name (PATCH /api/auth/me), their email shown but not
 * editable (it is the sign-in address: support changes it), and their password (POST /api/auth/verify-password,
 * then POST /api/auth/change-password: the current one first; every other session ends, this browser stays signed in). The backend checks the session,
 * the Origin and the password policy again (ISO/IEC 27001:2022 A.5.15, A.5.17, A.8.5); the page never keeps a
 * password after the request (GDPR Art. 32).
 */
export interface AccountSettingsViewProps {
  role: "client" | "customer";
  support: string;
  privacyUrl: string;
  fetcher?: typeof fetch;
}

/** The backend's limits (src/utils/accounts.py NAME_MAX; password_reset.MIN_LENGTH and MAX_BYTES). */
export const NAME_MAX = 60;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX_BYTES = 72;

const SIGN_IN_AGAIN = `/login?next=${encodeURIComponent("/account/settings")}`;

type Load = { state: "loading" } | { state: "error" } | { state: "ready" };

export function AccountSettingsView({ role, support, privacyUrl, fetcher }: AccountSettingsViewProps) {
  const [account, setAccount] = useState<Account | null>(null);
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const fetchAccount = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      const body = await apiFetch("/api/auth/me", {}, fetcher);
      const read = readAccount(body.data);
      setAccount(read);
      setLoad(read ? { state: "ready" } : { state: "error" });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(SIGN_IN_AGAIN);
        return;
      }
      setLoad({ state: "error" });
    }
  }, [fetcher]);

  useEffect(() => {
    void fetchAccount();
  }, [fetchAccount]);

  return (
    <DashboardShell current="/account/settings" page="Your account" account={account} support={support} privacyUrl={privacyUrl} menu={role}>
      <div className="dash-head">
        <h1 className="dash-title">Your account</h1>
        <p className="dash-sub">Your name and your password</p>
      </div>

      {load.state === "loading" && (
        <div className="dash-skeleton" aria-busy="true">
          <span className="fe-visually-hidden">Loading your account…</span>
          <div className="dash-card is-ghost" />
          <div className="dash-card is-ghost" />
        </div>
      )}

      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load your account just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void fetchAccount()}>
            Try again
          </button>
        </div>
      )}

      {load.state === "ready" && account && (
        <div className="dash-settings">
          <NameForm account={account} support={support} fetcher={fetcher} onSaved={setAccount} />
          <PasswordForm fetcher={fetcher} />
        </div>
      )}
    </DashboardShell>
  );
}

// ── Name ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function NameForm({ account, support, fetcher, onSaved }: { account: Account; support: string; fetcher?: typeof fetch; onSaved: (a: Account) => void }) {
  const [first, setFirst] = useState(account.firstName);
  const [last, setLast] = useState(account.lastName);
  const [busy, setBusy] = useState(false);
  const [firstError, setFirstError] = useState("");
  const [alert, setAlert] = useState("");
  const [saved, setSaved] = useState(false);
  const unchanged = first.trim() === account.firstName && last.trim() === account.lastName;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    setAlert("");
    if (!first.trim()) {
      setFirstError("Enter your first name.");
      return;
    }
    setFirstError("");
    setBusy(true);
    try {
      const body = await apiFetch("/api/auth/me", { method: "PATCH", json: { first_name: first, last_name: last } }, fetcher);
      const updated = readAccount(body.data);
      if (updated) {
        onSaved(updated);
        setFirst(updated.firstName);
        setLast(updated.lastName);
      }
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(SIGN_IN_AGAIN);
        return;
      }
      if (err instanceof ApiError && err.code === "NAME_INVALID") setFirstError(err.message);
      else setAlert(err instanceof ApiError ? err.message : GENERIC_ERROR_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="dash-card dash-settings-card" onSubmit={submit} noValidate aria-labelledby="account-details-title">
      <h2 className="dash-card-title" id="account-details-title">
        Your details
      </h2>
      <div className="dash-settings-row">
        <Field id="account-first" label="First name" error={firstError}>
          {(p) => <input {...p} className="dash-input" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={NAME_MAX} autoComplete="given-name" required />}
        </Field>
        <Field id="account-last" label="Last name" optional>
          {(p) => <input {...p} className="dash-input" value={last} onChange={(e) => setLast(e.target.value)} maxLength={NAME_MAX} autoComplete="family-name" />}
        </Field>
      </div>
      <dl className="dash-settings-fact">
        <dt>Email</dt>
        <dd>{account.email}</dd>
      </dl>
      <p className="dash-hint">
        This is the address you sign in with. To change it, write to <a href={`mailto:${support}`}>{support}</a>.
      </p>
      {alert && (
        <p className="dash-form-alert" role="alert">
          {alert}
        </p>
      )}
      <div className="dash-settings-actions">
        <p className="dash-form-ok" role="status">
          {saved ? "Your name was saved." : ""}
        </p>
        <button type="submit" className="dash-btn is-solid" disabled={busy || unchanged}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

// ── Password ─────────────────────────────────────────────────────────────────────────────────────────────────────

type PasswordErrors = Partial<Record<"current" | "next" | "confirm", string>>;

/** What the browser can check before asking the server (which checks it all again). */
export function passwordErrors(current: string, next: string, confirm: string): PasswordErrors {
  const errors: PasswordErrors = {};
  if (!current) errors.current = "Enter your current password.";
  if (!next) errors.next = "Enter a new password.";
  else if (next.length < PASSWORD_MIN) errors.next = `Use at least ${PASSWORD_MIN} characters.`;
  else if (new TextEncoder().encode(next).length > PASSWORD_MAX_BYTES) errors.next = `Use at most ${PASSWORD_MAX_BYTES} bytes (about ${PASSWORD_MAX_BYTES} letters).`;
  else if (current && next === current) errors.next = "Choose a password you have not used before: it is the same as your current one.";
  if (next && confirm !== next) errors.confirm = "The two new passwords are not the same.";
  return errors;
}

function PasswordForm({ fetcher }: { fetcher?: typeof fetch }) {
  // Two steps: the current password, checked by the server (POST /api/auth/verify-password); then, with that part
  // hidden, the new one. The current password stays in this form's memory only until the change, a cancel or a
  // reload, and the change sends it again: passing the first step grants nothing on its own.
  const [step, setStep] = useState<"current" | "new">("current");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [alert, setAlert] = useState<ReactNode>("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const firstRender = useRef(true);

  // Each step starts with the cursor in its first box (not on the page's first load).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    document.getElementById(step === "new" ? "account-new" : "account-current")?.focus();
  }, [step]);

  function reset(to: "current" | "new" = "current") {
    if (to === "current") setCurrent("");
    setNext("");
    setConfirm("");
    setStep(to);
  }

  /** The answers both steps share; true when the error was handled here. */
  function failed(err: unknown) {
    if (!(err instanceof ApiError)) return setAlert(GENERIC_ERROR_MESSAGE);
    if (err.status === 401) return window.location.assign(SIGN_IN_AGAIN);
    if (err.code === "CURRENT_PASSWORD_WRONG") {
      reset("current");
      return setErrors({ current: err.message });
    }
    if (err.code === "PASSWORD_POLICY") return setErrors({ next: err.message });
    if (err.code === "NO_PASSWORD_SET") {
      return setAlert(
        <>
          You sign in with an emailed link, so there is no password to change. <a href="/forgot-password">Set a password</a> instead.
        </>,
      );
    }
    if (err.status === 429) reset("current");
    setAlert(err.message);
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setDone(false);
    setAlert("");
    if (!current) return setErrors({ current: "Enter your current password." });
    setErrors({});
    setBusy(true);
    try {
      await apiFetch("/api/auth/verify-password", { method: "POST", json: { current_password: current } }, fetcher);
      setStep("new");
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  }

  async function change(e: FormEvent) {
    e.preventDefault();
    setAlert("");
    const found = passwordErrors(current, next, confirm);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await apiFetch("/api/auth/change-password", { method: "POST", json: { current_password: current, new_password: next } }, fetcher);
      reset("current");
      setDone(true);
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    reset("current");
    setErrors({});
    setAlert("");
  }

  const alertBox = alert && (
    <p className="dash-form-alert" role="alert">
      {alert}
    </p>
  );

  return (
    <form className="dash-card dash-settings-card" onSubmit={step === "current" ? verify : change} noValidate aria-labelledby="account-password-title">
      <h2 className="dash-card-title" id="account-password-title">
        Password
      </h2>
      {step === "current" ? (
        <>
          <p className="dash-card-sub">First, enter your current password.</p>
          <Field id="account-current" label="Current password" error={errors.current}>
            {(p) => <PasswordInput {...p} value={current} onChange={setCurrent} autoComplete="current-password" />}
          </Field>
          {alertBox}
          <div className="dash-settings-actions">
            <p className="dash-form-ok" role="status">
              {done ? "Your password was changed. You were signed out everywhere else." : ""}
            </p>
            <button type="submit" className="dash-btn is-solid" disabled={busy}>
              {busy ? "Checking…" : "Continue"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="dash-card-sub">Choose a new password. Changing it signs you out on every other device; you stay signed in here.</p>
          <Field id="account-new" label="New password" hint={`At least ${PASSWORD_MIN} characters. Not your email address.`} error={errors.next}>
            {(p) => <PasswordInput {...p} value={next} onChange={setNext} autoComplete="new-password" />}
          </Field>
          <Field id="account-confirm" label="New password, again" error={errors.confirm}>
            {(p) => <PasswordInput {...p} value={confirm} onChange={setConfirm} autoComplete="new-password" />}
          </Field>
          {alertBox}
          <div className="dash-settings-actions">
            <button type="button" className="dash-btn is-quiet" onClick={cancel} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="dash-btn is-solid" disabled={busy}>
              {busy ? "Changing…" : "Change password"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

// ── A password box with a button that shows or hides what was typed ───────────────────────────────────────────────

function PasswordInput({ value, onChange, autoComplete, ...p }: ControlProps & { value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="dash-password">
      <input
        {...p}
        type={shown ? "text" : "password"}
        className="dash-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={200}
        autoComplete={autoComplete}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        required
      />
      <button type="button" className="dash-password-toggle" aria-pressed={shown} aria-controls={p.id} onClick={() => setShown((v) => !v)}>
        <svg className="dash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 20L20 4" />}
        </svg>
        <span className="fe-visually-hidden">Show password</span>
      </button>
    </div>
  );
}

// ── A labelled control with its hint and error ───────────────────────────────────────────────────────────────────

interface ControlProps {
  id: string;
  "aria-describedby": string;
  "aria-invalid"?: true;
}

function Field({ id, label, optional, hint, error, children }: { id: string; label: string; optional?: boolean; hint?: string; error?: string; children: (p: ControlProps) => ReactNode }) {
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
      {children({ id, "aria-describedby": describedBy, ...(error ? { "aria-invalid": true as const } : {}) })}
      <p className="dash-field-error" id={`${id}-error`} hidden={!error}>
        {error}
      </p>
    </div>
  );
}
