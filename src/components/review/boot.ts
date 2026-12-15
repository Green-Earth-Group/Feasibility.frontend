import { parsePyJson } from "@/lib/pyjson";
import type { HTMLElement } from "node-html-parser";
import { text } from "@/lib/api/backendPage";

/**
 * The review page's start data (templates/admin_review.html): the JSON of <script type="application/json"
 * id="rvData"> (engine.review_page's `review`), and the headings the server renders. Everything else comes from
 * the review API in the browser.
 */
export interface ReviewBoot {
  project_id: string;
  kind: "order" | "rfp" | string;
  kind_label: string;
  ref: string | null;
  order_id: string | null;
  project_name: string;
  /** /api/admin/projects/{id}/review */
  api: string;
  /** /api/admin/orders/{order_id}, or null (an RFP report). */
  order_api: string | null;
  project_url: string;
  order_url: string | null;
  report_keys: string[];
}

export interface ReviewPageData {
  boot: ReviewBoot;
  /** <title>, without " · Feasibility.Earth admin". */
  title: string;
  kindLabel: string;
  projectName: string;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown) => (typeof v === "string" && v ? v : null);
/** Same-site paths only. */
const sitePathOr = (v: unknown, fallback: string | null) => (typeof v === "string" && /^\/(?!\/)/.test(v) ? v : fallback);

export function readReview(root: HTMLElement): ReviewPageData | null {
  const el = root.querySelector("#rvData");
  if (!el) return null;
  let raw: Record<string, unknown>;
  try {
    raw = parsePyJson(el.textContent || "{}");
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || typeof raw.project_id !== "string" || typeof raw.api !== "string") return null;
  const boot: ReviewBoot = {
    project_id: raw.project_id,
    kind: str(raw.kind),
    kind_label: str(raw.kind_label),
    ref: strOrNull(raw.ref),
    order_id: strOrNull(raw.order_id),
    project_name: str(raw.project_name),
    api: sitePathOr(raw.api, "")!,
    order_api: sitePathOr(raw.order_api, null),
    project_url: sitePathOr(raw.project_url, `/project/${raw.project_id}`)!,
    order_url: sitePathOr(raw.order_url, null),
    report_keys: Array.isArray(raw.report_keys) ? raw.report_keys.filter((k): k is string => typeof k === "string") : [],
  };
  if (!boot.api) return null;
  const title = text(root.querySelector("title")).replace(/\s*·\s*Feasibility\.Earth admin$/, "");
  return {
    boot,
    title,
    kindLabel: text(root.querySelector("#rvKind")) || boot.kind_label,
    projectName: text(root.querySelector("#rvTitle")) || boot.project_name,
  };
}
