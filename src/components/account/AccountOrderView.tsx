"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DashboardShell, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import { type OrderDetail, type OrderEvent, RAIL, STAGES, eventTime, isPublicId, longDate, railStep, readOrderDetail, weekdayDate } from "@/lib/orders";

/**
 * GET /account/orders/{id}: one order of the signed-in account, in the console's design. Status only until Green Earth
 * releases the report: the steps (order received, analysing, expert review, report ready), never analysis data or
 * report text. Once released, the results can be read (/account/orders/{id}/results, FET-83) and the one download is
 * the released copy (GET /api/account/orders/{id}/pdf: a 5-minute
 * link). The order comes from GET /api/account/orders/{id}, scoped to this account (ISO/IEC 27001:2022 A.5.15:
 * another account's order is the same 404 as none) with whitelisted fields only (GDPR Art. 5(1)(c)); the address
 * shown is the account's own. Its history (payment, analysis, expert review, release) is a fixed list of steps with
 * their times, never who acted or any note of the review.
 */
export interface AccountOrderViewProps {
  publicId: string;
  role: "client" | "customer";
  support: string;
  privacyUrl: string;
  fetcher?: typeof fetch;
}

type Load = { state: "loading" } | { state: "missing" } | { state: "error" } | { state: "ready"; order: OrderDetail };

export function AccountOrderView({ publicId, role, support, privacyUrl, fetcher }: AccountOrderViewProps) {
  const account = useAccount(fetcher);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const id = encodeURIComponent(publicId);

  const fetchOrder = useCallback(async () => {
    if (!isPublicId(publicId)) {
      setLoad({ state: "missing" });
      return;
    }
    setLoad({ state: "loading" });
    try {
      const order = readOrderDetail(await apiFetch(`/api/account/orders/${id}`, {}, fetcher));
      setLoad(order ? { state: "ready", order } : { state: "error" });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(`/account/orders/${id}`)}`);
        return;
      }
      setLoad(err instanceof ApiError && err.status === 404 ? { state: "missing" } : { state: "error" });
    }
  }, [fetcher, id, publicId]);

  useEffect(() => {
    void fetchOrder();
  }, [fetchOrder]);

  const order = load.state === "ready" ? load.order : null;

  return (
    <DashboardShell current="/account/orders" page={order ? `Order ${order.ref}` : "Your order"} account={account} support={support} privacyUrl={privacyUrl} menu={role}>
      <div className="dash-head">
        <p className="dash-back">
          <Link className="dash-link" href="/account/orders">
            ← Your orders
          </Link>
        </p>
        <h1 className="dash-title">{order ? order.projectName : "Your order"}</h1>
        {order && (
          <p className="dash-sub">
            {[order.tier, order.placedAt && `ordered ${longDate(order.placedAt)}`].filter(Boolean).join(" · ")}
            {order.ref && (
              <>
                {" · "}
                <span className="dash-order-ref">{order.ref}</span>
              </>
            )}
          </p>
        )}
      </div>

      {load.state === "loading" && (
        <div className="dash-skeleton" aria-busy="true">
          <span className="fe-visually-hidden">Loading your order…</span>
          <div className="dash-card is-ghost" />
        </div>
      )}

      {load.state === "error" && (
        <div className="dash-card dash-error" role="alert">
          <p>We couldn&apos;t load this order just now.</p>
          <button type="button" className="dash-btn is-solid" onClick={() => void fetchOrder()}>
            Try again
          </button>
        </div>
      )}

      {load.state === "missing" && (
        <div className="dash-card dash-empty">
          <h2 className="dash-card-title">We can&apos;t find this order</h2>
          <p>It may belong to another account. Your orders are listed on the orders page.</p>
          <Link className="dash-btn is-solid" href="/account/orders">
            Your orders
          </Link>
        </div>
      )}

      {order && (
        <div className="dash-grid is-main dash-order-detail">
          <div className="dash-stack">
            <Status order={order} publicId={publicId} support={support} refresh={() => void fetchOrder()} />
            {order.timeline.length > 0 && <History steps={order.timeline} />}
          </div>
          <div className="dash-stack">
            <section className="dash-card" aria-labelledby="orderFacts">
              <h2 className="dash-card-title" id="orderFacts">
                Order
              </h2>
              <dl className="dash-details">
                <Fact label="Study" value={order.tier} />
                <Fact label="Amount" value={order.amount} />
                <Fact label="Organisation" value={order.organisation} wide />
                <Fact label="VAT or tax number" value={order.taxRegistration} wide />
                {order.stage !== "awaiting_payment" && (
                  <div className="is-wide">
                    <dt>Invoice</dt>
                    <dd>
                      {order.invoiceUrl ? (
                        <a href={order.invoiceUrl} target="_blank" rel="noopener noreferrer">
                          View invoice<span className="fe-visually-hidden"> (opens in a new tab)</span>
                        </a>
                      ) : (
                        <>
                          On request: write to <a href={`mailto:${support}`}>{support}</a>
                          {order.ref && (
                            <>
                              {" "}
                              and quote <span className="dash-order-ref">{order.ref}</span>
                            </>
                          )}
                          .
                        </>
                      )}
                    </dd>
                  </div>
                )}
                <Fact label="Account" value={account?.email ?? ""} wide />
              </dl>
            </section>

            <section className="dash-card" aria-labelledby="projectFacts">
              <h2 className="dash-card-title" id="projectFacts">
                Project
              </h2>
              <dl className="dash-details">
                <Fact label="Type" value={order.projectType} />
                <Fact label="Country" value={order.country} />
                {order.method && (
                  <div className="is-wide">
                    <dt>Study method</dt>
                    <dd>
                      {order.method}
                      {order.methodConfirmedAt && <span className="dash-muted"> (confirmed by you on {longDate(order.methodConfirmedAt)})</span>}
                    </dd>
                  </div>
                )}
                <Fact label="Area" value={order.hectares ? `About ${order.hectares} ha, measured from your boundary` : ""} wide />
              </dl>
            </section>

            <section className="dash-card" aria-labelledby="orderHelp">
              <h2 className="dash-card-title" id="orderHelp">
                Need help?
              </h2>
              <p className="dash-card-sub">
                Reply to any of our emails or write to <a href={`mailto:${support}`}>{support}</a>.
              </p>
            </section>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

/** The order's history, newest first: what happened and when. */
function History({ steps }: { steps: OrderEvent[] }) {
  return (
    <section className="dash-card" aria-labelledby="orderHistory">
      <h2 className="dash-card-title" id="orderHistory">
        History
      </h2>
      <ol className="dash-timeline">
        {[...steps].reverse().map((step) => (
          <li key={`${step.at}-${step.label}`} className="dash-timeline-item">
            <span className="dash-timeline-dot" aria-hidden="true" />
            <span className="dash-timeline-label">{step.label}</span>
            <time className="dash-timeline-time" dateTime={step.at}>
              {eventTime(step.at)}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Fact({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  if (!value) return null;
  return (
    <div className={wide ? "is-wide" : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Status({ order, publicId, support, refresh }: { order: OrderDetail; publicId: string; support: string; refresh: () => void }) {
  const stage = order.stage ? STAGES[order.stage] : null;
  const step = railStep(order.stage);
  const working = order.stage === "order_received" || order.stage === "analysing" || order.stage === "in_review";
  const id = encodeURIComponent(publicId);

  return (
    <section className="dash-card dash-order-status" aria-labelledby="orderStatus" data-stage={order.stage ?? ""}>
      <div className="dash-card-head">
        <h2 className="dash-card-title" id="orderStatus">
          Status
        </h2>
        {stage && <span className={`dash-chip is-${stage.tone}`}>{stage.label}</span>}
      </div>

      {step !== null && (
        <ol className="dash-stepper dash-order-rail" aria-label="Progress of your order">
          {RAIL.map((s, i) => {
            const n = i + 1;
            const state = n < step || order.stage === "released" ? "is-done" : n === step ? "is-current" : "";
            return (
              <li key={s} className={state}>
                <span aria-current={state === "is-current" ? "step" : undefined}>
                  <span className="dash-stepper-n">{n}</span>
                  <span>
                    {STAGES[s].label}
                    {state === "is-done" && <span className="fe-visually-hidden"> (done)</span>}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="dash-order-text">
        {order.stage === "order_received" && (
          <p>
            <strong>Order received.</strong> We are setting up your analysis.
          </p>
        )}
        {order.stage === "analysing" && (
          <>
            <p>
              <strong>Analysing your site.</strong> Our automated analysis of {order.hectares ? `about ${order.hectares} ha` : "your site"}
              {order.country ? ` in ${order.country}` : ""} is running. A Green Earth specialist then reviews the results before we release your report.
            </p>
            {order.stalled && <p className="dash-order-stalled">This is taking longer than usual. Our team is on it.</p>}
          </>
        )}
        {order.stage === "in_review" && (
          <p>
            <strong>Expert review.</strong> A Green Earth specialist is checking the results before release.
          </p>
        )}
        {order.stage === "released" && (
          <>
            <p>
              <strong>Your report is ready.</strong>
            </p>
            <div className="dash-order-actions">
              {order.results && (
                <Link className="dash-btn is-solid" href={`/account/orders/${id}/results`}>
                  View your results
                </Link>
              )}
              <a className={order.results ? "dash-btn" : "dash-btn is-solid"} href={`/api/account/orders/${id}/pdf`}>
                Download report (PDF)
              </a>
            </div>
            {order.releasedAt && <p className="dash-card-sub">Released on {longDate(order.releasedAt)}.</p>}
            {order.upgrade && (
              <p className="dash-card-sub">
                Next step: the Full Feasibility Study builds on this check. Write to <a href={`mailto:${support}`}>{support}</a> to set it up.
              </p>
            )}
          </>
        )}
        {order.stage === "action_needed" && (
          <p>
            <strong>We need to check something about your order.</strong> Our team will contact you. Questions? Write to <a href={`mailto:${support}`}>{support}</a>
            {order.ref && (
              <>
                {" "}
                and quote <span className="dash-order-ref">{order.ref}</span>
              </>
            )}
            .
          </p>
        )}
        {order.stage === "refunded" && (
          <p>
            <strong>This order was refunded.</strong>
          </p>
        )}
        {order.stage === "awaiting_payment" && (
          <>
            <p>
              <strong>Awaiting payment.</strong> Choose your study and pay to start the analysis.
            </p>
            <div className="dash-order-actions">
              <a className="dash-btn is-solid" href={`/order/${id}`}>
                Continue to payment
              </a>
            </div>
          </>
        )}
      </div>

      {working && order.expectedBy && (
        <p className="dash-order-expected">
          We aim to release your report by <strong>{weekdayDate(order.expectedBy)}</strong>.
        </p>
      )}
      <p className="dash-card-sub">
        <button type="button" className="dash-link dash-order-refresh" onClick={refresh}>
          Refresh status
        </button>
      </p>
    </section>
  );
}
