import { PublicPage } from "@/components/layout/PublicPage";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { OrderIntakeContext } from "@/lib/api/startContext";

/**
 * The start page while orders are closed (templates/order_intake.html, ``orders_open`` false): "New orders open
 * soon.", sign in, the marketing site and the green.earth project form.
 */
export function StartClosedPage({ context }: { context: OrderIntakeContext }) {
  const [href, text, label] = context.header_link;
  return (
    <PublicPage
      sheets={["order"]}
      skipLabel="Skip to the form"
      cta={{ href, label, text: text || undefined }}
      hero={{ title: "New orders open soon." }}
      support={context.support}
    >
      <Card className="order-narrow" data-state="closed">
        <p className="order-lead">Already have an account? Sign in to follow your orders.</p>
        <div className="order-actions">
          <ButtonLink href="/login" variant="primary">
            Sign in
          </ButtonLink>
          <a className="fe-btn fe-btn-outline" href="https://www.feasibility.earth">
            Visit feasibility.earth
          </a>
        </div>
        <p className="order-note">
          Looking for funding for a nature project? Use the <a href={context.rfp_url}>green.earth project form</a>.
        </p>
      </Card>
    </PublicPage>
  );
}
