"use client";

import { useEffect, useRef } from "react";
import { AuthFootnote } from "@/components/layout/AuthFootnote";
import { PublicPage } from "@/components/layout/PublicPage";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { headingFor, useLinkFlow, type LinkState } from "@/components/forms/useLinkFlow";

/** The whole emailed-link page (templates/link.html): a hero that follows the state, and one state at a time. */
function State({ id, current, on, children, focusRef }: {
  id: string;
  current: LinkState | null;
  on: LinkState;
  children: React.ReactNode;
  focusRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div className="link-state" id={id} hidden={current !== on} ref={focusRef} tabIndex={focusRef ? -1 : undefined}>
      {children}
    </div>
  );
}

export function LinkPage({ support, navigate }: { support: string; navigate?: (url: string) => void }) {
  const { state, check, error, busy, renewedMessage, redeem, renew } = useLinkFlow(navigate ? { navigate } : {});
  const heading = headingFor(state ?? "loading", check.purpose);
  const renewedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state === "renewed") renewedRef.current?.focus();
  }, [state]);

  const otherAccount =
    check.state === "valid" && check.signed_in_as_other
      ? `You are signed in as another account. Continuing signs you in as ${check.email_masked || "the address this link was sent to"}.`
      : null;
  const renewable = check.purpose === "order_confirm" && !!check.renewable;

  return (
    <>
    {/* React 19 hoists this into <head>; it follows the state as link.js's document.title did. */}
    <title>{heading.documentTitle}</title>
    <PublicPage
      sheets={["login"]}
      skipLabel="Skip to the link"
      hero={{
        title: heading.title,
        lede: heading.lede || " ",
        ledeId: "pageLede",
        ledeHidden: heading.ledeHidden,
        focusableTitle: true,
      }}
      support={support}
    >
      <Card className="auth-card" aria-live="polite">
        <noscript>
          <div className="link-state">
            <h2>Turn on JavaScript.</h2>
            <p>
              Turn on JavaScript to continue, or sign in at <a href="/login">app.feasibility.earth/login</a>.
            </p>
          </div>
        </noscript>

        <div className="link-state link-waiting" id="stateLoading" hidden={state !== "loading"}>
          <span className="link-spinner" aria-hidden="true"></span>
          <span>Checking your link…</span>
        </div>

        <Alert tone="warn" id="otherAccount" hidden={!otherAccount}>
          {otherAccount}
        </Alert>

        <State id="stateConfirm" current={state} on="confirm">
          <p className="fe-lead">
            Confirm <span className="link-ref" id="confirmRef">{check.ref || "your order"}</span> for{" "}
            <strong id="confirmEmail">{check.email_masked || ""}</strong>.
          </p>
          <p>
            Confirming creates your Feasibility.Earth account, so you can follow your order and download your report once
            our team has released it.
          </p>
          <div className="auth-actions">
            <Button variant="amber" block id="confirmBtn" disabled={busy} onClick={redeem}>
              Confirm and continue
            </Button>
          </div>
        </State>

        <State id="stateSignin" current={state} on="signin">
          <p className="fe-lead">
            Sign in as <strong id="signinEmail">{check.email_masked || ""}</strong>.
          </p>
          <div className="auth-actions">
            <Button variant="amber" block id="signinBtn" disabled={busy} onClick={redeem}>
              Sign in
            </Button>
          </div>
        </State>

        <State id="stateUsed" current={state} on="used">
          <h2>This link has already been used.</h2>
          <p>Each link works once. If you are not signed in, sign in or ask for a new link.</p>
          <div className="auth-actions">
            {check.continue_url ? (
              <a className="fe-btn fe-btn-primary fe-btn-block" id="usedContinue" href={check.continue_url}>
                Continue
              </a>
            ) : (
              <ButtonLink href="/login" variant="primary" block id="usedSignin">
                Sign in
              </ButtonLink>
            )}
          </div>
        </State>

        <State id="stateExpired" current={state} on="expired">
          <h2>This link has expired.</h2>
          <p id="expiredRenewText" hidden={!renewable}>
            We can send a new link to the address on the order.
          </p>
          <p id="expiredSigninText" hidden={renewable}>
            Ask for a new sign-in link on the sign-in page.
          </p>
          <div className="auth-actions">
            <Button variant="amber" block id="renewBtn" hidden={!renewable} disabled={busy} onClick={renew}>
              Send me a new link
            </Button>
            {!renewable && (
              <ButtonLink href="/login" variant="primary" block id="expiredSignin">
                Sign in
              </ButtonLink>
            )}
          </div>
        </State>

        <State id="stateRenewed" current={state} on="renewed" focusRef={renewedRef}>
          <h2>Check your email.</h2>
          <p id="renewedMessage">{renewedMessage}</p>
        </State>

        <State id="stateStaff" current={state} on="staff">
          <h2>Sign in with your password.</h2>
          <p>Staff accounts sign in with a password.</p>
          <div className="auth-actions">
            <ButtonLink href="/login?notice=staff" variant="primary" block>
              Sign in
            </ButtonLink>
          </div>
        </State>

        <State id="stateInvalid" current={state} on="invalid">
          <h2>This link does not work.</h2>
          <p>Open it again from the email, or ask for a new one on the sign-in page.</p>
          <div className="auth-actions">
            <ButtonLink href="/login" variant="primary" block>
              Sign in
            </ButtonLink>
          </div>
        </State>

        <State id="stateIncomplete" current={state} on="incomplete">
          <h2>This link is incomplete.</h2>
          <p>Open it again from the email, or ask for a new one on the sign-in page.</p>
          <div className="auth-actions">
            <ButtonLink href="/login" variant="primary" block>
              Sign in
            </ButtonLink>
          </div>
        </State>

        <Alert tone="error" className="link-error" id="linkError" hidden={!error}>
          {error}
        </Alert>

        <AuthFootnote support={support} />
      </Card>
    </PublicPage>
    </>
  );
}
