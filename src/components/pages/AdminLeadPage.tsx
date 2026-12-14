"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- the admin pages may still be the backend's: full loads */

import { useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import type { AdminLeadData, Submission } from "@/components/admin/read";
import type { Identity } from "@/components/workspace/identity";
import { cx } from "@/lib/cx";

/**
 * /admin/leads/{id} (templates/admin_lead.html + static/js/lead_admin.js): one kept lead. "Delete this lead" asks for a
 * confirmation, posts {action: "delete"} to /api/admin/orders/leads/{id}, prints the answer and on success goes back
 * to the kept leads after 2 s.
 */
function Subs({ list }: { list: Submission[] }) {
  return (
    <ul className="oa-earlier">
      {list.map((s, i) => <li key={i}><a href={s.href}>{s.ref}</a>{s.rest}</li>)}
    </ul>
  );
}

export function AdminLeadPage({ identity, lead, fetcher = fetch, onDone }: { identity: Identity; lead: AdminLeadData; fetcher?: typeof fetch; onDone?: () => void }) {
  const [status, setStatus] = useState({ text: "", bad: false });
  const [busy, setBusy] = useState(false);
  const say = (text: string, bad: boolean) => setStatus({ text, bad });

  async function remove() {
    if (busy) return;
    const sure = window.confirm(
      `Delete the lead ${lead.ref} for good? Only for an erasure request: its contact, project and verdict are ` +
        "removed and cannot be brought back.",
    );
    if (!sure) return;
    setBusy(true);
    say("Working…", false);
    let response: Response;
    let body: { ok?: boolean; msg?: unknown } | null = null;
    try {
      response = await fetcher(`/api/admin/orders/leads/${encodeURIComponent(lead.leadId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "delete" }),
      });
      body = await response.json();
    } catch {
      setBusy(false);
      say("The request did not reach the server. Try again.", true);
      return;
    }
    if (response.ok && body && body.ok) {
      say(typeof body.msg === "string" ? body.msg : "Deleted.", false);
      if (onDone) onDone();
      else window.setTimeout(() => window.location.assign("/admin/orders?tab=kept"), 2000);
      return;
    }
    setBusy(false);
    say(body && typeof body.msg === "string" ? body.msg : "That did not work.", true);
  }

  return (
    <AdminShell
      identity={identity}
      path="/admin/orders"
      documentTitle={`Lead ${lead.ref} · Feasibility.Earth admin`}
      title={`Lead ${lead.ref}`}
      subtitle="Kept for good, also after its draft is deleted. Contact the customer about this project."
    >
      <p className="ao-order-links">
        <a href="/admin/orders?tab=kept">All kept leads</a> ·{" "}
        {lead.orderUrl ? <a href={lead.orderUrl}>Open the order</a> : lead.noOrder || "The draft was deleted; the lead stays"}
      </p>
      <section className="oa-panel" id="leadAdmin" aria-labelledby="leadTitle" data-lead-id={lead.leadId} data-ref={lead.ref}>
        <div className="oa-head">
          <h2 id="leadTitle">Lead <span className="oa-ref">{lead.ref}</span></h2>
          <span className="oa-chip">{lead.chip}</span>
        </div>
        <div className="oa-grid">
          {lead.facts.map((list, i) => (
            <dl key={i} className="oa-facts">
              {list.map((f, j) => [
                <dt key={`t${j}`}>{f.term}</dt>,
                <dd key={`d${j}`} className={f.className || undefined}>{f.value}</dd>,
              ])}
            </dl>
          ))}
        </div>

        <section className="oa-submissions" aria-labelledby="leadEarlierTitle">
          <h3 id="leadEarlierTitle">Earlier submissions from this contact</h3>
          {lead.earlier.length ? <Subs list={lead.earlier} /> : <p className="oa-note">{lead.earlierNone || "None: this is the first submission from this contact."}</p>}
          {lead.later.length > 0 && (
            <>
              <h3>Later submissions from this contact</h3>
              <Subs list={lead.later} />
            </>
          )}
        </section>

        <div className="oa-more">
          <h3>Erasure</h3>
          <p className="oa-note">Delete this lead only when the customer asks us to delete their details. It cannot be undone; the log keeps the lead&apos;s id only.</p>
          <div className="oa-actions">
            <button type="button" className="btn-outline" data-lead-action="delete" disabled={busy} onClick={remove}>Delete this lead</button>
          </div>
        </div>
        <p className={cx("oa-status", status.bad && "is-bad")} id="leadStatus" role="status" aria-live="polite">{status.text}</p>
      </section>
    </AdminShell>
  );
}
