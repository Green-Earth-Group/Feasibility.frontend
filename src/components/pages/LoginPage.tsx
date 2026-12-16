import { LoginForm } from "@/components/forms/LoginForm";
import { AuthSplit } from "@/components/layout/AuthSplit";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import type { LoginNotice } from "@/lib/config";
import { NEW_STUDY_HREF } from "@/lib/routes";

/**
 * The whole sign-in page: the framed split layout (AuthSplit), the card with its notices, the form, and
 * the start link. The texts and the form are those of the backend's
 * templates/login.html; only the frame differs. Data comes in as props; the route (src/app/login/page.tsx) reads
 * the query and settings.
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
}

export function LoginPage({ linksOn, notice, linkError, nextPath, linkNext, support, privacyUrl }: LoginPageProps) {
  return (
    <AuthSplit
      skipLabel="Skip to sign in"
      title="Welcome back."
      intro="Sign in to your Feasibility.Earth account."
      caption="Follow your orders and download your released reports."
      privacyUrl={privacyUrl}
    >
      <Card className="auth-card">
        {notice && <Alert>{NOTICE_TEXT[notice]}</Alert>}
        {!linksOn && (
          <Alert id="linksOff">
            Sign-in links are not available right now. Sign in with your password, or write to{" "}
            <a href={`mailto:${support}`}>{support}</a> for help.
          </Alert>
        )}

        <LoginForm linksOn={linksOn} notice={notice} linkError={linkError} nextPath={nextPath} linkNext={linkNext} />

        <p className="auth-footnote">
          New project?{" "}
          {/* /start is the backend's order form until it is ported: a full page load, not a client route. */}
          <a href={NEW_STUDY_HREF}>Start here</a>
        </p>
      </Card>
    </AuthSplit>
  );
}
