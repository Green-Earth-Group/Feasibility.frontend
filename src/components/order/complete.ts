import { parse, type HTMLElement } from "node-html-parser";
import { attr, headerCta, supportAddress, text } from "@/lib/api/backendPage";

/**
 * Back from Stripe: templates/order_complete.html, GET /order/{public_id}/complete (src/api/order_pages.py
 * order_complete_page), read from the backend's own page (no backend change). The backend decides every state and
 * value; this app renders the same markup from them.
 */

export type CompleteState = "completed" | "open" | "generic";

export interface OrderCompleteView {
  state: CompleteState;
  cta: ReturnType<typeof headerCta>;
  support: string;
  eyebrow: string;
  title: string;
  /** The order's progress (completed, not the signed-in owner). */
  steps: string[];
  stepCurrent: number;
  signedInOwner: boolean;
  /** Whether a confirmation email goes out (the leads differ, and "Send the link again" is offered). */
  confirmationMail: boolean;
  /** The address the order is for (full or masked, as the backend decided). */
  email: string;
  ref: string;
  /** A $0 order: "Your order page will show its progress." */
  free: boolean;
  method: { label: string; when: string } | null;
  /** "What happens next" (.order-next), as the backend words it. */
  next: string[];
  /** The order's id: the owner's "Follow your order" link and the resend's endpoint. */
  publicId: string;
}

/** An element's text without its visually hidden parts ("Step 1: ", " (done)"). */
function visibleText(el: HTMLElement | null): string {
  if (!el) return "";
  const copy = parse(el.outerHTML);
  copy.querySelectorAll(".fe-visually-hidden").forEach((n) => n.remove());
  return text(copy);
}

export function readSteps(root: HTMLElement): { steps: string[]; current: number } {
  const items = root.querySelectorAll(".order-steps .order-step");
  const i = items.findIndex((li) => li.classList.contains("is-current"));
  return { steps: items.map((li) => visibleText(li.querySelector(".order-step-label"))), current: i >= 0 ? i + 1 : items.length + 1 };
}

function readMethod(root: HTMLElement): OrderCompleteView["method"] {
  const p = root.querySelector(".order-method-paid");
  if (!p) return null;
  const label = text(p.querySelector("strong"));
  const when = /\(([^)]*)\)\s*$/.exec(text(p))?.[1] ?? "";
  return { label, when };
}

export function readOrderComplete(root: HTMLElement): OrderCompleteView {
  const card = root.querySelector(".fe-main .fe-card[data-state]");
  const raw = attr(card, "data-state");
  const state: CompleteState = raw === "completed" || raw === "open" ? raw : "generic";
  const cta = headerCta(root);
  const signedInOwner = state === "completed" && !!card?.querySelector('a[href^="/account/orders/"]');
  const lead = text(card?.querySelector(".order-lead"));
  const resend = root.querySelector("#resendBox");
  const ownerLink = attr(card?.querySelector('a[href^="/account/orders/"]'), "href");
  const { steps, current } = readSteps(root);
  return {
    state,
    cta,
    support: supportAddress(root),
    eyebrow: text(root.querySelector(".fe-hero .fe-eyebrow")),
    title: text(root.querySelector("#pageTitle")),
    steps,
    stepCurrent: current,
    signedInOwner,
    confirmationMail:
      state === "completed"
        ? signedInOwner
          ? lead.includes("we sent a confirmation to")
          : !!resend
        : state === "generic" && lead.includes("we will email you"),
    email: text(card?.querySelector(".order-lead strong")),
    ref: text(card?.querySelector(".order-ref")) || (/^Order (\S+) received\.$/.exec(text(root.querySelector("#pageTitle")))?.[1] ?? ""),
    free: lead.includes("Your order page will show its progress."),
    method: readMethod(root),
    next: (card?.querySelectorAll(".order-next li") ?? []).map((li) => text(li)),
    publicId: attr(resend, "data-order") || ownerLink.replace(/^\/account\/orders\//, ""),
  };
}
