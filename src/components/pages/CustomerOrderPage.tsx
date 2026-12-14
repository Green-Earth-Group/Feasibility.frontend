import { OrderFrame } from "@/components/order/OrderFrame";
import type { CustomerOrderView } from "@/components/order/orderPages";

const Tick = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" focusable="false">
    <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * One order of the signed-in account (templates/customer_order.html): the status rail until the report is released,
 * then its download; the order and project facts. Server-rendered by the backend, no script; the status sentences
 * and the facts (links to the invoice, the support address) are the backend's own markup.
 */
export function CustomerOrderPage({ view: v }: { view: CustomerOrderView }) {
  return (
    <OrderFrame
      title={v.documentTitle}
      skip="Skip to the order"
      cta={v.cta}
      support={v.support}
      hero={
        <>
          <p className="fe-eyebrow">
            <a className="order-back" href="/account">
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true" focusable="false">
                <path d="M13 8H3m4.5-4.5L3 8l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Your orders
            </a>
          </p>
          <h1 id="pageTitle">{v.projectName}</h1>
          <p className="fe-lede">
            {v.lede} · <span className="order-ref">{v.ref}</span>
          </p>
        </>
      }
    >
      <div className="order-detail">
        <div className="order-detail-main">
          <div className="fe-card order-status" data-stage={v.stage}>
            <div className="order-status-head">
              <h2>Status</h2>
              <span className={`order-chip is-${v.stageTone}`}>{v.stageLabel}</span>
            </div>
            {v.rail.length > 0 && (
              <ol className="order-rail" aria-label="Progress of your order">
                {v.rail.map((step) => (
                  <li key={step.number} className={`order-rail-step is-${step.state}`} aria-current={step.state === "current" ? "step" : undefined}>
                    <span className="order-rail-dot" aria-hidden="true">
                      {step.state === "done" ? <Tick /> : step.number}
                    </span>
                    <span className="order-rail-label">
                      {step.label}
                      {step.state === "done" && <span className="fe-visually-hidden"> (done)</span>}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <div className="order-status-text" dangerouslySetInnerHTML={{ __html: v.statusHtml }} />
            {v.expected && (
              <p className="order-expected">
                We aim to release your report by <strong>{v.expected}</strong>.
              </p>
            )}
            <p className="order-note">
              <a href={v.refreshUrl}>Refresh status</a>
            </p>
          </div>
        </div>

        <aside className="order-detail-side" aria-label="Order details">
          {v.side.map((card) => (
            <div key={card.title} className="fe-card order-side-card">
              <h2>{card.title}</h2>
              {card.facts.length > 0 ? (
                <dl className="order-facts">
                  {card.facts.map((f) => (
                    <FactRow key={f.term} term={f.term} html={f.html} />
                  ))}
                </dl>
              ) : (
                <p dangerouslySetInnerHTML={{ __html: card.html }} />
              )}
            </div>
          ))}
        </aside>
      </div>
    </OrderFrame>
  );
}

function FactRow({ term, html }: { term: string; html: string }) {
  return (
    <>
      <dt>{term}</dt>
      <dd dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}
