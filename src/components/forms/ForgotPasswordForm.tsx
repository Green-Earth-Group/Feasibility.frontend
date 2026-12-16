"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { EMAIL_PATTERN, MESSAGES as LOGIN_MESSAGES } from "@/components/forms/LoginForm";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Honeypot, honeypotValue } from "@/components/ui/Honeypot";
import { TextInput } from "@/components/ui/TextInput";
import { ApiError, NETWORK_ERROR_MESSAGE, apiFetch } from "@/lib/api/client";

/**
 * "Forgot password?": a port of feasibility-earth-app/static/js/forgot_password.js and its template's form.
 * POST /api/auth/password-reset/request {email}; the backend answers the same for every address (and for a bot
 * that filled the hidden field), so the page only ever says "Check your email" with the backend's own words.
 */
export const FORGOT_MESSAGES = {
  failed: "We could not send a link just now. Please try again in a minute.",
} as const;

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const sentRef = useRef<HTMLDivElement>(null);
  const trapRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  useEffect(() => {
    if (sent !== null) sentRef.current?.focus();
  }, [sent]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEmailError(null);
    const value = email.trim();
    const problem = !value ? LOGIN_MESSAGES.emailMissing : !EMAIL_PATTERN.test(value) ? LOGIN_MESSAGES.emailInvalid : null;
    if (problem) {
      setEmailError(problem);
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const out = await apiFetch<unknown>("/api/auth/password-reset/request", {
        method: "POST",
        json: { email: value, turnstile: "", website_url: honeypotValue(trapRef.current) },
      });
      setSent(out.msg ?? "");
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setEmailError(LOGIN_MESSAGES.emailInvalid);
        emailRef.current?.focus();
      } else if (err instanceof ApiError && err.code === "NETWORK_ERROR") {
        setError(NETWORK_ERROR_MESSAGE);
      } else {
        setError((err instanceof ApiError && err.serverMessage) || FORGOT_MESSAGES.failed);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Alert tone="error" id="errorBanner" ref={errorRef} hidden={!error}>
        {error}
      </Alert>

      <form id="forgotForm" noValidate onSubmit={onSubmit} hidden={sent !== null}>
        <Honeypot ref={trapRef} />
        <Field label="Email address" id="email" error={emailError}>
          {(p) => (
            <TextInput
              {...p}
              ref={emailRef}
              type="email"
              name="email"
              placeholder="you@organisation.org"
              autoComplete="username"
              inputMode="email"
              maxLength={254}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <div className="auth-actions">
          <Button type="submit" variant="amber" block id="sendBtn" disabled={busy}>
            {busy ? "Sending…" : "Email me a reset link"}
          </Button>
        </div>
        <p className="auth-hint">
          Accounts made through an order have no password: use Email me a sign-in link on the{" "}
          <a href="/login">sign-in page</a>.
        </p>
      </form>

      <div className="auth-sent" id="sentPanel" tabIndex={-1} ref={sentRef} hidden={sent === null}>
        <h2>Check your email.</h2>
        <p id="sentMessage">{sent}</p>
      </div>
    </>
  );
}
