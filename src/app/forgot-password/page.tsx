import type { Metadata } from "next";
import { ForgotPasswordPage } from "@/components/pages/ForgotPasswordPage";
import { SITE } from "@/lib/config";

export const metadata: Metadata = { title: "Forgot password · Feasibility.Earth" };

export default function ForgotPassword() {
  return <ForgotPasswordPage support={SITE.support} />;
}
