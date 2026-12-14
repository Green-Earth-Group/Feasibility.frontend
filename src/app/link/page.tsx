import type { Metadata } from "next";
import { LinkPage } from "@/components/pages/LinkPage";
import { SITE } from "@/lib/config";

/** GET /link?t=…: where every emailed link lands. Opening it changes nothing; no Referer, never indexed. */
export const metadata: Metadata = {
  // The title follows the link's state: LinkPage renders it.
  referrer: "no-referrer",
};

export default function Link() {
  return <LinkPage support={SITE.support} />;
}
