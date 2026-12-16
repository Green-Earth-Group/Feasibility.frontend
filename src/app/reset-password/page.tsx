import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ResetPasswordPage } from "@/components/pages/PasswordPages";
import { SITE } from "@/lib/config";
import { signedInHome } from "@/lib/session";

export const metadata: Metadata = { title: "Choose a new password · Feasibility.Earth", robots: { index: false, follow: false } };

/**
 * GET /reset-password: for visitors without a session; a signed-in one is sent to their own page (the token sits in
 * the address fragment, which never reaches a server, so it is not used up).
 */
export default async function ResetPassword() {
  const home = await signedInHome((await headers()).get("cookie"));
  if (home) redirect(home);
  return <ResetPasswordPage support={SITE.support} privacyUrl={SITE.privacyUrl} />;
}
