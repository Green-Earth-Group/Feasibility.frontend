import { ForgotPasswordForm } from "@/components/forms/ForgotPasswordForm";
import { AuthFootnote } from "@/components/layout/AuthFootnote";
import { PublicPage } from "@/components/layout/PublicPage";
import { Card } from "@/components/ui/Card";

/** The whole "Forgot password" page (templates/forgot_password.html). */
export function ForgotPasswordPage({ support }: { support: string }) {
  return (
    <PublicPage
      sheets={["login"]}
      skipLabel="Skip to the form"
      cta={{ href: "/login", label: "Sign in", text: "Sign in" }}
      hero={{
        title: "Forgot your password?",
        lede: "We email a link to choose a new one. You type the new password yourself on the next page.",
      }}
      support={support}
    >
      <Card className="auth-card">
        <ForgotPasswordForm />
        <AuthFootnote support={support} />
      </Card>
    </PublicPage>
  );
}
