"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TextInput } from "@/components/ui/TextInput";
import { Turnstile, type TurnstileHandle } from "@/components/ui/Turnstile";
import { ApiError, NETWORK_ERROR_MESSAGE, apiFetch } from "@/lib/api/client";

/**
 * The sign-in form: a port of feasibility-earth-app/static/js/login.js and the form in templates/login.html.
 * One <form> holds the address and the password, so password managers pair them. Two modes, one shown at a time:
 * 1. link ("Email me a sign-in link", primary while links can be sent): POST /api/auth/magic-link/request; the
 *    answer is the same for every address, so it is always shown as sent.
 * 2. password ("Sign in"; the only mode while links are off, and opened first for ?notice=staff): POST
 *    /api/auth/login, then on to `nextPath`.
 * The sign-in itself is the backend's httpOnly cookie; no token is kept in browser storage.
 */
export const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export const MESSAGES = {
  emailMissing: "Enter your email address.",
  emailInvalid: "Enter an email address like name@example.org.",
  passwordMissing: "Enter your password.",
  noMatch: "That email and password do not match an account.",
  linkFailed: "We could not send a link just now. Please try again in a minute.",
  toPassword: "Sign in with a password",
  toLink: "Email me a sign-in link instead",
} as const;

const LINK_ERRORS_ON: Record<string, string> = {
  link_invalid: "That link has expired or was already used. Ask for a new one below.",
  magic_link_invalid: "That sign-in link has already been used or has expired. Ask for a new one below.",
  report_link_invalid: "That report link has expired. Sign in to download the report.",
};
const LINK_ERRORS_OFF: Record<string, string> = {
  link_invalid: "That link no longer works.",
  magic_link_invalid: "That link no longer works.",
  report_link_invalid: "That report link has expired. Sign in to download the report.",
};

export function linkErrorMessage(reason: string | null | undefined, linksOn: boolean): string | null {
  if (!reason) return null;
  return (linksOn ? LINK_ERRORS_ON : LINK_ERRORS_OFF)[reason] ?? null;
}

interface LoginData {
  _id: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string;
  role?: string;
}

export interface LoginFormProps {
  linksOn: boolean;
  /** ?notice= (only "staff" changes the form: the password mode opens first). */
  notice?: string | null;
  /** ?error= from an old link. */
  linkError?: string | null;
  /** Where a password sign-in leads (already checked with signInReturn). */
  nextPath: string;
  /** The `next` a sign-in link carries, when one was asked for. */
  linkNext?: string;
  /** The spam check's site key, when the backend's login page shows one (only with sign-in links on). */
  turnstileSiteKey?: string;
  /** The page's CSP nonce, for the spam check's script. */
  nonce?: string;
  /** Leaves the page after a sign-in; replaceable in tests. */
  navigate?: (path: string) => void;
}

/** Identity only, for the workspace's account menu (as login.js kept it). The sign-in is the httpOnly cookie. */
function rememberIdentity(data: LoginData, remember: boolean) {
  try {
    const store = remember ? window.localStorage : window.sessionStorage;
    store.setItem("user_id", data._id);
    store.setItem("user_role", data.role ?? "");
    store.setItem("user_email", data.email ?? "");
    store.setItem("user_name", [data.firstName, data.lastName].filter(Boolean).join(" ").trim());
  } catch {
    /* storage refused (private mode): the menu just shows less */
  }
}

export function LoginForm({
  linksOn,
  notice,
  linkError,
  nextPath,
  linkNext,
  turnstileSiteKey = "",
  nonce,
  navigate = (p) => window.location.assign(p),
}: LoginFormProps) {
  const turnstile = useRef<TurnstileHandle>(null);
  const [token, setToken] = useState("");
  // login.js resets the widget after a refused request, on "Use another address" and when the link mode shows again.
  const resetTurnstile = () => {
    setToken("");
    turnstile.current?.reset();
  };
  const [passwordMode, setPasswordMode] = useState(!linksOn || notice === "staff");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(() => linkErrorMessage(linkError, linksOn));
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const sentRef = useRef<HTMLDivElement>(null);
  const focusError = useRef(false);

  const showPassword = !linksOn || passwordMode;

  useEffect(() => {
    // Tokens an earlier version of the old page saved; the sign-in is a cookie now.
    for (const k of ["access_token", "refresh_token"]) {
      try {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      } catch {
        /* ignore */
      }
    }
    // An address handed over by the /link page, then forgotten.
    try {
      const handed = sessionStorage.getItem("fe_login_email");
      if (handed) {
        setEmail(handed);
        sessionStorage.removeItem("fe_login_email");
      }
    } catch {
      /* ignore */
    }
    // Drop ?error= and ?notice= so a reload does not repeat them.
    const params = new URLSearchParams(window.location.search);
    if (params.has("error") || params.has("notice")) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  useEffect(() => {
    if (error && focusError.current) {
      errorRef.current?.focus();
      focusError.current = false;
    }
  }, [error]);

  useEffect(() => {
    if (sent !== null) sentRef.current?.focus();
  }, [sent]);

  function showError(msg: string) {
    focusError.current = true;
    setError(msg);
  }

  function clearErrors() {
    setError(null);
    setEmailError(null);
  }

  function validEmail(): string | null {
    const value = email.trim();
    const msg = !value ? MESSAGES.emailMissing : !EMAIL_PATTERN.test(value) ? MESSAGES.emailInvalid : null;
    if (msg) {
      setEmailError(msg);
      emailRef.current?.focus();
      return null;
    }
    return value;
  }

  async function sendLink() {
    const address = validEmail();
    if (!address) return;
    setBusy(true);
    try {
      const out = await apiFetch<unknown>("/api/auth/magic-link/request", {
        method: "POST",
        json: { email: address, turnstile: token, ...(linkNext ? { next: linkNext } : {}) },
      });
      setSent(out.msg ?? "");
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setEmailError(MESSAGES.emailInvalid);
        emailRef.current?.focus();
      } else if (err instanceof ApiError && err.code === "NETWORK_ERROR") {
        showError(NETWORK_ERROR_MESSAGE);
      } else {
        showError((err instanceof ApiError && err.serverMessage) || MESSAGES.linkFailed);
        resetTurnstile();
      }
    } finally {
      setBusy(false);
    }
  }

  async function passwordSignIn() {
    const address = validEmail();
    if (!address) return;
    if (!password) {
      setError(MESSAGES.passwordMissing); // shown, but focus goes to the password, as login.js did
      passwordRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const out = await apiFetch<LoginData>("/api/auth/login", {
        method: "POST",
        json: { email: address, password, role: "user", remember },
      });
      if (out.data) rememberIdentity(out.data, remember);
      navigate(nextPath);
    } catch (err) {
      if (err instanceof ApiError && err.code === "NETWORK_ERROR") showError(NETWORK_ERROR_MESSAGE);
      else showError((err instanceof ApiError && err.serverMessage) || MESSAGES.noMatch);
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    clearErrors();
    if (showPassword) void passwordSignIn();
    else void sendLink();
  }

  function onEmailKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // In password mode, Enter in the address moves on to an empty password rather than submitting.
    if (e.key === "Enter" && showPassword && !password) {
      e.preventDefault();
      passwordRef.current?.focus();
    }
  }

  function toggleMode() {
    const next = !passwordMode;
    clearErrors();
    setPasswordMode(next);
    if (!next) resetTurnstile();
    requestAnimationFrame(() => (next && email.trim() ? passwordRef.current : emailRef.current)?.focus());
  }

  return (
    <>
      <Alert tone="error" id="errorBanner" ref={errorRef} hidden={!error}>
        {error}
      </Alert>

      <form id="signinForm" noValidate onSubmit={onSubmit} hidden={sent !== null}>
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
              onKeyDown={onEmailKeyDown}
            />
          )}
        </Field>

        <div id="linkPanel" hidden={showPassword}>
          {turnstileSiteKey && linksOn && (
            <Turnstile
              ref={turnstile}
              className="auth-turnstile"
              siteKey={turnstileSiteKey}
              action="signin"
              nonce={nonce}
              onToken={setToken}
              onExpired={() => setToken("")}
              onError={() => setToken("")}
            />
          )}
          <div className="auth-actions">
            <Button type="submit" variant="amber" block id="linkBtn" disabled={busy && !showPassword}>
              {busy && !showPassword ? "Sending…" : "Email me a sign-in link"}
            </Button>
          </div>
          <p className="auth-hint">
            Ordered through Feasibility.Earth? Your account has no password. Use Email me a sign-in link.
          </p>
        </div>

        <div className="auth-password" id="passwordPanel" hidden={!showPassword}>
          <p className="auth-hint">For Green Earth staff and accounts with a password.</p>
          <div className="fe-field">
            <label htmlFor="password">Password</label>
            <PasswordInput
              eyeId="eyeBtn"
              ref={passwordRef}
              id="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Checkbox id="remember" label="Keep me signed in" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <div className="auth-actions">
            <Button type="submit" variant="primary" block id="loginBtn" disabled={busy && showPassword}>
              {busy && showPassword ? "Signing in…" : "Sign in"}
            </Button>
          </div>
          <p className="auth-hint">
            <a href="/forgot-password" id="forgotLink">
              Forgot password?
            </a>
          </p>
        </div>

        {linksOn && (
          <>
            <div className="auth-divider" aria-hidden="true">
              or
            </div>
            <Button
              variant="outline"
              block
              id="modeToggle"
              aria-expanded={passwordMode}
              aria-controls="passwordPanel"
              onClick={toggleMode}
            >
              {passwordMode ? MESSAGES.toLink : MESSAGES.toPassword}
            </Button>
          </>
        )}
      </form>

      <div className="auth-sent" id="sentPanel" tabIndex={-1} ref={sentRef} hidden={sent === null}>
        <h2>Check your email.</h2>
        <p id="sentMessage">{sent}</p>
        <div className="auth-actions">
          <Button
            variant="outline"
            block
            id="againBtn"
            onClick={() => {
              setSent(null);
              resetTurnstile();
              requestAnimationFrame(() => emailRef.current?.focus());
            }}
          >
            Use another address
          </Button>
        </div>
      </div>
    </>
  );
}
