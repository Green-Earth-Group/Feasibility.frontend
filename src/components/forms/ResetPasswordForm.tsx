"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { ApiError, apiFetch } from "@/lib/api/client";

/**
 * "Choose a new password": a port of feasibility-earth-app/static/js/reset_password.js.
 * The token comes in the address's fragment (/reset-password#token=…, never sent to a server; ?token= too, for
 * old links) and is removed from the address bar at once. Only the submit uses it up:
 * POST /api/auth/password-reset/confirm {token, new_password}.
 */
export const RESET_MESSAGES = {
  tooShort: "Use at least 12 characters.",
  notSame: "The two passwords are not the same.",
  policy: "That password does not meet the rules.",
  badLink: "It may have expired or been used already.",
  failed: "We could not change the password just now. Please try again.",
  unreachable: "We could not reach the server. Check your connection and try again.",
} as const;

export const MIN_LENGTH = 12;
export const MAX_LENGTH = 72;

export function readResetToken(hash: string, search: string): string {
  return new URLSearchParams(hash.replace(/^#/, "")).get("token") || new URLSearchParams(search).get("token") || "";
}

type View = "loading" | "form" | "done" | "bad";

export function ResetPasswordForm() {
  const [view, setView] = useState<View>("loading");
  const [token, setToken] = useState("");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [badMessage, setBadMessage] = useState<string>(RESET_MESSAGES.badLink);
  const [busy, setBusy] = useState(false);

  const firstRef = useRef<HTMLInputElement>(null);
  const secondRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const badRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const found = readResetToken(window.location.hash, window.location.search);
    if (window.location.search || window.location.hash) window.history.replaceState(null, "", "/reset-password");
    setToken(found);
    setView(found ? "form" : "bad");
  }, []);

  useEffect(() => {
    if (view === "form") firstRef.current?.focus();
    if (view === "done") doneRef.current?.focus();
    if (view === "bad") badRef.current?.focus();
  }, [view]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  function fieldFail(msg: string, focus: HTMLInputElement | null) {
    setFieldError(msg);
    focus?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldError(null);
    if (first.length < MIN_LENGTH) return fieldFail(RESET_MESSAGES.tooShort, firstRef.current);
    if (first !== second) return fieldFail(RESET_MESSAGES.notSame, secondRef.current);
    setBusy(true);
    try {
      await apiFetch("/api/auth/password-reset/confirm", { method: "POST", json: { token, new_password: first } });
      setFirst("");
      setSecond("");
      setView("done");
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      if (err.status === 422 && err.code === "PASSWORD_POLICY") {
        fieldFail(err.serverMessage || RESET_MESSAGES.policy, firstRef.current);
      } else if (err.status === 400) {
        setBadMessage(err.serverMessage || RESET_MESSAGES.badLink);
        setView("bad");
      } else if (err.code === "NETWORK_ERROR") {
        setError(RESET_MESSAGES.unreachable);
      } else {
        setError(err.serverMessage || RESET_MESSAGES.failed);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <noscript>
        <p>Turn on JavaScript to choose a new password.</p>
      </noscript>
      <Alert tone="error" id="errorBanner" ref={errorRef} hidden={!error}>
        {error}
      </Alert>
      <form id="resetForm" noValidate onSubmit={onSubmit} hidden={view !== "form"}>
        {/* For password managers: which account the new password belongs to. */}
        <input type="text" name="username" autoComplete="username" hidden aria-hidden="true" tabIndex={-1} />
        <div className="fe-field">
          <label htmlFor="newPassword">New password</label>
          <TextInput
            ref={firstRef}
            type="password"
            id="newPassword"
            name="new_password"
            autoComplete="new-password"
            minLength={MIN_LENGTH}
            maxLength={MAX_LENGTH}
            required
            value={first}
            onChange={(e) => setFirst(e.target.value)}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby="fieldError"
          />
        </div>
        <div className="fe-field">
          <label htmlFor="confirmPassword">Repeat the new password</label>
          <TextInput
            ref={secondRef}
            type="password"
            id="confirmPassword"
            name="confirm_password"
            autoComplete="new-password"
            minLength={MIN_LENGTH}
            maxLength={MAX_LENGTH}
            required
            value={second}
            onChange={(e) => setSecond(e.target.value)}
            aria-describedby="fieldError"
          />
          <p className="fe-field-error" id="fieldError" hidden={!fieldError}>
            {fieldError}
          </p>
        </div>
        <div className="auth-actions">
          <Button type="submit" variant="amber" block id="saveBtn" disabled={busy}>
            Change password
          </Button>
        </div>
      </form>

      <div className="auth-sent" id="doneState" tabIndex={-1} ref={doneRef} hidden={view !== "done"}>
        <h2>Your password was changed.</h2>
        <p>You were signed out everywhere. Sign in with your new password.</p>
        <div className="auth-actions">
          <ButtonLink href="/login" variant="primary" block>
            Sign in
          </ButtonLink>
        </div>
      </div>

      <div className="auth-sent" id="badState" tabIndex={-1} ref={badRef} hidden={view !== "bad"}>
        <h2>This link does not work.</h2>
        <p id="badMessage">{badMessage}</p>
        <div className="auth-actions">
          <ButtonLink href="/forgot-password" variant="primary" block>
            Ask for a new link
          </ButtonLink>
        </div>
      </div>
    </>
  );
}
