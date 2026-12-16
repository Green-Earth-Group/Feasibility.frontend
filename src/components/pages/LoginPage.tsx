import { LoginForm } from "@/components/forms/LoginForm";
import { PublicPage } from "@/components/layout/PublicPage";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import type { LoginNotice } from "@/lib/config";

/**
 * The whole sign-in page (templates/login.html): the public frame, the card with its notices, the form, and the
 * footnote. Data comes in as props; the route (src/app/login/page.tsx) reads the query and settings.
 */
const NOTICE_TEXT: Record<LoginNotice, string> = {
  order_linked: "Your order is linked to your account. Sign in to see it.",
  staff: "This address belongs to a Green Earth staff account. Sign in with your password.",
  signed_out: "You are signed out.",
};

export interface LoginPageProps {
  linksOn: boolean;
  notice: LoginNotice | null;
  linkError: string | null;
  nextPath: string;
  linkNext: string;
  support: string;
  privacyUrl: string;
  turnstileSiteKey?: string;
  nonce?: string;
}

export function LoginPage({ linksOn, notice, linkError, nextPath, linkNext, support, privacyUrl, turnstileSiteKey, nonce }: LoginPageProps) {
  return (
    <PublicPage
      sheets={["login"]}
      skipLabel="Skip to sign in"
      cta={{ href: "/", label: "Start here", text: "New project?", primary: true }}
      hero={{ title: "Sign in.", lede: "Follow your orders and download your released reports." }}
      support={support}
    >
      <Card className="auth-card">
        {notice && <Alert>{NOTICE_TEXT[notice]}</Alert>}
        {!linksOn && (
          <Alert id="linksOff">
            Sign-in links are not available right now. Sign in with your password, or write to{" "}
            <a href={`mailto:${support}`}>{support}</a> for help.
          </Alert>
        )}

        <LoginForm linksOn={linksOn} notice={notice} linkError={linkError} nextPath={nextPath} linkNext={linkNext} turnstileSiteKey={turnstileSiteKey} nonce={nonce} />

        <div className="auth-footnote">
          <p>
            {/* "/" may still be the backend's page (src/middleware.ts decides per state): a full page load. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="auth-start" href="/">
              New project? Start here
            </a>
          </p>
          <p>
            Feasibility.Earth is a product of Green Earth Group NV. See our{" "}
            <a href={privacyUrl} target="_blank" rel="noopener">
              Privacy Policy
            </a>
            .
          </p>
        </div>
      </Card>
    </PublicPage>
  );
}
