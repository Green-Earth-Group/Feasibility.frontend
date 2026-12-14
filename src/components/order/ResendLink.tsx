"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * "Send the link again" (static/js/order_complete.js): POST /api/order/{id}/resend asks for a new confirmation link
 * to the address on the order. The backend always answers 202 with the same words (at most 2 per order per day, 60
 * seconds apart); the button stays disabled for 60 seconds after each click. An answer without words is an error
 * here (the original showed its success sentence then).
 */
export const RESEND_WAIT_MS = 60_000;
export const RESEND_MESSAGES = {
  sending: "Sending…",
  network: "We could not reach the server. Check your connection and try again.",
  failed: "We could not ask for a new link. Try again in a minute.",
} as const;

export async function requestResend(publicId: string, fetcher: typeof fetch = fetch): Promise<string> {
  let response: Response;
  try {
    response = await fetcher(`/api/order/${encodeURIComponent(publicId)}/resend`, {
      method: "POST",
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    });
  } catch {
    return RESEND_MESSAGES.network;
  }
  try {
    const body: unknown = await response.json();
    const msg = body && typeof body === "object" ? (body as { msg?: unknown }).msg : undefined;
    if (typeof msg === "string" && msg) return msg;
  } catch {
    /* not JSON: an error below */
  }
  return RESEND_MESSAGES.failed;
}

/** The button and its status line's state, for the two pages that offer it (the markup differs). */
export function useResend(publicId: string) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  async function send() {
    if (busy) return;
    setBusy(true);
    setStatus(RESEND_MESSAGES.sending);
    setStatus(await requestResend(publicId));
    timer.current = setTimeout(() => setBusy(false), RESEND_WAIT_MS);
  }
  return { busy, status, send };
}

export function ResendButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button type="button" className="fe-btn fe-btn-outline" id="resendBtn" disabled={busy} onClick={onClick}>
      Send the link again
    </button>
  );
}

export function ResendStatus({ status }: { status: string }) {
  return (
    <p className="order-note" id="resendStatus" aria-live="polite">
      {status}
    </p>
  );
}

/**
 * The resend's box (div.order-actions#resendBox, the page's other actions first, then the button) and its status
 * line after it, as both templates have them.
 */
export function ResendBox({ publicId, children }: { publicId: string; children?: ReactNode }) {
  const { busy, status, send } = useResend(publicId);
  return (
    <>
      <div className="order-actions" id="resendBox" data-order={publicId}>
        {children}
        <ResendButton busy={busy} onClick={() => void send()} />
      </div>
      <ResendStatus status={status} />
    </>
  );
}
