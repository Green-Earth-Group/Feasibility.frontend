/* "/" may still be the backend's page (src/middleware.ts decides per state): its links are full page loads. */
/* eslint-disable @next/next/no-html-link-for-pages */
import { SignOutButton } from "@/components/account/SignOutButton";
import type { AccountView } from "@/components/account/account";
import { PublicPage } from "@/components/layout/PublicPage";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

/** "Your orders" (templates/account.html): each order's card, or "No orders yet.", and the help line. */
export function AccountPage({ view: v }: { view: AccountView }) {
  return (
    <PublicPage
      sheets={["order"]}
      skipLabel="Skip to your orders"
      cta={v.cta}
      hero={{
        eyebrow: "Your account",
        title: "Your orders.",
        ledeClassName: "account-who",
        lede: (
          <>
            Signed in as {v.email} · <SignOutButton className="is-on-dark" />
          </>
        ),
      }}
      support={v.support}
    >
      <div className="order-column account-list">
        {v.cards.length ? (
          <ul className="account-cards">
            {v.cards.map((o) => (
              <li key={o.ref} className="fe-card account-card">
                <div className="account-card-main">
                  <h2 className="account-card-title">{o.projectName}</h2>
                  <p className="account-card-meta">
                    {o.meta} · <span className="order-ref">{o.ref}</span>
                  </p>
                </div>
                <span className={`order-chip is-${o.stageTone}`}>{o.stageLabel}</span>
                <div className="account-card-actions">
                  {o.continueUrl ? (
                    <a className="fe-btn fe-btn-amber" href={o.continueUrl}>
                      Continue to payment
                    </a>
                  ) : (
                    <a className="fe-btn fe-btn-outline" href={o.url}>
                      View order<span className="fe-visually-hidden"> {o.ref}</span>
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Card className="order-narrow account-empty">
            <h2>No orders yet.</h2>
            <p className="order-lead">Order an Eligibility Check or a Full Feasibility Study for your project.</p>
            <div className="order-actions">
              <a className="fe-btn fe-btn-amber" href="/">
                Start a study
              </a>
            </div>
          </Card>
        )}
        {/* The template leaves whitespace in this box, so it is never :empty and keeps its 20px top margin. */}
        <div className="account-footer-actions">
          {"\n      "}
          {v.cards.length > 0 && (
            <a className="fe-btn fe-btn-primary" href="/">
              Start a new study
            </a>
          )}
          {v.isClient && (
            <ButtonLink href="/dashboard" variant="outline">
              Go to your workspace
            </ButtonLink>
          )}
        </div>
        <p className="order-note order-help">
          Need help? Reply to any of our emails or write to <a href={`mailto:${v.support}`}>{v.support}</a>.
        </p>
      </div>
    </PublicPage>
  );
}
