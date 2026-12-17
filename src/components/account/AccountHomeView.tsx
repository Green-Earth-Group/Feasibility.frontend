"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AreaSplit } from "@/components/dashboard/Charts";
import { DashboardShell, NEW_STUDY_HREF, useAccount } from "@/components/dashboard/DashboardShell";
import { CarbonOutlook, Figure as DataFigure, Section } from "@/components/dashboard/DashboardView";
import { formatNumber, formatPct, formatTonnes } from "@/lib/dashboard";
import { ApiError, apiFetch } from "@/lib/api/client";
import {
  type OrderCard,
  RAIL,
  STAGES,
  eventTime,
  longDate,
  orderAction,
  overview,
  type Portfolio,
  portfolio,
  readOrders,
  reportHref,
  resultsHref,
  shortDate,
  weekdayDate,
} from "@/lib/orders";

/**
 * GET /account: the signed-in account's overview, where a customer lands after signing in. Four figures (what needs
 * them, what is being analysed, what is in expert review, the reports ready), then the orders that need them, one
 * card per order in progress (its four steps, its latest step and when, and when the report is due), and the
 * released reports to download. Every report still goes through Green Earth's review: nothing here is shown before
 * it is released.
 *
 * Once a study is released with its results (FET-85), the overview is a data dashboard like a client's: the area
 * studied, the eligible area, the expected carbon, each released study with its figures, the carbon outlook and the
 * eligibility split, added up from the released studies only (``portfolio``), with where the other orders stand
 * beside them. An account with no released figures keeps the status board. The orders come from GET /api/account/orders, which reads only this account's orders (ISO/IEC
 * 27001:2022 A.5.15) and only whitelisted fields (GDPR Art. 5(1)(c)).
 */
export interface AccountHomeViewProps {
  /** The signed-in role, from the server: a customer gets the orders menu, a client the workspace's. */
  role: "client" | "customer";
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
}

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; orders: OrderCard[] };

export function AccountHomeView({ role, support, privacyUrl, fetcher }: AccountHomeViewProps) {
  const account = useAccount(fetcher);
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const fetchOrders = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      const body = await apiFetch("/api/account/orders", {}, fetcher);
      setLoad({ state: "ready", orders: readOrders(body) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent("/account")}`);
        return;
      }
      setLoad({ state: "error" });
    }
  }, [fetcher]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const orders = load.state === "ready" ? load.orders : [];
  const board = overview(orders);
  const inProgress = [...board.analysing, ...board.review];
  const data = portfolio(orders);
  const hasData = data.studies.length > 0;
  // With the dashboard, the released studies are in its table; the ready list keeps the PDF-only ones.
  const readyRows = hasData ? board.ready.filter((o) => !o.figures) : board.ready;
  const firstName = account?.name.split(" ")[0] ?? "";

  return (
    <DashboardShell
      current="/account"
      page="Overview"
      account={account}
      support={support}
      privacyUrl={privacyUrl}
      menu={role}
      actions={
        <a className="dash-btn is-solid" href={NEW_STUDY_HREF}>
          Start a new study
        </a>
      }
    >
      <div className="dash-head">
        <h1 className="dash-title">{firstName ? `Welcome back, ${firstName}` : "Welcome back"}</h1>
        <p className="dash-sub">Where your studies stand. Every report is reviewed by a Green Earth specialist before it is released to you.</p>
      </div>

      {load.state === "loading" && (
        <div className="dash-skeleton" aria-busy="true">
          <span className="fe-visually-hidden">Loading your orders…</span>
          <div className="dash-band is-ghost" />
          <div className="dash-card is-ghost" />
        </div>
      )}

      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load your orders just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void fetchOrders()}>
            Try again
          </button>
        </div>
      )}

      {load.state === "ready" && orders.length === 0 && (
        <div className="dash-card dash-empty">
          <h2 className="dash-card-title">No studies yet</h2>
          <p>Order an Eligibility Check or a Full Feasibility Study for your project. We analyse the land, a specialist reviews it, and the report is yours to download.</p>
          <a className="dash-btn is-solid" href={NEW_STUDY_HREF}>
            Start a study
          </a>
        </div>
      )}

      {load.state === "ready" && hasData && <DataView data={data} board={board} total={orders.length} />}

      {load.state === "ready" && orders.length > 0 && (
        <>
          {!hasData && (
          <dl className="dash-band is-four dash-home-band">
            <Figure label="Needs you" value={board.needs.length} note={board.needs.length ? "Payment or details to finish" : "Nothing waiting on you"} attention={board.needs.length > 0} />
            <Figure label="Analysing" value={board.analysing.length} note="Your site is being analysed" />
            <Figure label="In expert review" value={board.review.length} note="A specialist checks the report" />
            <Figure label="Reports ready" value={board.ready.length} note="Released to you" />
          </dl>
          )}

          {board.needs.length > 0 && (
            <section className="dash-card dash-home-needs" aria-labelledby="homeNeeds">
              <h2 className="dash-card-title" id="homeNeeds">
                Needs you
              </h2>
              <ul className="dash-home-list">
                {board.needs.map((o) => (
                  <NeedsRow key={o.publicId} order={o} />
                ))}
              </ul>
            </section>
          )}

          {inProgress.length > 0 && (
            <section aria-labelledby="homeProgress" className="dash-home-section">
              <h2 className="dash-section-title" id="homeProgress">
                In progress
              </h2>
              <div className="dash-home-cards">
                {inProgress.map((o) => (
                  <ProgressCard key={o.publicId} order={o} support={support} />
                ))}
              </div>
            </section>
          )}

          {readyRows.length > 0 && (
            <section className="dash-card" aria-labelledby="homeReady">
              <h2 className="dash-card-title" id="homeReady">
                {hasData ? "Other reports" : "Reports ready"}
              </h2>
              <ul className="dash-home-list">
                {readyRows.map((o) => (
                  <ReadyRow key={o.publicId} order={o} />
                ))}
              </ul>
            </section>
          )}

          <p className="dash-home-all">
            <Link href="/account/orders">See all your orders</Link>
          </p>
        </>
      )}

      <p className="dash-orders-help">
        Need help with an order? Reply to any of our emails or write to <a href={`mailto:${support}`}>{support}</a>.
      </p>
    </DashboardShell>
  );
}

function Figure({ label, value, note, attention = false }: { label: string; value: number; note: string; attention?: boolean }) {
  return (
    <div className={`dash-figure${attention ? " is-attention" : ""}`}>
      <dt>{label}</dt>
      <dd className="dash-figure-value">{value}</dd>
      <dd className="dash-figure-note">{note}</dd>
    </div>
  );
}

function Title({ order: o }: { order: OrderCard }) {
  return (
    <span className="dash-home-title">
      <span className="dash-project">{o.projectName}</span>
      <span className="dash-project-meta">
        {o.ref && <span className="dash-order-ref">{o.ref}</span>}
        {o.ref && o.tier && " · "}
        {o.tier}
      </span>
    </span>
  );
}

function NeedsRow({ order: o }: { order: OrderCard }) {
  const action = orderAction(o);
  const stage = o.stage ? STAGES[o.stage] : null;
  return (
    <li className="dash-home-row is-attention">
      <Title order={o} />
      {stage && <span className={`dash-chip is-${stage.tone}`}>{stage.label}</span>}
      <a className={`dash-btn is-small${action.primary ? " is-solid" : ""}`} href={action.href}>
        {action.label}
        <span className="fe-visually-hidden"> for {o.projectName}</span>
      </a>
    </li>
  );
}

/** The four paid steps with where the order is: done, current or still to come. */
function Steps({ order: o }: { order: OrderCard }) {
  const at = o.stage ? RAIL.indexOf(o.stage) : -1;
  return (
    <ol className="dash-steps" aria-label={`Progress for ${o.projectName}`}>
      {RAIL.map((stage, i) => {
        const state = i < at ? "done" : i === at ? "current" : "upcoming";
        return (
          <li key={stage} className={`dash-step is-${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="dash-step-dot" aria-hidden="true" />
            <span className="dash-step-label">{STAGES[stage].label}</span>
            {state === "done" && <span className="fe-visually-hidden"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}

function ProgressCard({ order: o, support }: { order: OrderCard; support: string }) {
  const id = encodeURIComponent(o.publicId);
  return (
    <article className="dash-card dash-home-card" aria-label={o.projectName}>
      <div className="dash-card-head">
        <Title order={o} />
        <Link className="dash-btn is-small" href={`/account/orders/${id}`}>
          View order<span className="fe-visually-hidden"> for {o.projectName}</span>
        </Link>
      </div>
      <Steps order={o} />
      <dl className="dash-home-facts">
        {o.latest && (
          <div>
            <dt>Latest</dt>
            <dd>
              {o.latest.label} <span className="dash-muted">· {eventTime(o.latest.at)}</span>
            </dd>
          </div>
        )}
        {o.stalled ? (
          <div className="is-attention">
            <dt>Expected</dt>
            <dd>
              This is taking longer than usual. Our team is on it; write to <a href={`mailto:${support}`}>{support}</a> with any questions.
            </dd>
          </div>
        ) : (
          o.expectedBy && (
            <div>
              <dt>Expected by</dt>
              <dd>{weekdayDate(o.expectedBy)}</dd>
            </div>
          )
        )}
      </dl>
    </article>
  );
}

function ReadyRow({ order: o }: { order: OrderCard }) {
  const id = encodeURIComponent(o.publicId);
  return (
    <li className="dash-home-row">
      <Title order={o} />
      <span className="dash-muted dash-nowrap">{o.releasedAt ? `Released ${longDate(o.releasedAt)}` : "Released"}</span>
      <span className="dash-home-row-actions">
        {o.results && (
          <Link className="dash-btn is-small is-solid" href={resultsHref(o)} aria-label={`Results of ${o.projectName}`}>
            View results
          </Link>
        )}
        <a className={`dash-btn is-small${o.results ? "" : " is-solid"}`} href={reportHref(o)} aria-label={`Download the report for ${o.projectName} (PDF)`}>
          {o.results ? "PDF" : "Download report"}
        </a>
        <Link className="dash-btn is-small" href={`/account/orders/${id}`} aria-label={`History of ${o.projectName}`}>
          History
        </Link>
      </span>
    </li>
  );
}

/** The data dashboard (FET-85): released studies' figures added up, with where the other orders stand. */
function DataView({ data, board, total }: { data: Portfolio; board: ReturnType<typeof overview>; total: number }) {
  const n = data.studies.length;
  const c = data.carbon;
  return (
    <>
      <dl className="dash-band" aria-label="Your released studies">
        <DataFigure label="Studies released" value={formatNumber(n)} unit={`of ${formatNumber(total)}`} note="Reviewed by our specialists" />
        <DataFigure label="Area studied" value={formatNumber(data.hectares)} unit="ha" />
        <DataFigure
          label="Eligible area"
          value={formatNumber(data.eligibleHa)}
          unit="ha"
          note={data.hectares > 0 ? `${formatPct(data.eligiblePct)} of studied` : undefined}
          meter={data.hectares > 0 ? Math.min(data.eligiblePct, 100) : undefined}
        />
        <DataFigure
          label="Expected carbon"
          value={data.withCarbon ? formatTonnes(c.avg) : "—"}
          unit={data.withCarbon ? "tCO₂e" : undefined}
          note={data.withCarbon ? `Between ${formatTonnes(c.low)} and ${formatTonnes(c.high)} t` : "No carbon estimate in your studies"}
        />
        <DataFigure
          label="Needs you"
          value={formatNumber(board.needs.length)}
          note={board.needs.length ? "Payment or details to finish" : "Nothing waiting on you"}
        />
      </dl>

      <div className="dash-grid is-main">
        <div className="dash-stack">
          <Section title="Your studies" sub="Released to you after expert review">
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
                  {data.studies.map((o) => (
                    <StudyRow key={o.publicId} order={o} />
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
          <CarbonOutlook
            points={data.carbonByYear}
            across={n === 1 ? "your released study" : "your released studies"}
            empty="No carbon estimate in your released studies yet."
          />
        </div>
        <div className="dash-stack is-side">
          <Section title="Where your orders stand">
            <dl className="dash-home-status">
              <StatusLine label="Needs you" value={board.needs.length} attention={board.needs.length > 0} />
              <StatusLine label="Analysing" value={board.analysing.length} />
              <StatusLine label="In expert review" value={board.review.length} />
              <StatusLine label="Reports ready" value={board.ready.length} />
            </dl>
          </Section>
          <Section title="Eligibility" sub="By area, across your released studies">
            <AreaSplit eligible={data.eligibleHa} notEligible={data.notEligibleHa} notAssessed={data.notAssessedHa} />
          </Section>
        </div>
      </div>
    </>
  );
}

function StatusLine({ label, value, attention = false }: { label: string; value: number; attention?: boolean }) {
  return (
    <div className={attention ? "is-attention" : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function StudyRow({ order: o }: { order: OrderCard }) {
  const f = o.figures;
  const pct = f?.eligiblePct ?? (f?.hectares && f.eligibleHa !== null ? (f.eligibleHa / f.hectares) * 100 : null);
  return (
    <tr>
      <th scope="row">
        <Link className="dash-project" href={resultsHref(o)}>
          {o.projectName}
        </Link>
        <span className="dash-project-meta">{[o.ref, o.tier].filter(Boolean).join(" · ")}</span>
      </th>
      <td className="is-num">{f?.hectares === null || f?.hectares === undefined ? <span className="dash-muted">—</span> : <>{formatNumber(f.hectares)} ha</>}</td>
      <td>
        {pct === null ? (
          <span className="dash-muted">—</span>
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
      <td className="is-num">{f?.carbon ? <>{formatTonnes(f.carbon.avg)} t</> : <span className="dash-muted">—</span>}</td>
      <td className="dash-nowrap">{o.releasedAt ? shortDate(o.releasedAt) : "—"}</td>
      <td className="dash-nowrap">
        <Link className="dash-btn is-small is-solid" href={resultsHref(o)} aria-label={`Results of ${o.projectName}`}>
          Results
        </Link>{" "}
        <a className="dash-btn is-small" href={reportHref(o)} aria-label={`Download the report for ${o.projectName} (PDF)`}>
          PDF
        </a>
      </td>
    </tr>
  );
}
