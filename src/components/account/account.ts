import type { HTMLElement } from "node-html-parser";
import { attr, headerCta, supportAddress, text } from "@/lib/api/backendPage";

/** /account, read from the backend's page (templates/account.html; src/api/order_pages.py account_page). */
export interface AccountCard {
  projectName: string;
  meta: string;
  ref: string;
  stageTone: string;
  stageLabel: string;
  continueUrl: string;
  url: string;
}

export interface AccountView {
  email: string;
  cards: AccountCard[];
  isClient: boolean;
  support: string;
  cta: ReturnType<typeof headerCta>;
}

export function readAccount(root: HTMLElement): AccountView {
  const who = text(root.querySelector(".account-who"));
  const cards = root.querySelectorAll(".account-card").map((li) => {
    const chip = li.querySelector(".order-chip");
    const tone = (chip?.classList.value ?? []).find((c) => c.startsWith("is-"))?.slice(3) ?? "";
    const metaEl = li.querySelector(".account-card-meta");
    const ref = text(metaEl?.querySelector(".order-ref"));
    const meta = text(metaEl).replace(new RegExp(`\\s*·\\s*${ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
    const amber = li.querySelector(".account-card-actions a.fe-btn-amber");
    const view = li.querySelector(".account-card-actions a.fe-btn-outline");
    return {
      projectName: text(li.querySelector(".account-card-title")),
      meta,
      ref,
      stageTone: tone,
      stageLabel: text(chip),
      continueUrl: attr(amber, "href"),
      url: attr(view, "href"),
    };
  });
  return {
    email: /^Signed in as (\S+)/.exec(who)?.[1] ?? "",
    cards,
    isClient: !!root.querySelector('.account-footer-actions a[href="/dashboard"]'),
    support: supportAddress(root),
    cta: headerCta(root),
  };
}
