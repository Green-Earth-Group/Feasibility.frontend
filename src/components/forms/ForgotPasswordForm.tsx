"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { TextInput } from "@/components/ui/TextInput";
import { ApiError, apiFetch } from "@/lib/api/client";

/**
 * "Forgot your password?": a port of feasibility-earth-app/static/js/forgot_password.js. POST
 * /api/auth/password-reset/request; the backend answers the same for every address, so the answer is shown as sent.
 */
export const FORGOT_MESSAGES = {
  emailInvalid: "Enter an email address like name@example.org.",
  failed: "We could not send a link just now. Please try again in a minute.",
  unreachable: "We could not reach the server. Check your connection and try again.",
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
    // The old page's own check: something before an "@". The backend checks the rest (422).
    if (!value || value.indexOf("@") < 1) {
      setEmailError(FORGOT_MESSAGES.emailInvalid);
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const out = await apiFetch("/api/auth/password-reset/request", {
        method: "POST",
        json: { email: value, turnstile: "" },
      });
      setSent(out.msg ?? "");
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) setEmailError(FORGOT_MESSAGES.emailInvalid);
      else if (err instanceof ApiError && err.code === "NETWORK_ERROR") setError(FORGOT_MESSAGES.unreachable);
      else setError((err instanceof ApiError && err.serverMessage) || FORGOT_MESSAGES.failed);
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
        <Field label="Email address" id="email" error={emailError} linked={false}>
          {(p) => (
            <TextInput
              {...p}
              ref={emailRef}
              type="email"
              name="email"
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
            Email me a reset link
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
