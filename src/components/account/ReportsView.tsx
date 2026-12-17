"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DashboardShell, NEW_STUDY_HREF, useAccount } from "@/components/dashboard/DashboardShell";
import { formatNumber, formatPct, formatTonnes } from "@/lib/dashboard";
import { ApiError, apiFetch } from "@/lib/api/client";
import { type OrderCard, overview, readOrders, reportHref, resultsHref, shortDate } from "@/lib/orders";

export const REPORTS_HREF = "/account/reports";

/**
 * GET /account/reports: every report released to the customer, newest first, in one table: the study, its area,
 * eligible share and expected carbon (when the release kept its figures, FET-85), when it was released, and its
 * results, PDF and history. Orders still being analysed or in expert review are counted with a link to the orders,
 * as nothing is shown before Green Earth releases it. The orders come from GET /api/account/orders, which reads only
 * this account's orders (ISO/IEC 27001:2022 A.5.15) and only whitelisted fields (GDPR Art. 5(1)(c)).
 */
export interface ReportsViewProps {
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
}

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; orders: OrderCard[] };

export function ReportsView({ support, privacyUrl, fetcher }: ReportsViewProps) {
  const account = useAccount(fetcher);
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const fetchOrders = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      const body = await apiFetch("/api/account/orders", {}, fetcher);
      setLoad({ state: "ready", orders: readOrders(body) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(REPORTS_HREF)}`);
        return;
      }
      setLoad({ state: "error" });
    }
  }, [fetcher]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const board = overview(load.state === "ready" ? load.orders : []);
  const reports = board.ready;
  const coming = board.analysing.length + board.review.length;

  return (
    <DashboardShell
      current={REPORTS_HREF}
      page="Reports"
      account={account}
      support={support}
      privacyUrl={privacyUrl}
      menu="customer"
      actions={
        <a className="dash-btn is-solid" href={NEW_STUDY_HREF}>
          Start a new study
        </a>
      }
    >
      <div className="dash-head">
        <h1 className="dash-title">Reports</h1>
        <p className="dash-sub">Your released feasibility reports. Each one was reviewed by a Green Earth specialist before it was released to you.</p>
      </div>

      {load.state === "loading" && (
        <div className="dash-skeleton" aria-busy="true">
          <span className="fe-visually-hidden">Loading your reports…</span>
          <div className="dash-card is-ghost" />
        </div>
      )}

      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load your reports just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void fetchOrders()}>
            Try again
          </button>
        </div>
      )}

      {load.state === "ready" && reports.length === 0 && (
        <div className="dash-card dash-empty">
          <h2 className="dash-card-title">No reports yet</h2>
          {coming > 0 ? (
            <p>
              {coming === 1 ? "One study is" : `${formatNumber(coming)} studies are`} on the way. A report appears here once our specialists have reviewed and released it.
            </p>
          ) : (
            <p>Order an Eligibility Check or a Full Feasibility Study. Once a specialist has reviewed it, the report appears here to read and download.</p>
          )}
          {coming > 0 ? (
            <Link className="dash-btn is-solid" href="/account/orders">
              See your orders
            </Link>
          ) : (
            <a className="dash-btn is-solid" href={NEW_STUDY_HREF}>
              Start a study
            </a>
          )}
        </div>
      )}

      {load.state === "ready" && reports.length > 0 && (
        <section className="dash-card" aria-labelledby="reportsList">
          <div className="dash-card-head">
            <h2 className="dash-card-title" id="reportsList">
              {reports.length === 1 ? "1 report" : `${formatNumber(reports.length)} reports`}
            </h2>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table is-projects">
              <thead>
                <tr>
                  <th scope="col">Study</th>
                  <th scope="col" className="is-num">
                    Area
                  </th>
                  <th scope="col">Eligible</th>
                  <th scope="col" className="is-num">
                    Carbon
                  </th>
                  <th scope="col">Released</th>
                  <th scope="col">
                    <span className="fe-visually-hidden">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {reports.map((o) => (
                  <ReportRow key={o.publicId} order={o} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {load.state === "ready" && reports.length > 0 && coming > 0 && (
        <p className="dash-home-all">
          {coming === 1 ? "One more study is" : `${formatNumber(coming)} more studies are`} on the way: <Link href="/account/orders">see your orders</Link>
        </p>
      )}

      <p className="dash-orders-help">
        Questions about a report? Reply to any of our emails or write to <a href={`mailto:${support}`}>{support}</a>.
      </p>
    </DashboardShell>
  );
}

const DASH = <span className="dash-muted">—</span>;

/** One released report: its figures when the release kept them (else a dash, never a guess), and what opens it. */
function ReportRow({ order: o }: { order: OrderCard }) {
  const f = o.figures;
  const id = encodeURIComponent(o.publicId);
  const pct = f?.eligiblePct ?? (f?.hectares && f.eligibleHa !== null ? (f.eligibleHa / f.hectares) * 100 : null);
  return (
    <tr>
      <th scope="row">
        {o.results ? (
          <Link className="dash-project" href={resultsHref(o)}>
            {o.projectName}
          </Link>
        ) : (
          <span className="dash-project">{o.projectName}</span>
        )}
        <span className="dash-project-meta">{[o.ref, o.tier].filter(Boolean).join(" · ")}</span>
      </th>
      <td className="is-num">{f?.hectares === null || f?.hectares === undefined ? DASH : <>{formatNumber(f.hectares)} ha</>}</td>
      <td>
        {pct === null || pct === undefined ? (
          DASH
        ) : (
          <span className="dash-meter-cell">
            <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="dash-meter" aria-hidden="true">
              <rect x="0" y="0" width="100" height="6" className="dash-track" />
              <rect x="0" y="0" width={Math.min(Math.max(pct, 0), 100)} height="6" className="dash-fill is-eligible" />
            </svg>
            {formatPct(pct)}
          </span>
        )}
      </td>
      <td className="is-num">{f?.carbon ? <>{formatTonnes(f.carbon.avg)} t</> : DASH}</td>
      <td className="dash-nowrap">{o.releasedAt ? shortDate(o.releasedAt) : "—"}</td>
      <td className="dash-nowrap">
        {o.results && (
          <>
            <Link className="dash-btn is-small is-solid" href={resultsHref(o)} aria-label={`Results of ${o.projectName}`}>
              Results
            </Link>{" "}
          </>
        )}
        <a className={`dash-btn is-small${o.results ? "" : " is-solid"}`} href={reportHref(o)} aria-label={`Download the report for ${o.projectName} (PDF)`}>
          PDF
        </a>{" "}
        <Link className="dash-btn is-small" href={`/account/orders/${id}`} aria-label={`History of ${o.projectName}`}>
          History
        </Link>
      </td>
    </tr>
  );
}
