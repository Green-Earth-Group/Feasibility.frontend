"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { OrderFrame } from "./OrderFrame";
import { COMPLETE_POLLS, type Complete, completeDelay, completePath, completeTitle, readComplete } from "@/lib/orderComplete";

/**
 * /order/{id}/complete: back from Stripe, in this app's design. The words are the backend page's own
 * (feasibility-earth-app templates/order_complete.html): the page promises an email only when one can go out, and a
 * session the server cannot vouch for shows nothing about any order. While Stripe has not confirmed the payment, the
 * page asks again a few times on its own, then offers to check again.
 *
 * ISO/IEC 27001:2022 A.8.28 secure coding: everything the server says is written as text; only a Stripe session id is
 * passed on. GDPR Art. 5(1)(f), Art. 25: the full address is shown only to the browser that placed the order or its
 * signed-in owner (the server masks it otherwise), and the page is never cached.
 */
export interface OrderCompleteViewProps {
  publicId: string;
  sessionId: string;
  signedIn: boolean;
  menu?: "client" | "customer";
  support: string;
  privacyUrl: string;
  fetcher?: typeof fetch;
}

const TEXT = {
  load: "We could not load your order's status. Check your connection and reload the page.",
  tooMany: "Too many attempts from this network. Please try again later.",
  network: "We could not reach the server. Check your connection and try again.",
  resendFallback: "If this order still needs its email confirmed, we have sent a new link to the address on the order.",
} as const;

async function getJson(fetcher: typeof fetch, path: string, method: "GET" | "POST" = "GET"): Promise<{ status: number; data: unknown }> {
  const response = await fetcher(path, { method, credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

export function OrderCompleteView({ publicId, sessionId, signedIn, menu = "customer", support, privacyUrl, fetcher }: OrderCompleteViewProps) {
  const doFetch = fetcher ?? fetch;
  const [page, setPage] = useState<Complete | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const polls = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setChecking(true);
    try {
      const answer = await getJson(doFetch, completePath(publicId, sessionId));
      const read = readComplete(answer.data, support);
      if (read) {
        setPage(read);
        setError("");
      } else {
        setError(answer.status === 429 ? TEXT.tooMany : TEXT.load);
      }
      return read;
    } catch {
      setError(TEXT.load);
      return null;
    } finally {
      setChecking(false);
    }
  }, [doFetch, publicId, sessionId, support]);

  // Load, then ask again on its own while the payment is still being confirmed.
  const run = useCallback(async () => {
    const read = await load();
    if (read?.state === "open" && polls.current < COMPLETE_POLLS) {
      timer.current = setTimeout(() => void run(), completeDelay(polls.current));
      polls.current += 1;
    }
  }, [load]);

  useEffect(() => {
    void run();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [run]);

  function checkAgain() {
    if (timer.current) clearTimeout(timer.current);
    polls.current = 0;
    void run();
  }

  return (
    <OrderFrame signedIn={signedIn} menu={menu} current="/account/orders" page="Order received" back="/account/orders" support={support} privacyUrl={privacyUrl} fetcher={fetcher}>
      {page ? (
        <Body page={page} publicId={publicId} fetcher={doFetch} checking={checking} checkAgain={checkAgain} />
      ) : (
        <div className="dash-head">
          <h1 className="dash-title">Your order</h1>
          {error ? (
            <p className="dash-form-alert" role="alert">
              {error}
            </p>
          ) : (
            <p className="dash-sub" role="status">
              Checking your payment…
            </p>
          )}
        </div>
      )}
    </OrderFrame>
  );
}

function Body({ page, publicId, fetcher, checking, checkAgain }: { page: Complete; publicId: string; fetcher: typeof fetch; checking: boolean; checkAgain: () => void }) {
  const { support, ref } = page;
  const quote = (verb: "write" | "Write") => (
    <>
      {verb} to <a href={`mailto:${support}`}>{support}</a>
      {ref ? (
        <>
          {" "}
          and quote <span className="dash-order-ref">{ref}</span>
        </>
      ) : null}
    </>
  );
  const showSteps = page.state === "completed" && !page.signedInOwner && page.steps.length > 0;

  return (
    <>
      <div className={showSteps ? "dash-wizard-head" : undefined}>
        <div className="dash-head">
          <p className="dash-wizard-count">{page.state === "completed" && page.steps.length ? `Step ${page.stepCurrent} of ${page.steps.length}` : "Feasibility.Earth"}</p>
          <h1 className="dash-title">{completeTitle(page)}</h1>
        </div>
        {showSteps && (
          <ol className="dash-stepper" aria-label="Steps">
            {page.steps.map((s, i) => (
              <li key={s} className={i + 1 === page.stepCurrent ? "is-current" : i + 1 < page.stepCurrent ? "is-done" : ""}>
                <span aria-current={i + 1 === page.stepCurrent ? "step" : undefined}>
                  <span className="dash-stepper-n">{i + 1}</span>
                  <span>{s}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <section className="dash-card dash-order-notice" data-state={page.state}>
        {page.state === "completed" && page.signedInOwner && (
          <>
            <p className="dash-order-lead">
              {page.confirmationMail ? (
                <>
                  Thank you. Your order is linked to your account, and we sent a confirmation to <strong>{page.email}</strong>.
                </>
              ) : (
                "Thank you. Your order is linked to your account."
              )}
            </p>
            <MethodLine page={page} />
            <div className="dash-order-actions">
              <a className="dash-btn is-solid" href={`/account/orders/${encodeURIComponent(page.publicId || publicId)}`}>
                Follow your order
              </a>
            </div>
          </>
        )}

        {page.state === "completed" && !page.signedInOwner && (
          <>
            <p className="dash-order-lead">
              {page.confirmationMail ? (
                <>
                  We sent a confirmation link to <strong>{page.email}</strong>. Open it to create your account and follow your study.{" "}
                  {page.free ? "Your order page will show its progress." : "Your order page will show your payment details."}
                </>
              ) : (
                <>
                  Thank you. We have your order for <strong>{page.email}</strong>. We have not emailed you about it yet. To ask about your order, {quote("write")}.
                </>
              )}
            </p>
            <MethodLine page={page} />
            <ol className="dash-order-next">
              <li>Our automated analysis of your site starts now.</li>
              <li>A Green Earth specialist reviews the results.</li>
              <li>
                {page.releaseMail
                  ? `We email you when your report is released${page.days ? `: we aim to release your ${page.study} within ${page.days} business days` : ""}.`
                  : page.days
                    ? `We aim to release your ${page.study} within ${page.days} business days.`
                    : "Your report is released after that review."}
              </li>
            </ol>
            {page.confirmationMail && (
              <>
                <Resend publicId={page.publicId || publicId} fetcher={fetcher} />
                <p className="dash-card-sub">Wrong address? {quote("Write")}.</p>
              </>
            )}
          </>
        )}

        {page.state === "open" && (
          <>
            <p className="dash-order-lead">
              Stripe has not confirmed order <span className="dash-order-ref">{ref}</span> to us yet. This usually takes a few seconds.
            </p>
            <div className="dash-order-actions">
              <button type="button" className="dash-btn is-solid" onClick={checkAgain} disabled={checking}>
                {checking ? "Checking…" : "Refresh status"}
              </button>
            </div>
            <p className="dash-card-sub">You do not need to pay again. If this does not change within a few minutes, {quote("write")}.</p>
          </>
        )}

        {page.state === "generic" && (
          <>
            <p className="dash-order-lead">
              {page.confirmationMail ? "Thank you. If your payment went through, we will email you about your order." : "Thank you. If your payment went through, your order is in."}
            </p>
            <p className="dash-card-sub">
              Questions? Write to <a href={`mailto:${support}`}>{support}</a>.
            </p>
          </>
        )}
      </section>
    </>
  );
}

function MethodLine({ page }: { page: Complete }) {
  if (!page.methodLine) return null;
  return (
    <p className="dash-card-sub">
      Study method: <strong>{page.methodLine.label}</strong>
      {page.methodLine.when ? ` (${page.methodLine.when})` : ""}
    </p>
  );
}

/** "Send the link again": a new confirmation link to the address on the order (POST /api/order/{id}/resend; always
 * 202 with the same words, at most 2 per order per day, 60 seconds apart). */
function Resend({ publicId, fetcher }: { publicId: string; fetcher: typeof fetch }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (wait.current) clearTimeout(wait.current);
    },
    [],
  );

  async function resend() {
    setBusy(true);
    setMessage("Sending…");
    try {
      const answer = await getJson(fetcher, `/api/order/${encodeURIComponent(publicId)}/resend`, "POST");
      const msg = obj(answer.data).msg;
      setMessage(typeof msg === "string" && msg ? msg : TEXT.resendFallback);
    } catch {
      setMessage(TEXT.network);
    }
    wait.current = setTimeout(() => setBusy(false), 60_000);
  }

  return (
    <>
      <div className="dash-order-actions">
        <button type="button" className="dash-btn is-quiet" onClick={() => void resend()} disabled={busy}>
          Send the link again
        </button>
      </div>
      <p className="dash-card-sub" aria-live="polite">
        {message}
      </p>
    </>
  );
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
