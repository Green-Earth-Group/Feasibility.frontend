"use client";

import { useState } from "react";
import { cx } from "@/lib/cx";
import type { Fact, Inline, OrderAdminData, PanelAction } from "./read";

/**
 * The "Customer order" panel on /project/{id}, for admins (templates/components/order_admin_panel.html +
 * static/js/order_admin.js). Each button posts one action to POST /api/admin/orders/{order_id} after a confirmation;
 * the answer is printed as text; on success the page reloads so the panel shows the new state.
 */
export function Parts({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.tag === "text" ? (
          <span key={i}>{p.text}</span>
        ) : p.tag === "a" ? (
          <a key={i} className={p.className} href={p.href}>{p.text}</a>
        ) : p.tag === "strong" ? (
          <strong key={i} className={p.className}>{p.text}</strong>
        ) : (
          <span key={i} className={p.className} title={p.title}>{p.text}</span>
        ),
      )}
    </>
  );
}

function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl className="oa-facts">
      {facts.map((f, i) => [
        <dt key={`t${i}`}>{f.term}</dt>,
        <dd key={`d${i}`} className={f.className || undefined}><Parts parts={f.parts} /></dd>,
      ])}
    </dl>
  );
}

export interface OrderAdminPanelProps {
  data: OrderAdminData;
  fetcher?: typeof fetch;
  /** Called after a successful action (default: reload the page after 1.2 s, as order_admin.js does). */
  onDone?: () => void;
}

export function OrderAdminPanel({ data, fetcher = fetch, onDone }: OrderAdminPanelProps) {
  const [status, setStatus] = useState<{ text: string; bad: boolean }>({ text: "", bad: false });
  const [busy, setBusy] = useState<number | null>(null);
  const [methodKey, setMethodKey] = useState("");
  const [methodNote, setMethodNote] = useState("");

  if (data.error) {
    return (
      <section className="oa-panel" aria-labelledby="oaTitle">
        <h2 id="oaTitle">Customer order</h2>
        <p className="oa-warn">The order behind this project could not be read. Check the logs.</p>
      </section>
    );
  }

  const { ref, emailsOn, pdfEtag, review } = { ...data, review: data.fixes.review };
  const say = (text: string, bad: boolean) => setStatus({ text, bad });

  function methodChoice(): Record<string, unknown> | null {
    if (!review) return null;
    const reason = methodNote.trim();
    const min = review.noteMin;
    if (!methodKey) {
      say("Choose the method the study runs first.", true);
      document.getElementById("oaMethodKey")?.focus();
      return null;
    }
    if (reason.length < min) {
      say(`Say why this method fits (at least ${min} characters).`, true);
      document.getElementById("oaMethodNote")?.focus();
      return null;
    }
    const named = review.options.find((o) => o.value === methodKey)?.label ?? methodKey;
    const text = `Accept the payment for ${ref} and run the study as ${named}? The project is created and the analysis starts.`;
    return window.confirm(text) ? { decision: "accept", method_key: methodKey, note: reason } : null;
  }

  function ask(b: PanelAction): Record<string, unknown> | null {
    const action = b.action;
    if (action === "release") {
      const tail = emailsOn ? " They receive an email now." : " Automated emails are off, so they are not emailed yet.";
      if (!window.confirm(`Release the report for ${ref} to the customer?${tail}`)) return null;
      const note = window.prompt("Note for the release history (optional):", "");
      return note === null ? null : { note: note || null, pdf_etag: pdfEtag };
    }
    if (action === "unrelease") {
      const reason = window.prompt(`Withdraw the release for ${ref}? The customer loses access at once. Reason:`, "");
      return reason ? { reason } : null;
    }
    if (action === "resend-confirmation") {
      return window.confirm(`Send a new confirmation link for ${ref} to the address on the order?`) ? {} : null;
    }
    if (action === "change-email") {
      const checked = window.confirm(
        "Correct the email only after a written identity check: the requester quoted the order reference, the " +
          "organisation and the tax registration number, and they match this panel. Done?",
      );
      if (!checked) return null;
      const email = window.prompt(`New email address for ${ref}:`, "");
      return email ? { email, identity_checked: true } : null;
    }
    if (action === "resolve-review") {
      const decision = b.decision;
      if (decision === "accept" && b.methodChoice) return methodChoice();
      const text =
        decision === "accept"
          ? `Accept the payment for ${ref}? The project is created and the analysis starts.`
          : `Reject the payment for ${ref}? The order is marked refunded; refund it in the Stripe Dashboard.`;
      return window.confirm(text) ? { decision } : null;
    }
    if (action === "method-recheck") {
      return window.confirm(`Check the method of ${ref} again? Any method the customer confirmed is cleared, and their count of checks starts again.`) ? {} : null;
    }
    if (action === "retry-fulfilment") {
      return window.confirm(`Retry creating the project for ${ref}?`) ? {} : null;
    }
    if (action === "mark-refunded") {
      const note = window.prompt(`Mark ${ref} refunded (refund it in the Stripe Dashboard first). Note:`, "");
      return note === null ? null : { note: note || null };
    }
    if (action === "rebuild-pdf") return {};
    return null;
  }

  async function run(b: PanelAction, key: number) {
    if (b.disabled || busy === key) return;
    const extra = ask(b);
    if (extra === null) return;
    setBusy(key);
    say("Working…", false);
    let response: Response;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let body: any = null;
    try {
      response = await fetcher(`/api/admin/orders/${encodeURIComponent(data.orderId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: b.action, ...extra }),
      });
      body = await response.json();
    } catch {
      setBusy(null);
      say("The request did not reach the server. Try again.", true);
      return;
    }
    if (response.ok && body && body.ok) {
      say(typeof body.msg === "string" ? body.msg : "Done.", false);
      if (onDone) onDone();
      else window.setTimeout(() => window.location.reload(), 1200);
      return;
    }
    setBusy(null);
    say(body && typeof body.msg === "string" ? body.msg : "That did not work.", true);
  }

  const actions = (list: PanelAction[], base: number) => (
    <div className="oa-actions">
      {list.map((a, i) =>
        a.kind === "link" ? (
          <a key={i} className={a.className} href={a.href} id={a.id} target={a.target} rel={a.target ? "noopener" : undefined}>{a.text}</a>
        ) : (
          <button key={i} type="button" className={a.className} data-oa-action={a.action} data-decision={a.decision} disabled={a.disabled || busy === base + i} onClick={() => run(a, base + i)}>
            {a.text}
          </button>
        ),
      )}
    </div>
  );

  const mc = data.method;
  const subs = data.submissions;
  return (
    <section className="oa-panel" id="orderAdmin" aria-labelledby="oaTitle" data-order-id={data.orderId} data-ref={ref} data-emails-on={emailsOn ? "1" : "0"} data-pdf-etag={pdfEtag ?? ""}>
      <div className="oa-head">
        <h2 id="oaTitle">Customer order <span className="oa-ref">{ref}</span></h2>
        <span className={data.chip.className}>{data.chip.text}</span>
      </div>

      <div className="oa-grid">
        {data.facts.map((f, i) => <Facts key={i} facts={f} />)}
      </div>

      {subs && (
        <section className="oa-submissions" aria-labelledby="oaEarlierTitle">
          <h3 id="oaEarlierTitle">Earlier submissions from this contact</h3>
          {subs.earlier.length ? (
            <ul className="oa-earlier">
              {subs.earlier.map((s, i) => <li key={i}><a href={s.href}>{s.ref}</a>{s.rest}</li>)}
            </ul>
          ) : (
            subs.none && <p className="oa-note">{subs.none}</p>
          )}
          {subs.lead && <p className="oa-note"><Parts parts={subs.lead} /></p>}
        </section>
      )}

      <div className={cx("oa-area", data.area.warn && "is-warn")}>
        <Parts parts={data.area.parts} />
      </div>

      {mc && (
        <section className={cx("oa-method", mc.warn && "is-warn")} id="oaMethod" aria-labelledby="oaMethodTitle">
          <h3 id="oaMethodTitle">Method check</h3>
          {mc.legacy ? (
            mc.notes.map((n, i) => <p key={i} className="oa-note">{n}</p>)
          ) : (
            <>
              <div className="oa-grid">{mc.facts.map((f, i) => <Facts key={i} facts={f} />)}</div>
              {mc.chips && <p className="oa-chips">{mc.chips}</p>}
              {mc.warnings.length > 0 && (
                <ul className="oa-method-warnings">
                  {mc.warnings.map((w, i) => <li key={i} className={w.className}><strong>{w.strong}</strong> {w.text}</li>)}
                </ul>
              )}
              {mc.notes.map((n, i) => <p key={i} className="oa-note">{n}</p>)}
            </>
          )}
          {mc.drift && !mc.legacy && <p className={cx("oa-drift", mc.drift.warn && "is-warn")}><Parts parts={mc.drift.parts} /></p>}
          {mc.hasDetails && (
            <details className="oa-method-details">
              <summary>Rule table and guards</summary>
              {mc.rules.length > 0 && (
                <div className="oa-table-wrap">
                  <table className="oa-rules">
                    <thead><tr><th scope="col">Rule</th><th scope="col">Value</th><th scope="col">Threshold</th><th scope="col">Outcome</th></tr></thead>
                    <tbody>
                      {mc.rules.map((r, i) => (
                        <tr key={i} className={r.className || undefined}>{r.cells.map((c, j) => <td key={j}><Parts parts={c} /></td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {mc.guards.length > 0 && <ul className="oa-guards">{mc.guards.map((g, i) => <li key={i}>{g}</li>)}</ul>}
            </details>
          )}
        </section>
      )}

      <div className="oa-release">
        <h3>Release</h3>
        {data.release.lines.map((l, i) => <p key={i}>{l}</p>)}
        {data.release.history.length > 0 && <ul className="oa-history">{data.release.history.map((h, i) => <li key={i}>{h}</li>)}</ul>}
        <div className="oa-checklist">
          <p><strong>Before you release:</strong></p>
          <ul>{data.release.checklist.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
        {data.release.problems && <p className="oa-warn">{data.release.problems}</p>}
        {actions(data.release.actions, 0)}
      </div>

      <div className="oa-more">
        <h3>Order fixes</h3>
        {data.fixes.notes.map((n, i) => <p key={i} className="oa-note">{n}</p>)}
        {review && (
          <div className="oa-review-method" id="oaReviewMethod">
            <p><Parts parts={review.intro} /></p>
            {review.needed && (
              <>
                {review.notes.length > 0 && <ul className="oa-review-notes">{review.notes.map((n, i) => <li key={i} className="oa-warn">{n}</li>)}</ul>}
                <label htmlFor="oaMethodKey">{review.keyLabel}</label>
                <select id="oaMethodKey" value={methodKey} onChange={(e) => setMethodKey(e.target.value)}>
                  <option value="">Choose a method</option>
                  {review.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <label htmlFor="oaMethodNote">{review.noteLabel}</label>
                <textarea id="oaMethodNote" rows={2} maxLength={500} data-min={review.noteMin} value={methodNote} onChange={(e) => setMethodNote(e.target.value)} />
              </>
            )}
          </div>
        )}
        {data.fixes.actions.length > 0 && actions(data.fixes.actions, 100)}
        {data.fixes.emailsOffNote && <p className="oa-note">{data.fixes.emailsOffNote}</p>}
      </div>
      <p className={cx("oa-status", status.bad && "is-bad")} id="oaStatus" role="status" aria-live="polite">{status.text}</p>
    </section>
  );
}
