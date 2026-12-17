import type { Metadata } from "next";
import { LinkPage } from "@/components/pages/LinkPage";
import { SITE } from "@/lib/config";

export const metadata: Metadata = { title: "Confirm your email · Feasibility.Earth", robots: { index: false, follow: false } };

/**
 * GET /link?t=<token>: where every emailed link lands (order confirmation, sign-in). It is open to everyone, signed in
 * or not: the link confirms an order for whoever holds it and switches the account itself. The server never reads
 * the token here, so loading the page uses nothing up. It is not cached, not indexed and sends no Referer
 * (middleware).
 */
export default function Link() {
  return <LinkPage support={SITE.support} privacyUrl={SITE.privacyUrl} />;
}
