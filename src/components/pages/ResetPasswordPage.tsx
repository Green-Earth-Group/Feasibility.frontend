import { ResetPasswordForm } from "@/components/forms/ResetPasswordForm";
import { AuthFootnote } from "@/components/layout/AuthFootnote";
import { PublicPage } from "@/components/layout/PublicPage";
import { Card } from "@/components/ui/Card";

/** The whole "Choose a new password" page (templates/reset_password.html). Its header has no button. */
export function ResetPasswordPage({ support }: { support: string }) {
  return (
    <PublicPage
      sheets={["login"]}
      skipLabel="Skip to the form"
      hero={{
        title: "Choose a new password.",
        lede: "At least 12 characters, and not the one you have now. You will be signed out everywhere.",
        focusableTitle: true,
      }}
      support={support}
    >
      <Card className="auth-card" aria-live="polite">
        <ResetPasswordForm />
        <AuthFootnote support={support} />
      </Card>
    </PublicPage>
  );
}
