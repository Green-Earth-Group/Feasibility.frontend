import { OrderFrame } from "@/components/order/OrderFrame";
import type { NoticeView } from "@/components/order/orderPages";
import { ResendBox } from "@/components/order/ResendLink";

/**
 * A short notice of the order pages (templates/order_notice.html), as /order/{id} and /account/orders/{id} answer
 * it: orders closed, an order this browser cannot open, an order already paid ("Send the link again", ResendBox),
 * an order that is not the account's.
 */
export function OrderNoticePage({ view: v }: { view: NoticeView }) {
  const actions = v.actions.map((a) => (
    <a key={a.href + a.text} className={a.className} href={a.href}>
      {a.text}
    </a>
  ));
  return (
    <OrderFrame
      title={v.documentTitle}
      skip={v.skip}
      cta={v.cta}
      support={v.support}
      hero={
        <>
          <p className="fe-eyebrow">{v.eyebrow}</p>
          <h1 id="pageTitle">{v.heading}</h1>
        </>
      }
    >
      <div className="fe-card order-narrow" data-notice={v.kind}>
        <p className="order-lead">{v.lead}</p>
        {v.resendId ? <ResendBox publicId={v.resendId}>{actions}</ResendBox> : <div className="order-actions">{actions}</div>}
        {v.notesHtml.map((html) => (
          <p key={html} className="order-note" dangerouslySetInnerHTML={{ __html: html }} />
        ))}
      </div>
    </OrderFrame>
  );
}
