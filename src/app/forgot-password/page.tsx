import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ForgotPasswordPage } from "@/components/pages/PasswordPages";
import { SITE } from "@/lib/config";
import { signedInHome } from "@/lib/session";

export const metadata: Metadata = { title: "Forgot password · Feasibility.Earth", robots: { index: false, follow: false } };

/** GET /forgot-password: for visitors without a session; a signed-in one is sent to their own page. */
export default async function ForgotPassword() {
  const home = await signedInHome((await headers()).get("cookie"));
  if (home) redirect(home);
  return <ForgotPasswordPage support={SITE.support} privacyUrl={SITE.privacyUrl} />;
}
