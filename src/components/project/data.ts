import { parsePyJson } from "@/lib/pyjson";
import type { HTMLElement } from "node-html-parser";

/**
 * The project as the backend renders it into its page (templates/project.html: window.PROJECT_DATA, from
 * present_project), and the admin-only extras the template renders beside it.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type AnalysisDoc = Record<string, any> & { _id?: string; type: string; status?: string; updated_at?: string; error?: string | null };
export type ProjectData = Record<string, any> & {
  _id: string;
  analysis?: AnalysisDoc[];
  report_status?: string;
  intro_report_md?: string;
  viewer_audience?: string;
  comparables_visible?: boolean;
  analyses_pending?: boolean;
  selected_carbon_study_id?: string;
};
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface ProjectExtras {
  methodsNotice: string;
  methodNotice: { text: string; lines: string[]; warn: boolean } | null;
  reviewUrl: string;
  /** The admin order panel is on the page (its stylesheet with it). */
  orderAdmin: boolean;
}

/** The JSON of `window.PROJECT_DATA = {...};` in the page's inline script, or null. */
export function readProjectData(root: HTMLElement): ProjectData | null {
  for (const s of root.querySelectorAll("script")) {
    const m = /window\.PROJECT_DATA\s*=\s*([\s\S]*?);\s*$/.exec(s.textContent.trim());
    if (m) {
      try {
        return parsePyJson(m[1]);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function readExtras(root: HTMLElement): ProjectExtras {
  const notice = root.querySelector("#methodNotice");
  return {
    methodsNotice: root.querySelector("#methodsNotice")?.textContent.trim() ?? "",
    methodNotice: notice
      ? {
          text: notice.querySelector("strong")?.textContent.trim() ?? "",
          lines: notice.querySelectorAll(".method-notice-line").map((l) => l.textContent.trim()),
          warn: notice.classList.contains("is-warn"),
        }
      : null,
    reviewUrl: root.querySelector("#heroReviewLink")?.getAttribute("href") ?? "",
    orderAdmin: !!root.querySelector('link[href*="order_admin.css"]'),
  };
}
