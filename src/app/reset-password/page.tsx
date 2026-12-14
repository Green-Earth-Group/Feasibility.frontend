import type { Metadata } from "next";
import { ResetPasswordPage } from "@/components/pages/ResetPasswordPage";
import { SITE } from "@/lib/config";

/** As the backend's page: no Referer (the token must not leak), never indexed. */
export const metadata: Metadata = {
  title: "Choose a new password · Feasibility.Earth",
  referrer: "no-referrer",
};

export default function ResetPassword() {
  return <ResetPasswordPage support={SITE.support} />;
}
