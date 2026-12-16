"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardShell, NEW_STUDY_HREF, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import { type OrderCard, RAIL, STAGES, longDate, needsAction, orderAction, railStep, readOrders } from "@/lib/orders";

/**
 * GET /account/orders: the signed-in account's orders (studies bought), for a client in their workspace and for a customer,
 * who has no other page. One card per order with where it stands, and its one next step: on to payment, or its own
 * page. The orders come from GET /api/account/orders, which reads only this account's orders (ISO/IEC 27001:2022
 * A.5.15) and only whitelisted fields (GDPR Art. 5(1)(c)); the email shown is the account's own.
 */
export interface OrdersViewProps {
  /** The signed-in role, from the server: a customer gets the orders menu, a client the workspace's. */
  role: "client" | "customer";
  support: string;
  privacyUrl: string;
  /** For tests: what the page asks the API. */
  fetcher?: typeof fetch;
}

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; orders: OrderCard[] };

export function OrdersView({ role, support, privacyUrl, fetcher }: OrdersViewProps) {
  const account = useAccount(fetcher);
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const fetchOrders = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      const body = await apiFetch("/api/account/orders", {}, fetcher);
      setLoad({ state: "ready", orders: readOrders(body) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent("/account/orders")}`);
        return;
      }
      setLoad({ state: "error" });
    }
  }, [fetcher]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const orders = load.state === "ready" ? load.orders : [];
  const waiting = orders.filter(needsAction).length;

  return (
    <DashboardShell current="/account/orders" page="Your orders" account={account} support={support} privacyUrl={privacyUrl} menu={role}>
      <div className="dash-head-row">
        <div className="dash-head">
          <h1 className="dash-title">Your orders</h1>
          <p className="dash-sub">{account?.email ? `Signed in as ${account.email}` : "The feasibility studies you ordered"}</p>
        </div>
        {load.state === "ready" && orders.length > 0 && (
          <div className="dash-head-action">
            <a className="dash-btn is-solid" href={NEW_STUDY_HREF}>
              Start a new study
            </a>
          </div>
        )}
      </div>

      {load.state === "loading" && (
        <div className="dash-skeleton" aria-busy="true">
          <span className="fe-visually-hidden">Loading your orders…</span>
          <div className="dash-card is-ghost" />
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
          <h2 className="dash-card-title">No orders yet</h2>
          <p>Order an Eligibility Check or a Full Feasibility Study for your project. We analyse the land, an expert reviews it, and the report is yours to download.</p>
          <a className="dash-btn is-solid" href={NEW_STUDY_HREF}>
            Start a study
          </a>
        </div>
      )}

      {load.state === "ready" && orders.length > 0 && (
        <>
          {waiting > 0 && (
            <p className="dash-orders-notice" role="status">
              {waiting === 1 ? "One order needs you." : `${waiting} orders need you.`} It is at the top of the list.
            </p>
          )}
          <ul className="dash-orders" aria-label="Orders">
            {orders.map((o) => (
              <OrderRow key={o.publicId} order={o} />
            ))}
          </ul>
        </>
      )}

      <p className="dash-orders-help">
        Need help with an order? Reply to any of our emails or write to <a href={`mailto:${support}`}>{support}</a>.
      </p>
    </DashboardShell>
  );
}

function OrderRow({ order: o }: { order: OrderCard }) {
  const stage = o.stage ? STAGES[o.stage] : null;
  const action = orderAction(o);
  const step = railStep(o.stage);
  const meta = [o.tier, o.placedAt && `ordered ${longDate(o.placedAt)}`, o.amount].filter(Boolean).join(" · ");
  return (
    <li className={`dash-card dash-order${needsAction(o) ? " is-attention" : ""}`}>
      <div className="dash-order-main">
        <h2 className="dash-order-title">{o.projectName}</h2>
        <p className="dash-order-meta">
          {meta}
          {o.ref && (
            <>
              {meta && " · "}
              <span className="dash-order-ref">{o.ref}</span>
            </>
          )}
        </p>
        {step !== null && (
          <ol className="dash-rail" aria-label={`Step ${step} of ${RAIL.length}`}>
            {RAIL.map((key, i) => (
              <li key={key} className={i < step ? "is-done" : undefined}>
                <span className="fe-visually-hidden">{i < step ? "Done: " : "Next: "}</span>
                {STAGES[key].label}
              </li>
            ))}
          </ol>
        )}
      </div>
      {stage && <span className={`dash-chip is-${stage.tone}`}>{stage.label}</span>}
      <a className={`dash-btn${action.primary ? " is-solid" : ""}`} href={action.href}>
        {action.label}
        <span className="fe-visually-hidden"> for {o.projectName}</span>
      </a>
    </li>
  );
}
