"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { cx } from "@/lib/cx";

/**
 * Cloudflare Turnstile, the spam check (the backend's pages: templates/order_intake.html, login.html). The same
 * widget box as the original (.cf-turnstile with its data attributes), rendered explicitly so React keeps the page:
 * the script loads once with the page's CSP nonce, then renders into the box. Turnstile adds the
 * cf-turnstile-response field inside it, which the form sends.
 */
export const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi | undefined> | null = null;

/** Loads the script once (a test can pass its own loader). */
export function loadTurnstile(nonce?: string): Promise<TurnstileApi | undefined> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = TURNSTILE_SCRIPT;
      script.async = true;
      if (nonce) script.nonce = nonce;
      script.onload = () => resolve(window.turnstile);
      script.onerror = () => {
        loading = null;
        resolve(undefined);
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

export interface TurnstileHandle {
  reset: () => void;
}

export interface TurnstileProps {
  siteKey: string;
  action: string;
  nonce?: string;
  className?: string;
  onToken: (token: string) => void;
  onExpired: () => void;
  onError: () => void;
  /** The script did not load (blocked, offline). */
  onMissing?: () => void;
  load?: typeof loadTurnstile;
}

export const Turnstile = forwardRef<TurnstileHandle, TurnstileProps>(function Turnstile(
  { siteKey, action, nonce, className, onToken, onExpired, onError, onMissing, load = loadTurnstile },
  ref,
) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const api = useRef<TurnstileApi | undefined>(undefined);
  const handlers = useRef({ onToken, onExpired, onError, onMissing });
  handlers.current = { onToken, onExpired, onError, onMissing };

  useImperativeHandle(ref, () => ({
    reset: () => {
      try {
        if (api.current && widget.current) api.current.reset(widget.current);
      } catch {
        /* the widget reloads itself */
      }
    },
  }));

  useEffect(() => {
    let gone = false;
    load(nonce).then((ts) => {
      if (gone || !box.current) return;
      if (!ts) {
        handlers.current.onMissing?.();
        return;
      }
      api.current = ts;
      widget.current = ts.render(box.current, {
        sitekey: siteKey,
        action,
        theme: "light",
        size: "flexible",
        callback: (t: string) => handlers.current.onToken(t),
        "expired-callback": () => handlers.current.onExpired(),
        "error-callback": () => handlers.current.onError(),
      });
    });
    return () => {
      gone = true;
      if (api.current && widget.current) {
        try {
          api.current.remove(widget.current);
        } catch {
          /* already gone */
        }
      }
      widget.current = null;
    };
  }, [siteKey, action, nonce, load]);

  return (
    <div
      ref={box}
      className={cx(className, "cf-turnstile")}
      data-sitekey={siteKey}
      data-action={action}
      data-theme="light"
      data-size="flexible"
      data-callback="feTurnstileDone"
      data-expired-callback="feTurnstileExpired"
      data-error-callback="feTurnstileError"
    />
  );
});
