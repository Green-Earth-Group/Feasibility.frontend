"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { OrderFrame } from "./OrderFrame";
import {
  type Method,
  type Notice,
  type PageState,
  type StepTwo,
  confirmLabel,
  dollars,
  followable,
  heading,
  pollDelay,
  readPage,
  readQuote,
} from "@/lib/orderStep";

/**
 * /order/{id}: step 2 of an order in this app's design: the method check (live while it runs), then the study, a code,
 * the two confirmations and on to Stripe. Only the browser that started the order (its draft cookie) or its signed-in
 * owner sees it: the backend decides (GET /api/order/{id}/page) and answers anyone else with the same notice.
 *
 * ISO/IEC 27001:2022 A.8.28 secure coding: everything the server says is written as text; the browser goes on only to
 * Stripe's checkout (or the address the server names for its test stub), the order's own pages, or the account.
 * GDPR Art. 5(1)(f), Art. 25: the order's contact address is shown only to that browser or owner, and never cached.
 */
export interface OrderStepViewProps {
  publicId: string;
  /** The address's query ("?checkout=cancelled" back from Stripe). */
  search: string;
  signedIn: boolean;
  menu?: "client" | "customer";
  support: string;
  privacyUrl: string;
  fetcher?: typeof fetch;
  navigate?: (url: string) => void;
}

const TEXT = {
  load: "This order did not load. Check your connection and reload the page.",
  network: "We could not reach the server. Check your connection and try again.",
  server: "Something went wrong on our side. Your order is saved; please try again in a minute.",
  tooMany: "Too many attempts from this network. Please try again later.",
  paid: "This order is already paid. Reload this page to see what happens next.",
  unavailable: "Payments are briefly unavailable. Your order is saved; please try again in a few minutes.",
  chooseTier: "Choose a study to continue.",
  business: "Tick this box to order. Studies are sold to businesses and organisations only.",
  terms: "Tick this box to accept the Terms of Service.",
  invalid: "This code is not valid.",
  network_poll: "We could not reach the server. We keep trying.",
} as const;

type Answer = { status: number; data: Record<string, unknown> };

async function call(fetcher: typeof fetch, method: "GET" | "POST", path: string, body?: unknown): Promise<Answer> {
  const response = await fetcher(path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
  } catch {
    data = {};
  }
  return { status: response.status, data };
}

const msgOf = (a: Answer, fallback: string) => (typeof a.data.msg === "string" && a.data.msg ? a.data.msg : fallback);

export function OrderStepView({ publicId, search, signedIn, menu = "customer", support, privacyUrl, fetcher, navigate }: OrderStepViewProps) {
  const doFetch = fetcher ?? fetch;
  const go = useCallback((url: string) => (navigate ?? ((u: string) => window.location.assign(u)))(url), [navigate]);
  const base = `/api/order/${encodeURIComponent(publicId)}`;
  const [page, setPage] = useState<PageState | null>(null);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async (): Promise<PageState | null> => {
    const query = search.includes("checkout=cancelled") ? "?checkout=cancelled" : "";
    const answer = await call(doFetch, "GET", `${base}/page${query}`);
    const read = readPage(answer.data);
    if (read?.state === "owner") {
      go(read.to);
      return read;
    }
    if (read) {
      setPage(read);
      setLoadError("");
    } else if (answer.status === 429) {
      setLoadError(TEXT.tooMany);
    } else {
      setLoadError(TEXT.load);
    }
    return read;
  }, [base, doFetch, go, search]);

  useEffect(() => {
    load().catch(() => setLoadError(TEXT.load));
  }, [load]);

  let content;
  if (page?.state === "choose") content = <Step step={page.step} base={base} fetcher={doFetch} reload={load} go={go} />;
  else if (page?.state === "notice") content = <NoticeCard notice={page.notice} base={base} fetcher={doFetch} />;
  else
    content = (
      <div className="dash-head">
        <h1 className="dash-title">Your order</h1>
        {loadError ? (
          <p className="dash-form-alert" role="alert">
            {loadError}
          </p>
        ) : (
          <p className="dash-sub" role="status">
            Loading your order…
          </p>
        )}
      </div>
    );

  return (
    <OrderFrame signedIn={signedIn} menu={menu} current="/account/orders" page="Your order" back={`/order/${encodeURIComponent(publicId)}`} support={support} privacyUrl={privacyUrl} fetcher={fetcher}>
      {content}
    </OrderFrame>
  );
}

// ── A notice: closed, not found, already paid ─────────────────────────────────────────────────────────────────

export function NoticeCard({ notice, base, fetcher }: { notice: Notice; base: string; fetcher: typeof fetch }) {
  const [sent, setSent] = useState("");
  const [busy, setBusy] = useState(false);
  async function resend() {
    setBusy(true);
    try {
      const answer = await call(fetcher, "POST", `${base}/resend`, {});
      setSent(msgOf(answer, "If this order can get a new link, we have sent it."));
    } catch {
      setSent(TEXT.network);
    }
    setBusy(false);
  }
  return (
    <>
      <div className="dash-head">
        <p className="dash-wizard-count">Feasibility.Earth{notice.ref ? ` · ${notice.ref}` : ""}</p>
        <h1 className="dash-title">{notice.heading}</h1>
        <p className="dash-sub">{notice.text}</p>
      </div>
      <section className="dash-card dash-order-notice">
        <div className="dash-order-actions">
          {notice.kind === "paid" ? (
            <>
              {notice.signedIn ? (
                <Link className="dash-btn is-solid" href="/account/orders">
                  Your orders
                </Link>
              ) : notice.mailOn ? (
                <a className="dash-btn is-solid" href="/login">
                  Sign in
                </a>
              ) : (
                <a className="dash-btn is-solid" href={`mailto:${notice.support}`}>
                  Email us
                </a>
              )}
              {notice.publicId && (
                <button type="button" className="dash-btn is-quiet" onClick={resend} disabled={busy}>
                  Send the link again
                </button>
              )}
            </>
          ) : (
            <>
              <a className="dash-btn is-solid" href="/?study=">
                Start again
              </a>
              {!notice.signedIn && (
                <a className="dash-btn is-quiet" href="/login">
                  Sign in
                </a>
              )}
            </>
          )}
        </div>
        <p className="dash-card-sub" aria-live="polite">
          {sent}
        </p>
        {notice.kind === "closed" && (
          <p className="dash-card-sub">
            Looking for funding for a nature project? Use the <a href="https://www.green.earth/projects/rfp">green.earth project form</a>.
          </p>
        )}
        <p className="dash-card-sub">
          Questions? Write to <a href={`mailto:${notice.support}`}>{notice.support}</a>.
        </p>
      </section>
    </>
  );
}

// ── Step 2 ────────────────────────────────────────────────────────────────────────────────────────────────────

function Step({ step, base, fetcher, reload, go }: { step: StepTwo; base: string; fetcher: typeof fetch; reload: () => Promise<PageState | null>; go: (url: string) => void }) {
  const m = step.method;
  const { title, lede } = heading(step);
  /** "Change": the method card again, the study locked until a method is confirmed again. */
  const [changing, setChanging] = useState(false);
  const studyTitle = useRef<HTMLHeadingElement>(null);
  const wasLocked = useRef(m ? !m.unlocked : false);

  const locked = !!m && (!m.unlocked || changing);
  const lock = m ? (changing ? m.text.lock_confirm : m.lock) : "";

  // Once a confirmation opens the study, the focus goes to it.
  useEffect(() => {
    if (wasLocked.current && !locked) studyTitle.current?.focus();
    wasLocked.current = locked;
  }, [locked]);

  const showStudy = !m || m.showStudy;
  const contactLine = step.mailOn ? (
    <>
      We will send your confirmation and your report to <strong>{step.email}</strong>.{" "}
    </>
  ) : (
    <>
      The address on this order: <strong>{step.email}</strong>.{" "}
    </>
  );

  return (
    <>
      <div className="dash-wizard-head">
        <div className="dash-head">
          <p className="dash-wizard-count">
            Step {step.stepCurrent} of {step.steps.length}
          </p>
          <h1 className="dash-title">{title}</h1>
          <p className="dash-sub">{lede}</p>
        </div>
        <ol className="dash-stepper" aria-label="Steps">
          {step.steps.map((s, i) => (
            <li key={s} className={i + 1 === step.stepCurrent ? "is-current" : i + 1 < step.stepCurrent ? "is-done" : ""}>
              <span aria-current={i + 1 === step.stepCurrent ? "step" : undefined}>
                <span className="dash-stepper-n">{i + 1}</span>
                <span>{s}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="dash-grid is-form">
        <div className="dash-stack">
          {step.cancelled && (
            <p className="dash-order-note" role="status">
              Payment not completed. You have not been charged.
            </p>
          )}
          <section className="dash-card dash-order-recap" aria-label="Your order">
            <p className="dash-order-recap-line">
              <strong>Order {step.ref}</strong>
              {[step.projectName, step.country, step.hectares ? `about ${step.hectares} ha` : ""].filter(Boolean).map((x) => ` · ${x}`)}
            </p>
            {m?.declared && (
              <p className="dash-card-sub">
                {m.text.you_chose}
                <strong>{m.declared}</strong>
              </p>
            )}
            <p className="dash-card-sub">
              {m?.split && !step.email ? (showStudy ? `${m.text.contact_later} ` : `${m.contactNone} `) : m?.split && !showStudy ? (
                <>
                  {m.text.contact_at}
                  <strong>{step.email}</strong>.{" "}
                </>
              ) : (
                contactLine
              )}
              <a href={step.editUrl}>{step.editLabel}</a>
            </p>
          </section>

          {m && <MethodCheck m={m} base={base} fetcher={fetcher} reload={reload} changing={changing} onChange={() => setChanging(true)} onConfirmed={() => setChanging(false)} />}

          {m?.detailsNeeded ? (
            showStudy && (
              <section className="dash-card" aria-labelledby="details-title">
                <h2 id="details-title" className="dash-card-title">
                  {m.text.details_next}
                </h2>
                <p className="dash-card-sub">{m.text.details_text}</p>
                {m.mayContinue ? (
                  locked ? (
                    <p className="dash-order-lock">{m.text.details_lock}</p>
                  ) : (
                    <a className="dash-btn is-solid dash-order-cta" href={m.detailsUrl}>
                      {m.text.details_go}
                    </a>
                  )
                ) : (
                  <p className="dash-card-sub">{m.text.other_device}</p>
                )}
              </section>
            )
          ) : (
            showStudy && <Study step={step} base={base} fetcher={fetcher} locked={locked} lock={lock} titleRef={studyTitle} go={go} reload={reload} />
          )}
        </div>

        <aside className="dash-stack is-side" aria-label="Help">
          <section className="dash-card">
            <h2 className="dash-card-title">Your order</h2>
            <ol className="dash-next">
              {step.steps.map((s, i) => (
                <li key={s} className={i + 1 === step.stepCurrent ? "is-now" : undefined}>
                  {s}
                </li>
              ))}
            </ol>
            <p className="dash-card-sub dash-next-help">
              Questions? Write to <a href={`mailto:${step.support}`}>{step.support}</a> and quote <strong>{step.ref}</strong>.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}

// ── The method check ──────────────────────────────────────────────────────────────────────────────────────────

const STUCK_AFTER_MS = 60000;
const SLOW_AFTER_MS = 20000;
const RESUME_EVERY_MS = 20000;

function MethodCheck({ m, base, fetcher, reload, changing, onChange, onConfirmed }: { m: Method; base: string; fetcher: typeof fetch; reload: () => Promise<PageState | null>; changing: boolean; onChange: () => void; onConfirmed: () => void }) {
  const t = m.text;
  const [choice, setChoice] = useState(m.selected);
  const [acks, setAcks] = useState<string[]>(m.acknowledged);
  const [ackError, setAckError] = useState<{ message: string; codes: string[] }>({ message: "", codes: [] });
  const [alert, setAlert] = useState("");
  const [busy, setBusy] = useState<"" | "confirm" | "retry">("");
  const [since, setSince] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [pollNote, setPollNote] = useState("");
  const lastResume = useRef(0);
  const headline = useRef<HTMLHeadingElement>(null);

  // A new result (another check, or the server's own choice) resets the choice to the server's.
  useEffect(() => {
    setChoice(m.selected);
    setAcks(m.acknowledged);
  }, [m.checkId, m.selected, m.acknowledged]);

  // While the check runs: read the page again (fast, then slower), and start a check nobody runs.
  useEffect(() => {
    if (m.phase !== "checking") return;
    let live = true;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (!live) return;
      setNow(Date.now());
      timer = setTimeout(tick, pollDelay(Date.now() - since, m.pollAfter));
    };
    const tick = async () => {
      if (document.hidden) return schedule();
      try {
        await reload();
        failures = 0;
        setPollNote("");
      } catch {
        failures += 1;
        if (failures >= 3) setPollNote(t.network || TEXT.network_poll);
      }
      schedule();
    };
    if (m.resume && Date.now() - lastResume.current > RESUME_EVERY_MS) {
      lastResume.current = Date.now();
      call(fetcher, "POST", `${base}/method-check`).catch(() => undefined);
    }
    schedule();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [m.phase, m.pollAfter, m.resume, base, fetcher, reload, since, t.network]);

  async function retry() {
    if (busy) return;
    setAlert("");
    setBusy("retry");
    try {
      const answer = await call(fetcher, "POST", `${base}/method-check`);
      if (answer.status === 200) {
        setSince(Date.now());
        lastResume.current = Date.now();
        await reload();
      } else if (answer.status === 429) setAlert(msgOf(answer, TEXT.tooMany));
      else if (answer.status === 404) setAlert(t.closed);
      else setAlert(msgOf(answer, TEXT.server));
    } catch {
      setAlert(TEXT.network);
    }
    setBusy("");
  }

  async function confirm() {
    if (busy || !choice) return;
    setAlert("");
    const option = m.options.find((o) => o.key === choice);
    const codes = option?.warnings.map((w) => w.code) ?? [];
    const missing = codes.filter((c) => !acks.includes(c));
    if (missing.length) {
      setAckError({ message: t.ack_error, codes: missing });
      document.getElementById(`ack-${choice}-${missing[0]}`)?.focus();
      return;
    }
    setAckError({ message: "", codes: [] });
    setBusy("confirm");
    try {
      const answer = await call(fetcher, "POST", `${base}/method`, { check_id: m.checkId, method_key: choice, acknowledged: codes });
      if (answer.status === 200) {
        onConfirmed();
        await reload();
      } else if (answer.status === 422 && answer.data.code === "ACKNOWLEDGMENT_REQUIRED") {
        const asked = Array.isArray(answer.data.missing) ? (answer.data.missing as unknown[]).filter((c): c is string => typeof c === "string") : [];
        setAckError({ message: msgOf(answer, t.ack_error), codes: asked });
      } else if (answer.status === 409 && answer.data.code === "ORDER_COMPLETED") {
        setAlert(msgOf(answer, TEXT.paid));
      } else if (answer.status === 409 || answer.status === 422) {
        // Checked again meanwhile, or no longer offered: the new result, then the reason.
        await reload();
        setAlert(msgOf(answer, TEXT.server));
      } else if (answer.status === 429) setAlert(msgOf(answer, TEXT.tooMany));
      else if (answer.status === 404) setAlert(t.closed);
      else setAlert(msgOf(answer, TEXT.server));
    } catch {
      setAlert(TEXT.network);
    }
    setBusy("");
  }

  const elapsed = now - since;
  const showCard = m.phase === "result" || (m.phase === "confirmed" && changing);
  const actions = (primary: "is-solid" | "is-quiet" = "is-solid") => (
    <div className="dash-order-actions">
      <a className={`dash-btn ${primary}`} href={m.editUrl}>
        {t.edit}
      </a>
      <a className="dash-btn is-quiet" href={m.mailto}>
        {t.email}
      </a>
    </div>
  );
  const contactKnown = m.contactKnown ? <p className="dash-card-sub">{t.contact_known}</p> : null;

  return (
    <section className="dash-card dash-method" aria-labelledby="method-title">
      <h2 id="method-title" className="fe-visually-hidden">
        Method check
      </h2>
      {alert && (
        <p className="dash-form-alert" role="alert">
          {alert}
        </p>
      )}

      {m.phase === "confirmed" && !changing && m.options.length > 0 && (
        <div className="dash-method-done">
          <p>
            <span className="dash-method-dot is-done" aria-hidden="true" />
            {t.method}
            <strong>{m.confirmedLabel}</strong> <span className="dash-method-tag">{t.confirmed}</span>
          </p>
          <button type="button" className="dash-link dash-method-change" onClick={onChange}>
            {t.change}
            <span className="fe-visually-hidden">{t.change_hidden}</span>
          </button>
        </div>
      )}

      {showCard && m.options.length > 0 && (
        <div className="dash-method-card is-supported">
          <h3 className="dash-method-headline" ref={headline} tabIndex={-1}>
            {m.card.headline}
          </h3>
          {m.card.why.length > 0 && (
            <ul className="dash-method-why">
              {m.card.why.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <details className="dash-method-different" open={choice !== m.options[0]?.key || undefined}>
            <summary>{t.different}</summary>
            <fieldset className="dash-method-choice">
              <legend>{t.choice}</legend>
              {[...m.options.map((o) => ({ key: o.key, label: o.label, suggested: o.key === m.options[0]?.key })), { key: "", label: t.none, suggested: false }].map((o) => (
                <label key={o.key || "none"} className={choice === o.key ? "dash-choice is-on" : "dash-choice"}>
                  <input type="radio" name="method-choice" value={o.key} checked={choice === o.key} onChange={() => {
                    setChoice(o.key);
                    setAckError({ message: "", codes: [] });
                  }} />
                  <span>
                    {o.label}
                    {o.suggested && <span className="dash-method-tag is-soft">{t.suggested}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
          </details>

          {m.options
            .filter((o) => o.key === choice)
            .map((o) => (
              <div key={o.key} className="dash-method-panel">
                {o.info.map((i) => (
                  <p key={i} className="dash-order-note">
                    {i}
                  </p>
                ))}
                {o.warnings.length > 0 && (
                  <fieldset className="dash-method-acks">
                    <legend>{t.acks}</legend>
                    {o.warnings.map((w) => (
                      <label key={w.code} className="dash-check">
                        <input
                          type="checkbox"
                          id={`ack-${o.key}-${w.code}`}
                          checked={acks.includes(w.code)}
                          aria-invalid={ackError.codes.includes(w.code) || undefined}
                          aria-describedby="method-ack-error"
                          onChange={(e) => {
                            const next = e.target.checked ? [...acks, w.code] : acks.filter((c) => c !== w.code);
                            setAcks(next);
                            if (o.warnings.every((x) => next.includes(x.code))) setAckError({ message: "", codes: [] });
                          }}
                        />
                        <span>{w.text}</span>
                      </label>
                    ))}
                  </fieldset>
                )}
              </div>
            ))}

          {!choice && (
            <div className="dash-method-panel dash-method-stop">
              <p className="dash-method-stop-head">{t.none_headline}</p>
              <p>{t.none_hint}</p>
              {actions()}
            </div>
          )}
          <p className="dash-field-error" id="method-ack-error" hidden={!ackError.message}>
            {ackError.message}
          </p>
          {choice && (
            <div className="dash-order-actions">
              <button type="button" className="dash-btn is-solid" onClick={confirm} disabled={busy === "confirm"} aria-busy={busy === "confirm"}>
                {confirmLabel(m, choice)}
              </button>
            </div>
          )}
          {m.options
            .filter((o) => o.key === choice)
            .map((o) => (
              <div key={o.key} className="dash-method-scope">
                <details>
                  <summary>{t.covers}</summary>
                  <ul>
                    {o.covers.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </details>
                <details>
                  <summary>{t.not_covered}</summary>
                  <ul>
                    {o.notCovered.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </details>
                <p className="dash-card-sub">{o.standard}</p>
              </div>
            ))}
          <p className="dash-card-sub">{t.charged}</p>
        </div>
      )}

      {m.phase === "result" && m.options.length === 0 && m.verdict === "clarify" && (
        <div className="dash-method-card is-clarify">
          <h3 className="dash-method-headline">{m.card.headline}</h3>
          {m.card.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
          {m.card.words.length > 0 && (
            <>
              <p className="dash-card-sub">{t.words}</p>
              <ul className="dash-method-words">
                {m.card.words.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </>
          )}
          {contactKnown}
          <div className="dash-order-actions">
            <a className="dash-btn is-solid" href={m.clarifyUrl}>
              {m.card.action}
            </a>
            {m.contactKnown && (
              <a className="dash-btn is-quiet" href={m.mailto}>
                {t.email}
              </a>
            )}
          </div>
          <p className="dash-card-sub">{m.card.charged}</p>
        </div>
      )}

      {m.phase === "result" && m.options.length === 0 && m.verdict === "not_supported" && (
        <div className="dash-method-card is-stop">
          <h3 className="dash-method-headline">{m.card.headline}</h3>
          {m.card.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
          {m.card.hint && <p className="dash-order-note">{m.card.hint}</p>}
          {contactKnown}
          {actions()}
          <p className="dash-card-sub">{m.card.charged}</p>
        </div>
      )}

      {m.phase === "result" && m.options.length === 0 && m.verdict && m.verdict !== "clarify" && m.verdict !== "not_supported" && (
        <div className="dash-method-card is-undetermined">
          <h3 className="dash-method-headline">{m.card.headline}</h3>
          {m.card.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
          {m.card.retry ? (
            <>
              {m.card.headline === t.review_headline && contactKnown}
              <div className="dash-order-actions">
                <button type="button" className="dash-btn is-solid" onClick={retry} disabled={busy === "retry"} aria-busy={busy === "retry"}>
                  {t.retry}
                </button>
              </div>
            </>
          ) : (
            <>
              {contactKnown}
              {actions()}
            </>
          )}
          <p className="dash-card-sub">{m.card.charged}</p>
        </div>
      )}

      <details className="dash-method-checked" open={m.phase === "checking" || undefined}>
        <summary>{m.phase === "checking" ? t.checking : t.checked}</summary>
        <ol className="dash-method-rows">
          {m.rows.map((row) => (
            <li key={row.key} className={`dash-method-row is-${row.state}`}>
              <span className={`dash-method-dot is-${row.state}`} aria-hidden="true" />
              <span>
                <span className="dash-method-row-label">
                  {row.label}
                  <span className="fe-visually-hidden">: {row.status}</span>
                </span>
                {row.detail && <span className="dash-method-row-detail">{row.detail}</span>}
              </span>
            </li>
          ))}
        </ol>
        {m.chips.length > 0 && (
          <ul className="dash-method-chips">
            {m.chips.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
        {m.phase === "checking" && (
          <>
            <p className="dash-card-sub" aria-live="polite">
              {pollNote || (elapsed >= STUCK_AFTER_MS ? t.stuck : elapsed >= SLOW_AFTER_MS ? t.slow : t.wait)}
            </p>
            {elapsed >= STUCK_AFTER_MS && (
              <div className="dash-order-actions">
                <button type="button" className="dash-btn is-quiet" onClick={retry} disabled={busy === "retry"}>
                  {t.retry}
                </button>
              </div>
            )}
          </>
        )}
      </details>
    </section>
  );
}

// ── The study, a code, and on to Stripe ───────────────────────────────────────────────────────────────────────

interface Applied {
  code: string;
  tier: string;
  total: number | null;
}

function Study({ step, base, fetcher, locked, lock, titleRef, go, reload }: { step: StepTwo; base: string; fetcher: typeof fetch; locked: boolean; lock: string; titleRef: React.RefObject<HTMLHeadingElement | null>; go: (url: string) => void; reload: () => Promise<PageState | null> }) {
  const [tier, setTier] = useState(step.study || step.tiers.find((t) => t.selected)?.key || "");
  const [code, setCode] = useState(step.code);
  const [codeNote, setCodeNote] = useState<{ text: string; tone: "" | "ok" | "warn" }>({ text: "", tone: "" });
  const [codeInvalid, setCodeInvalid] = useState(false);
  const [switchTo, setSwitchTo] = useState("");
  const [applied, setApplied] = useState<Applied>({ code: "", tier: "", total: null });
  const [business, setBusiness] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState("");
  const [busy, setBusy] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);

  const chosen = step.tiers.find((t) => t.key === tier) ?? null;
  const free = !!chosen && !!applied.code && applied.tier === chosen.key && applied.total === 0;
  const payLabel = locked ? lock : busy ? "Opening Stripe…" : !chosen ? "Continue to secure payment" : free ? "Continue to Stripe: $0" : `Continue to secure payment: ${dollars(chosen.amount)}`;

  const quote = useCallback(
    async (forTier: string, forCode: string) => {
      setSwitchTo("");
      setCodeInvalid(false);
      setApplied({ code: "", tier: "", total: null });
      const value = forCode.trim();
      if (!value) {
        setCodeNote({ text: "", tone: "" });
        return;
      }
      const t = step.tiers.find((x) => x.key === forTier);
      if (!t) {
        setCodeNote({ text: "Choose a study first, then apply the code.", tone: "warn" });
        return;
      }
      setCodeNote({ text: "Checking the code…", tone: "" });
      let answer: Answer;
      try {
        answer = await call(fetcher, "POST", `${base}/quote`, { tier: t.key, code: value });
      } catch {
        setCodeNote({ text: TEXT.network, tone: "warn" });
        return;
      }
      if (answer.status === 429) return setCodeNote({ text: TEXT.tooMany, tone: "warn" });
      if (answer.status !== 200) return setCodeNote({ text: msgOf(answer, TEXT.server), tone: "warn" });
      const q = readQuote(answer.data);
      const shown = q.code || value.toUpperCase();
      if (q.status === "invitation") {
        setApplied({ code: shown, tier: q.tier, total: q.total });
        setCodeNote({ text: `Invitation code applied: ${t.label}, ${dollars(q.total ?? 0)}.`, tone: "ok" });
      } else if (q.status === "valid") {
        setApplied({ code: shown, tier: q.tier, total: q.total });
        setCodeNote({ text: `Code ${shown} applied: ${t.label} ${dollars(q.total ?? 0)}.`, tone: "ok" });
      } else if (q.status === "wrong_tier") {
        const other = step.tiers.find((x) => x.key === q.codeTier);
        setCodeNote({ text: `This code is for the ${other ? other.label : "other study"}.`, tone: "warn" });
        if (other) setSwitchTo(other.key);
      } else if (q.status === "paused") {
        setCodeNote({ text: `Codes are paused right now. Please contact ${step.support}.`, tone: "warn" });
      } else if (q.status === "invalid") {
        setCodeNote({ text: q.message || TEXT.invalid, tone: "warn" });
        setCodeInvalid(true);
      } else {
        setCodeNote({ text: "", tone: "" });
      }
    },
    [base, fetcher, step.support, step.tiers],
  );

  // A code the order already holds (an invitation) is checked once the study is open.
  const quotedOnce = useRef(false);
  useEffect(() => {
    if (locked || quotedOnce.current || !step.code || !tier) return;
    quotedOnce.current = true;
    void quote(tier, step.code);
  }, [locked, quote, step.code, tier]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || locked) return;
    setAlert("");
    const errs: Record<string, string> = {};
    if (!chosen) errs.tier = TEXT.chooseTier;
    if (!business) errs.business_confirmation = TEXT.business;
    if (!terms) errs.terms_accepted = TEXT.terms;
    setErrors(errs);
    if (errs.tier) return document.querySelector<HTMLInputElement>('input[name="tier"]')?.focus();
    if (errs.business_confirmation || errs.terms_accepted) return document.getElementById(errs.business_confirmation ? "business_confirmation" : "terms_accepted")?.focus();
    setBusy(true);
    let answer: Answer;
    try {
      answer = await call(fetcher, "POST", `${base}/checkout`, { tier: chosen!.key, code: code.trim() || null, business_confirmation: true, terms_accepted: true });
    } catch {
      setBusy(false);
      setAlert(TEXT.network);
      return;
    }
    if (answer.status === 200 && followable(answer.data.checkout_url, step.checkoutPrefix, window.location.origin)) {
      go(answer.data.checkout_url as string);
      return;
    }
    setBusy(false);
    const d = answer.data;
    if (answer.status === 409 && d.code === "DETAILS_REQUIRED" && typeof d.next === "string" && d.next.startsWith("/order/") && !d.next.startsWith("/order//")) {
      go(d.next + (typeof d.field === "string" && /^[A-Za-z0-9_-]+$/.test(d.field) ? `#${d.field}` : ""));
      return;
    }
    if (answer.status === 409 && d.code === "METHOD_NOT_CONFIRMED") {
      setAlert(msgOf(answer, TEXT.server));
      void reload();
    } else if (answer.status === 409) {
      const told = d.code === "CHECKOUT_CHANGED" || d.code === "PROJECT_TYPE_NOT_SUPPORTED" || d.code === "ORDER_COMPLETED";
      setAlert(told ? msgOf(answer, TEXT.paid) : TEXT.paid);
    } else if (answer.status === 429) setAlert(msgOf(answer, TEXT.tooMany));
    else if (answer.status === 503) setAlert(msgOf(answer, TEXT.unavailable));
    else if (answer.status === 422 && d.code === "CODE_WRONG_TIER") void quote(tier, code);
    else if (answer.status === 422 && d.code === "CODE_INVALID") {
      setApplied({ code: "", tier: "", total: null });
      setCodeNote({ text: msgOf(answer, TEXT.invalid), tone: "warn" });
      setCodeInvalid(true);
      codeInput.current?.focus();
    } else if (answer.status === 422 || answer.status === 404) setAlert(msgOf(answer, TEXT.server));
    else setAlert(TEXT.server);
  }

  return (
    <form className="dash-card dash-order-study" noValidate onSubmit={submit} aria-labelledby="study-title">
      <fieldset className="dash-study-fields" disabled={locked}>
        {locked && <p className="dash-order-lock">{lock}</p>}
        <h2 id="study-title" className="dash-card-title" ref={titleRef} tabIndex={-1}>
          Your study
        </h2>
        <div className="dash-tiers" role="radiogroup" aria-labelledby="study-title" aria-describedby="tier-error">
          {step.tiers.map((t) => (
            <label key={t.key} className={tier === t.key ? "dash-tier is-on" : "dash-tier"}>
              <input
                type="radio"
                name="tier"
                value={t.key}
                checked={tier === t.key}
                onChange={() => {
                  setTier(t.key);
                  setErrors((e) => ({ ...e, tier: "" }));
                  if (code.trim()) void quote(t.key, code);
                }}
              />
              <span className="dash-tier-head">
                <span className="dash-tier-name">{t.label}</span>
                {t.recommended && !(applied.code && applied.tier === "eligibility") && <span className="dash-method-tag is-soft">Recommended</span>}
              </span>
              <span className="dash-tier-price">{t.price}</span>
              <span className="dash-tier-text">{t.description}</span>
              <span className="dash-tier-delivery">{t.delivery}, after Green Earth review.</span>
            </label>
          ))}
        </div>
        <p className="dash-field-error" id="tier-error" hidden={!errors.tier}>
          {errors.tier}
        </p>

        <div className="dash-field">
          <label htmlFor="order-code">
            Have a code? <span className="dash-optional">(optional)</span>
          </label>
          <div className="dash-code-row">
            <input
              ref={codeInput}
              id="order-code"
              className="dash-input"
              type="text"
              maxLength={32}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="characters"
              value={code}
              aria-invalid={codeInvalid || undefined}
              aria-describedby="order-code-status"
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void quote(tier, code);
                }
              }}
            />
            <button type="button" className="dash-btn is-quiet" onClick={() => void quote(tier, code)}>
              Apply
            </button>
          </div>
          <p className={codeNote.tone ? `dash-code-status is-${codeNote.tone}` : "dash-code-status"} id="order-code-status" aria-live="polite">
            {codeNote.text}
          </p>
          {switchTo && (
            <button
              type="button"
              className="dash-btn is-quiet dash-code-switch"
              onClick={() => {
                setTier(switchTo);
                void quote(switchTo, code);
              }}
            >
              Switch to {step.tiers.find((x) => x.key === switchTo)?.label}
            </button>
          )}
        </div>

        <div className="dash-study-confirms">
          <label className="dash-check">
            <input id="business_confirmation" type="checkbox" checked={business} aria-invalid={!!errors.business_confirmation || undefined} aria-describedby="business_confirmation-error" onChange={(e) => {
              setBusiness(e.target.checked);
              if (e.target.checked) setErrors((x) => ({ ...x, business_confirmation: "" }));
            }} />
            <span>I am ordering on behalf of {step.organisation || "my organisation"}, a business or organisation, not as a private consumer.</span>
          </label>
          <p className="dash-field-error" id="business_confirmation-error" hidden={!errors.business_confirmation}>
            {errors.business_confirmation}
          </p>
          <label className="dash-check">
            <input id="terms_accepted" type="checkbox" checked={terms} aria-invalid={!!errors.terms_accepted || undefined} aria-describedby="terms_accepted-error" onChange={(e) => {
              setTerms(e.target.checked);
              if (e.target.checked) setErrors((x) => ({ ...x, terms_accepted: "" }));
            }} />
            <span>
              I accept the{" "}
              <a href={step.termsUrl} target="_blank" rel="noopener">
                Feasibility.Earth Terms of Service<span className="fe-visually-hidden"> (opens in a new tab)</span>
              </a>
              .
            </span>
          </label>
          <p className="dash-field-error" id="terms_accepted-error" hidden={!errors.terms_accepted}>
            {errors.terms_accepted}
          </p>
        </div>

        {alert && (
          <p className="dash-form-alert" role="alert">
            {alert}
          </p>
        )}
        <div className="dash-study-submit">
          <button type="submit" className="dash-btn is-solid dash-order-cta" disabled={busy} aria-busy={busy}>
            {payLabel}
          </button>
          <p className="dash-card-sub">{step.microcopy}</p>
        </div>
      </fieldset>
    </form>
  );
}
