import { PublicPage } from "@/components/layout/PublicPage";
import type { OrderCompleteView } from "@/components/order/complete";
import { OrderSteps } from "@/components/order/OrderSteps";
import { ResendBox } from "@/components/order/ResendLink";
import { cx } from "@/lib/cx";

const Ref = ({ v }: { v: OrderCompleteView }) => <span className="order-ref">{v.ref}</span>;
const Mail = ({ v }: { v: OrderCompleteView }) => <a href={`mailto:${v.support}`}>{v.support}</a>;

function MethodLine({ v }: { v: OrderCompleteView }) {
  if (!v.method) return null;
  return (
    <p className="order-method-paid">
      Study method: <strong>{v.method.label}</strong> ({v.method.when})
    </p>
  );
}

function Completed({ v }: { v: OrderCompleteView }) {
  if (v.signedInOwner) {
    return (
      <>
        <p className="order-lead">
          {v.confirmationMail ? (
            <>
              Thank you. Your order is linked to your account, and we sent a confirmation to <strong>{v.email}</strong>.
            </>
          ) : (
            "Thank you. Your order is linked to your account."
          )}
        </p>
        <MethodLine v={v} />
        <div className="order-actions">
          <a className="fe-btn fe-btn-amber" href={`/account/orders/${v.publicId}`}>
            Follow your order
          </a>
        </div>
      </>
    );
  }
  return (
    <>
      {v.confirmationMail ? (
        <p className="order-lead">
          We sent a confirmation link to <strong>{v.email}</strong>. Open it to create your account and follow your study.{" "}
          {v.free ? "Your order page will show its progress." : "Your order page will show your payment details."}
        </p>
      ) : (
        <p className="order-lead">
          Thank you. We have your order for <strong>{v.email}</strong>. We have not emailed you about it yet. To ask about your order, write to{" "}
          <Mail v={v} /> and quote <Ref v={v} />.
        </p>
      )}
      <MethodLine v={v} />
      <ol className="order-next">
        {v.next.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
      {v.confirmationMail && (
        <>
          <ResendBox publicId={v.publicId} />
          <p className="order-note">
            Wrong address? Write to <Mail v={v} /> and quote <Ref v={v} />.
          </p>
        </>
      )}
    </>
  );
}

/**
 * Back from Stripe (templates/order_complete.html): "Order … received." (completed), "We are confirming your
 * payment." (open), or "Thank you." (a session the backend cannot vouch for). Every value is the backend's.
 */
export function OrderCompletePage({ view: v }: { view: OrderCompleteView }) {
  const withSteps = v.state === "completed" && !v.signedInOwner;
  return (
    <PublicPage sheets={["order"]} skipLabel="Skip to the content" cta={v.cta} hero={{ eyebrow: v.eyebrow, title: v.title }} support={v.support}>
      {withSteps && (
        <div className="order-narrow order-narrow-steps">
          <OrderSteps steps={v.steps} current={v.stepCurrent} />
        </div>
      )}
      <div className={cx("fe-card order-narrow", withSteps && "order-after-steps")} data-state={v.state}>
        {v.state === "completed" ? (
          <Completed v={v} />
        ) : v.state === "open" ? (
          <>
            <p className="order-lead">
              Stripe has not confirmed order <Ref v={v} /> to us yet. This usually takes a few seconds.
            </p>
            <div className="order-actions">
              {/* The original's href="": this same page again, which asks Stripe again. */}
              <a className="fe-btn fe-btn-primary" href="">
                Refresh status
              </a>
            </div>
            <p className="order-note">
              You do not need to pay again. If this does not change within a few minutes, write to <Mail v={v} /> and quote <Ref v={v} />.
            </p>
          </>
        ) : (
          <>
            <p className="order-lead">
              {v.confirmationMail
                ? "Thank you. If your payment went through, we will email you about your order."
                : "Thank you. If your payment went through, your order is in."}
            </p>
            <p className="order-note">
              Questions? Write to <Mail v={v} />.
            </p>
          </>
        )}
      </div>
    </PublicPage>
  );
}
