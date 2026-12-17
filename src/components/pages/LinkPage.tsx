"use client";

import { useEffect, useRef, useState } from "react";
import { AuthSplit } from "@/components/layout/AuthSplit";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError, NETWORK_ERROR_MESSAGE, apiFetch, type Fetcher } from "@/lib/api/client";

/**
 * GET /link?t=<token>: where every emailed link lands. It is a port of feasibility-earth-app's templates/link.html
 * and static/js/link.js, in the sign-in pages' frame.
 *
 * Opening the page changes nothing. Mail scanners may load it and run its script as often as they like.
 * 1. The token is read from ?t= and the address is at once replaced by plain /link, so the token is kept in memory
 *    only (and the page sends no Referer: middleware).
 * 2. What the link is: POST /api/auth/link/check {token}. It is read-only and may run any number of times.
 * 3. Only a press on the button uses the link up: POST /api/auth/link/redeem {token}. The browser then goes to the
 *    page the server names (a same-origin path only). An expired confirmation link can ask for a new one:
 *    POST /api/auth/link/renew {token}.
 * The page never presses the button itself.
 */

export type LinkPurpose = "order_confirm" | "signin";

export interface LinkCheck {
  state: string;
  purpose: string | null;
  emailMasked: string;
  ref: string;
  signedInAsOther: boolean;
  continueUrl: string | null;
  renewable: boolean;
}

type View = "loading" | "confirm" | "signin" | "used" | "expired" | "renewed" | "staff" | "invalid" | "incomplete";

export const LINK_MESSAGES = {
  failed: "Something went wrong. Please try again in a minute.",
  tooMany: "Too many attempts from this network. Wait a few minutes, then open the link from the email again.",
  networkCheck: "Network error. Check your connection, then open the link from the email again.",
  renewed: "If that link can be renewed, we have emailed a new one.",
} as const;

/** A path on this site, never another one ("//host", "/\\host" or a full URL are refused). */
export function samePath(value: unknown): string | null {
  return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : null;
}

export function readLinkCheck(raw: unknown): LinkCheck {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    state: text(r.state) || "invalid",
    purpose: text(r.purpose) || null,
    emailMasked: text(r.email_masked),
    ref: text(r.ref),
    signedInAsOther: r.signed_in_as_other === true,
    continueUrl: samePath(r.continue_url),
    renewable: r.renewable === true,
  };
}

/** The view a check answers. */
export function viewOf(check: LinkCheck): View {
  if (check.state === "valid" && check.purpose === "order_confirm") return "confirm";
  if (check.state === "valid" && check.purpose === "signin") return "signin";
  if (check.state === "used") return "used";
  if (check.state === "expired") return "expired";
  return "invalid";
}

const USABLE: readonly View[] = ["loading", "confirm", "signin", "renewed"];

/** The page's heading and intro, as the old page set them: a link that cannot be used makes no "one click" promise. */
export function headingOf(view: View, purpose: string | null): { title: string; intro: string | null; tab: string } {
  if (!USABLE.includes(view)) return { title: "Your emailed link.", intro: null, tab: "Your link · Feasibility.Earth" };
  if (purpose === "signin") return { title: "Sign in to Feasibility.Earth.", intro: "Your sign-in link. You do not need a password.", tab: "Sign in · Feasibility.Earth" };
  return { title: "Confirm your email.", intro: "One click and you can follow your order. You do not need a password.", tab: "Confirm your email · Feasibility.Earth" };
}

export interface LinkPageProps {
  support: string;
  privacyUrl: string;
  fetcher?: Fetcher;
  /** Where the browser goes after a redeem (tests). */
  navigate?: (url: string) => void;
}

export function LinkPage({ support, privacyUrl, fetcher, navigate }: LinkPageProps) {
  const token = useRef("");
  const [view, setView] = useState<View>("loading");
  const [check, setCheck] = useState<LinkCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renewedMessage, setRenewedMessage] = useState<string>(LINK_MESSAGES.renewed);
  const [busy, setBusy] = useState(false);
  const renewedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    token.current = new URLSearchParams(window.location.search).get("t") ?? "";
    if (window.location.search || window.location.hash) window.history.replaceState(null, "", "/link");
    if (!token.current) {
      setView("incomplete");
      return;
    }
    let live = true;
    apiFetch("/api/auth/link/check", { method: "POST", json: { token: token.current } }, fetcher)
      .then((body) => {
        if (!live) return;
        const c = readLinkCheck(body);
        setCheck(c);
        setView(viewOf(c));
      })
      .catch((err) => {
        if (!live) return;
        setView("invalid");
        if (err instanceof ApiError && err.status === 429) setError(LINK_MESSAGES.tooMany);
        else if (err instanceof ApiError && err.code === "NETWORK_ERROR") setError(LINK_MESSAGES.networkCheck);
      });
    return () => {
      live = false;
    };
  }, [fetcher]);

  const heading = headingOf(view, check?.purpose ?? null);
  useEffect(() => {
    document.title = heading.tab;
  }, [heading.tab]);

  useEffect(() => {
    if (view === "renewed") renewedRef.current?.focus();
  }, [view]);

  async function redeem() {
    setError(null);
    setBusy(true);
    try {
      const body = (await apiFetch("/api/auth/link/redeem", { method: "POST", json: { token: token.current } }, fetcher)) as unknown as Record<string, unknown>;
      const to = samePath(body.redirect);
      if (to) {
        if (typeof body.email === "string" && body.email) {
          try {
            sessionStorage.setItem("fe_login_email", body.email);
          } catch {
            /* private mode: the sign-in page simply starts empty */
          }
        }
        (navigate ?? ((url: string) => window.location.assign(url)))(to);
        return;
      }
      setError(LINK_MESSAGES.failed);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.code === "STAFF_PASSWORD_ONLY") {
        setView("staff");
      } else if (err instanceof ApiError && err.status === 410) {
        // LINK_USED, LINK_EXPIRED, LINK_INVALID: show what the link has become.
        const state = err.code.startsWith("LINK_") ? err.code.slice(5).toLowerCase() : "invalid";
        const next: LinkCheck = { ...(check ?? readLinkCheck({})), state, signedInAsOther: false, continueUrl: null, renewable: state === "expired" };
        setCheck(next);
        setView(viewOf(next));
      } else if (err instanceof ApiError && err.code === "NETWORK_ERROR") {
        setError(NETWORK_ERROR_MESSAGE);
      } else {
        setError((err instanceof ApiError && err.serverMessage) || LINK_MESSAGES.failed);
      }
    }
    setBusy(false);
  }

  async function renew() {
    setError(null);
    setBusy(true);
    try {
      const body = await apiFetch("/api/auth/link/renew", { method: "POST", json: { token: token.current } }, fetcher);
      setRenewedMessage(body.msg || LINK_MESSAGES.renewed);
      setView("renewed");
    } catch (err) {
      setError(err instanceof ApiError && err.code === "NETWORK_ERROR" ? NETWORK_ERROR_MESSAGE : (err instanceof ApiError && err.serverMessage) || LINK_MESSAGES.failed);
    }
    setBusy(false);
  }

  const renewable = view === "expired" && check?.purpose === "order_confirm" && check.renewable;
  const signInHref = "/login";

  return (
    <AuthSplit skipLabel="Skip to the link" title={heading.title} intro={heading.intro} caption="Follow your orders and download your released reports." privacyUrl={privacyUrl}>
      <Card className="auth-card">
        <div aria-live="polite">
          <noscript>
            <div className="link-state">
              <h2>Turn on JavaScript.</h2>
              <p>
                Turn on JavaScript to continue, or <a href="/login">sign in</a>.
              </p>
            </div>
          </noscript>

          {view === "loading" && (
            <div className="link-state link-waiting">
              <span className="link-spinner" aria-hidden="true" />
              <span>Checking your link…</span>
            </div>
          )}

          {(view === "confirm" || view === "signin") && check?.signedInAsOther && (
            <Alert tone="warn">You are signed in as another account. Continuing signs you in as {check.emailMasked || "the address this link was sent to"}.</Alert>
          )}

          {view === "confirm" && (
            <div className="link-state">
              <p className="fe-lead">
                Confirm <span className="link-ref">{check?.ref || "your order"}</span> for <strong>{check?.emailMasked}</strong>.
              </p>
              <p>Confirming creates your Feasibility.Earth account, so you can follow your order and download your report once our team has released it.</p>
              <div className="auth-actions">
                <Button type="button" variant="amber" block disabled={busy} onClick={redeem}>
                  {busy ? "Confirming…" : "Confirm and continue"}
                </Button>
              </div>
            </div>
          )}

          {view === "signin" && (
            <div className="link-state">
              <p className="fe-lead">
                Sign in as <strong>{check?.emailMasked}</strong>.
              </p>
              <div className="auth-actions">
                <Button type="button" variant="amber" block disabled={busy} onClick={redeem}>
                  {busy ? "Signing in…" : "Sign in"}
                </Button>
              </div>
            </div>
          )}

          {view === "used" && (
            <div className="link-state">
              <h2>This link has already been used.</h2>
              <p>Each link works once. If you are not signed in, sign in or ask for a new link.</p>
              <div className="auth-actions">
                <a className="fe-btn fe-btn-primary fe-btn-block" href={check?.continueUrl ?? signInHref}>
                  {check?.continueUrl ? "Continue" : "Sign in"}
                </a>
              </div>
            </div>
          )}

          {view === "expired" && (
            <div className="link-state">
              <h2>This link has expired.</h2>
              <p>{renewable ? "We can send a new link to the address on the order." : "Ask for a new sign-in link on the sign-in page."}</p>
              <div className="auth-actions">
                {renewable ? (
                  <Button type="button" variant="amber" block disabled={busy} onClick={renew}>
                    {busy ? "Sending…" : "Send me a new link"}
                  </Button>
                ) : (
                  <a className="fe-btn fe-btn-primary fe-btn-block" href={signInHref}>
                    Sign in
                  </a>
                )}
              </div>
            </div>
          )}

          {view === "renewed" && (
            <div className="link-state" tabIndex={-1} ref={renewedRef}>
              <h2>Check your email.</h2>
              <p>{renewedMessage}</p>
            </div>
          )}

          {view === "staff" && (
            <div className="link-state">
              <h2>Sign in with your password.</h2>
              <p>Staff accounts sign in with a password.</p>
              <div className="auth-actions">
                <a className="fe-btn fe-btn-primary fe-btn-block" href="/login?notice=staff">
                  Sign in
                </a>
              </div>
            </div>
          )}

          {(view === "invalid" || view === "incomplete") && (
            <div className="link-state">
              <h2>{view === "invalid" ? "This link does not work." : "This link is incomplete."}</h2>
              <p>Open it again from the email, or ask for a new one on the sign-in page.</p>
              <div className="auth-actions">
                <a className="fe-btn fe-btn-primary fe-btn-block" href={signInHref}>
                  Sign in
                </a>
              </div>
            </div>
          )}

          {error && (
            <Alert tone="error" className="link-error">
              {error}
            </Alert>
          )}
        </div>
        <p className="auth-footnote">
          Questions? Write to <a href={`mailto:${support}`}>{support}</a>.
        </p>
      </Card>
    </AuthSplit>
  );
}
