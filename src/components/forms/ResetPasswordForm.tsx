"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { ApiError, NETWORK_ERROR_MESSAGE, apiFetch } from "@/lib/api/client";

/**
 * "Choose a new password": a port of feasibility-earth-app/static/js/reset_password.js and its template's form.
 * Opening the page changes nothing. The token is read from the address fragment (#token=, which a browser never
 * sends to a server; a link issued before that change carried ?token=), and the address is at once replaced by
 * plain /reset-password, so the token is kept in memory only. Only a submit POSTs /api/auth/password-reset/confirm
 * {token, new_password}. The password goes to the server and is never stored in the browser.
 */
export const RESET_MESSAGES = {
  tooShort: "Use at least 12 characters.",
  notSame: "The two passwords are not the same.",
  policy: "That password does not meet the rules.",
  badLink: "It may have expired or been used already.",
  failed: "We could not change the password just now. Please try again.",
} as const;

export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 72;

type State = "loading" | "form" | "done" | "bad";

export function readResetToken(location: Pick<Location, "hash" | "search">): string {
  const fromHash = new URLSearchParams(location.hash.replace(/^#/, "")).get("token");
  return fromHash || new URLSearchParams(location.search).get("token") || "";
}

export function ResetPasswordForm() {
  const [state, setState] = useState<State>("loading");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [badMessage, setBadMessage] = useState<string>(RESET_MESSAGES.badLink);
  const [busy, setBusy] = useState(false);

  const token = useRef("");
  const firstRef = useRef<HTMLInputElement>(null);
  const secondRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const badRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    token.current = readResetToken(window.location);
    if (window.location.search || window.location.hash) window.history.replaceState(null, "", "/reset-password");
    setState(token.current ? "form" : "bad");
  }, []);

  useEffect(() => {
    if (state === "form") firstRef.current?.focus();
    else if (state === "done") doneRef.current?.focus();
    else if (state === "bad") badRef.current?.focus();
  }, [state]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldError(null);
    if (first.length < MIN_PASSWORD) {
      setFieldError(RESET_MESSAGES.tooShort);
      firstRef.current?.focus();
      return;
    }
    if (first !== second) {
      setFieldError(RESET_MESSAGES.notSame);
      secondRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await apiFetch<unknown>("/api/auth/password-reset/confirm", {
        method: "POST",
        json: { token: token.current, new_password: first },
      });
      setFirst("");
      setSecond("");
      token.current = "";
      setState("done");
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && err.code === "PASSWORD_POLICY") {
        setFieldError(err.serverMessage || RESET_MESSAGES.policy);
        firstRef.current?.focus();
      } else if (err instanceof ApiError && err.status === 400) {
        setBadMessage(err.serverMessage || RESET_MESSAGES.badLink);
        setState("bad");
      } else if (err instanceof ApiError && err.code === "NETWORK_ERROR") {
        setError(NETWORK_ERROR_MESSAGE);
      } else {
        setError((err instanceof ApiError && err.serverMessage) || RESET_MESSAGES.failed);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div aria-live="polite">
      <noscript>
        <p>Turn on JavaScript to choose a new password.</p>
      </noscript>
      <Alert tone="error" id="errorBanner" ref={errorRef} hidden={!error}>
        {error}
      </Alert>

      <form id="resetForm" noValidate onSubmit={onSubmit} hidden={state !== "form"}>
        {/* Lets a password manager file the new password under the right account. */}
        <input type="text" name="username" autoComplete="username" hidden aria-hidden="true" tabIndex={-1} />
        <div className="fe-field">
          <label htmlFor="newPassword">New password</label>
          <PasswordInput
            ref={firstRef}
            id="newPassword"
            name="new_password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            maxLength={MAX_PASSWORD}
            required
            value={first}
            onChange={(e) => setFirst(e.target.value)}
          />
        </div>
        <div className="fe-field">
          <label htmlFor="confirmPassword">Repeat the new password</label>
          <PasswordInput
            ref={secondRef}
            id="confirmPassword"
            name="confirm_password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            maxLength={MAX_PASSWORD}
            required
            aria-describedby="fieldError"
            {...(fieldError ? { "aria-invalid": true } : {})}
            value={second}
            onChange={(e) => setSecond(e.target.value)}
          />
          <p className="fe-field-error" id="fieldError" hidden={!fieldError}>
            {fieldError}
          </p>
        </div>
        <div className="auth-actions">
          <Button type="submit" variant="amber" block id="saveBtn" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </Button>
        </div>
      </form>

      <div className="auth-sent" id="doneState" tabIndex={-1} ref={doneRef} hidden={state !== "done"}>
        <h2>Your password was changed.</h2>
        <p>You were signed out everywhere. Sign in with your new password.</p>
        <div className="auth-actions">
          <a className="fe-btn fe-btn-primary fe-btn-block" href="/login">
            Sign in
          </a>
        </div>
      </div>

      <div className="auth-sent" id="badState" tabIndex={-1} ref={badRef} hidden={state !== "bad"}>
        <h2>This link does not work.</h2>
        <p id="badMessage">{badMessage}</p>
        <div className="auth-actions">
          <a className="fe-btn fe-btn-primary fe-btn-block" href="/forgot-password">
            Ask for a new link
          </a>
        </div>
      </div>
    </div>
  );
}
