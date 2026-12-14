import { PublicHeader } from "@/components/layout/PublicHeader";
import { Stylesheets } from "@/components/layout/Stylesheets";
import type { StubView } from "@/components/order/orderPages";
import { BRAND_SHEETS } from "@/lib/stylesheets";

/**
 * Staging only: the Stripe stub's stand-in for Stripe's hosted Checkout (templates/stripe_stub.html). Its buttons
 * post to the backend's own stub (POST /_stub/checkout/{id}/complete, /expire), which pays or expires the session and
 * goes back to the order, as Stripe does. The page has no skip link, header button, hero or footer, as the original.
 */
export function StripeStubPage({ view: v }: { view: StubView }) {
  const action = `/_stub/checkout/${encodeURIComponent(v.sessionId)}`;
  return (
    <>
      <title>{v.documentTitle}</title>
      <Stylesheets sheets={BRAND_SHEETS} />
      <PublicHeader />
      <main id="main" className="fe-main">
        <div className="fe-card">
          <div className="fe-alert fe-alert-warn" role="status">
            {v.notice}
          </div>
          <h1>Test checkout</h1>
          <dl>
            {v.rows.map((r) => (
              <Row key={r.term} term={r.term} value={r.value} />
            ))}
          </dl>
          {v.status === "open" ? (
            <>
              <form method="post" action={`${action}/complete`}>
                <button type="submit" className="fe-btn fe-btn-amber">
                  Pay {v.amount}
                </button>
              </form>
              <form method="post" action={`${action}/complete`}>
                <input type="hidden" name="return_to_shop" value="0" />
                <button type="submit" className="fe-btn fe-btn-outline">
                  Pay without returning (sweep check)
                </button>
              </form>
              <form method="post" action={`${action}/expire`}>
                <button type="submit" className="fe-btn fe-btn-outline">
                  Cancel and expire
                </button>
              </form>
            </>
          ) : (
            <p>{v.closedText}</p>
          )}
        </div>
      </main>
    </>
  );
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <>
      <dt>{term}</dt>
      <dd>{value}</dd>
    </>
  );
}
