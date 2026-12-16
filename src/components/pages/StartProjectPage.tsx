import { ProjectStepForm } from "@/components/forms/ProjectStepForm";
import { PublicPage } from "@/components/layout/PublicPage";
import { OrderSteps } from "@/components/order/OrderSteps";
import type { OrderIntakeContext } from "@/lib/api/startContext";
import { cx } from "@/lib/cx";

/**
 * The start page while orders are open, the short step 1 (templates/order_intake.html, part "project"): "Step 1 of
 * 5", the stepper, the study strip, the form and the support line.
 */
export function StartProjectPage({ context: c, nonce }: { context: OrderIntakeContext; nonce?: string }) {
  const [href, text, label] = c.header_link;
  return (
    <PublicPage
      sheets={["order"]}
      skipLabel="Skip to the form"
      cta={{ href, label, text: text || undefined }}
      hero={{
        eyebrow: c.eyebrow || `Step ${c.step_current} of ${c.steps.length}`,
        title: c.page_heading || "Start your feasibility study.",
        lede: c.lede,
      }}
      support={c.support}
    >
      <div className="order-column">
        <OrderSteps steps={c.steps} current={c.step_current} />
        <p className={cx("order-strip", c.preselect.code ? "is-code" : c.preselect.study && "is-study")} id="studyStrip">
          {c.study_strip}
        </p>
        <ProjectStepForm context={c} nonce={nonce} />
        <p className="order-note order-help">
          Questions? Write to <a href={`mailto:${c.support}`}>{c.support}</a>.
        </p>
      </div>
    </PublicPage>
  );
}
