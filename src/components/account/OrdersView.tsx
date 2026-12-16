"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardShell, NEW_STUDY_HREF, useAccount } from "@/components/dashboard/DashboardShell";
import { ApiError, apiFetch } from "@/lib/api/client";
import {
  GROUPS,
  type OrderCard,
  type OrderGroup,
  RAIL,
  STAGES,
  groupCounts,
  groupOf,
  needsAction,
  orderAction,
  railStep,
  readOrders,
  shortDate,
} from "@/lib/orders";

/**
 * GET /account/orders: the signed-in account's orders (studies bought), for a client in their workspace and for a
 * customer, who has no other page. Three figures on top (what needs the customer, what is being worked on, the
 * reports ready), a filter by those groups, and one table row per order: where it stands, how far along, and its one
 * next step (on to payment, or its own page). The orders come from GET /api/account/orders, which reads only this
 * account's orders (ISO/IEC 27001:2022 A.5.15) and only whitelisted fields (GDPR Art. 5(1)(c)); the email shown is
 * the account's own.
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
  const [show, setShow] = useState<OrderGroup | "all">("all");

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
  const counts = groupCounts(orders);
  const shown = show === "all" ? orders : orders.filter((o) => groupOf(o) === show);
  // Refunded orders get a filter only when there are some.
  const filters = GROUPS.filter((g) => g.key !== "closed" || counts.closed > 0);

  return (
    <DashboardShell
      current="/account/orders"
      page="Your orders"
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
        <h1 className="dash-title">Your orders</h1>
        <p className="dash-sub">{account?.email ? `Signed in as ${account.email}` : "The feasibility studies you ordered"}</p>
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
          <h2 className="dash-card-title">No orders yet</h2>
          <p>Order an Eligibility Check or a Full Feasibility Study for your project. We analyse the land, an expert reviews it, and the report is yours to download.</p>
          <a className="dash-btn is-solid" href={NEW_STUDY_HREF}>
            Start a study
          </a>
        </div>
      )}

      {load.state === "ready" && orders.length > 0 && (
        <>
          <dl className="dash-band is-three dash-orders-band">
            <Figure label="Needs you" value={counts.needs} note={counts.needs ? "Payment or details to finish" : "Nothing waiting on you"} attention={counts.needs > 0} />
            <Figure label="In progress" value={counts.progress} note="Analysis and expert review" />
            <Figure label="Reports ready" value={counts.ready} note="Open the order to download" />
          </dl>

          <div className="dash-filters" role="group" aria-label="Show orders">
            <button type="button" className="dash-filter" aria-pressed={show === "all"} onClick={() => setShow("all")}>
              All <span className="dash-filter-n">{orders.length}</span>
            </button>
            {filters.map((g) => (
              <button key={g.key} type="button" className="dash-filter" aria-pressed={show === g.key} onClick={() => setShow(g.key)}>
                {g.label} <span className="dash-filter-n">{counts[g.key]}</span>
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="dash-card dash-empty">
              <p>No orders here.</p>
              <button type="button" className="dash-btn" onClick={() => setShow("all")}>
                Show all orders
              </button>
            </div>
          ) : (
            <section className="dash-card dash-orders-card" aria-label="Orders">
              <OrderTable orders={shown} />
            </section>
          )}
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

function OrderTable({ orders }: { orders: OrderCard[] }) {
  return (
    <div className="dash-table-wrap">
      <table className="dash-table is-list is-orders">
        <thead>
          <tr>
            <th scope="col">Project</th>
            <th scope="col">Study</th>
            <th scope="col">Ordered</th>
            <th scope="col" className="is-num">
              Amount
            </th>
            <th scope="col">Status</th>
            <th scope="col">
              <span className="fe-visually-hidden">Next step</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <OrderRow key={o.publicId} order={o} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OrderRow({ order: o }: { order: OrderCard }) {
  const stage = o.stage ? STAGES[o.stage] : null;
  const action = orderAction(o);
  const step = railStep(o.stage);
  return (
    <tr className={needsAction(o) ? "is-attention" : undefined}>
      <th scope="row">
        <span className="dash-project">{o.projectName}</span>
        {o.ref && <span className="dash-project-meta dash-order-ref">{o.ref}</span>}
      </th>
      <td>{o.tier || <span className="dash-muted">—</span>}</td>
      <td className="dash-nowrap">{shortDate(o.placedAt) || <span className="dash-muted">—</span>}</td>
      <td className="is-num">{o.amount || <span className="dash-muted">—</span>}</td>
      <td>
        <span className="dash-order-status">
          {stage && <span className={`dash-chip is-${stage.tone}`}>{stage.label}</span>}
          {step !== null && (
            <span className="dash-order-progress">
              <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="dash-meter" aria-hidden="true">
                <rect x="0" y="0" width="100" height="6" className="dash-track" />
                <rect x="0" y="0" width={(step / RAIL.length) * 100} height="6" className="dash-fill is-eligible" />
              </svg>
              <span className="dash-order-step">
                Step {step} of {RAIL.length}
              </span>
            </span>
          )}
        </span>
      </td>
      <td className="is-actions">
        <a className={`dash-btn is-small${action.primary ? " is-solid" : ""}`} href={action.href}>
          {action.label}
          <span className="fe-visually-hidden"> for {o.projectName}</span>
        </a>
      </td>
    </tr>
  );
}
