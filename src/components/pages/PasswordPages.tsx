import { ForgotPasswordForm } from "@/components/forms/ForgotPasswordForm";
import { ResetPasswordForm } from "@/components/forms/ResetPasswordForm";
import { AuthSplit } from "@/components/layout/AuthSplit";
import { Card } from "@/components/ui/Card";

/**
 * The password pages, in the sign-in page's frame (AuthSplit). Texts are those of the backend's
 * templates/forgot_password.html and templates/reset_password.html; only the frame differs.
 */
export interface PasswordPageProps {
  support: string;
  privacyUrl: string;
}

function Questions({ support }: { support: string }) {
  return (
    <p className="auth-footnote">
      Questions? Write to <a href={`mailto:${support}`}>{support}</a>.
    </p>
  );
}

export function ForgotPasswordPage({ support, privacyUrl }: PasswordPageProps) {
  return (
    <AuthSplit
      skipLabel="Skip to the form"
      title="Forgot your password?"
      intro="We email a link to choose a new one. You type the new password yourself on the next page."
      caption="Follow your orders and download your released reports."
      privacyUrl={privacyUrl}
    >
      <Card className="auth-card">
        <ForgotPasswordForm />
        <Questions support={support} />
      </Card>
    </AuthSplit>
  );
}

export function ResetPasswordPage({ support, privacyUrl }: PasswordPageProps) {
  return (
    <AuthSplit
      skipLabel="Skip to the form"
      title="Choose a new password."
      intro="At least 12 characters, and not the one you have now. You will be signed out everywhere."
      caption="Follow your orders and download your released reports."
      privacyUrl={privacyUrl}
    >
      <Card className="auth-card">
        <ResetPasswordForm />
        <Questions support={support} />
      </Card>
    </AuthSplit>
  );
}
