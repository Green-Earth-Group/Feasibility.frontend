"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, postJson } from "@/lib/api/client";

/**
 * The emailed-link flow: a port of feasibility-earth-app/static/js/link.js. Opening the page changes nothing:
 * 1. the token (?t=) is read and the address at once becomes plain /link (the token stays in memory only);
 * 2. POST /api/auth/link/check {token} says what the link is (read-only, any number of times);
 * 3. one state is shown, and only a press on its button uses the link up: POST /api/auth/link/redeem, then the
 *    page the server names. An expired confirmation link can ask for a new one: POST /api/auth/link/renew.
 * It never presses a button by itself.
 */
export type LinkState =
  | "loading"
  | "confirm"
  | "signin"
  | "used"
  | "expired"
  | "renewed"
  | "staff"
  | "invalid"
  | "incomplete";

export interface LinkCheck {
  state?: "valid" | "used" | "expired" | "invalid" | string;
  purpose?: "order_confirm" | "signin" | string;
  email_masked?: string | null;
  ref?: string | null;
  signed_in_as_other?: boolean;
  continue_url?: string | null;
  renewable?: boolean;
}

/** States in which the link can still be used: the hero keeps its promise of "one click". */
const USABLE: LinkState[] = ["loading", "confirm", "signin", "renewed"];

export const LINK_MESSAGES = {
  failed: "Something went wrong. Please try again in a minute.",
  network: "Network error. Check your connection and try again.",
  networkOnCheck: "Network error. Check your connection, then open the link from the email again.",
  tooMany: "Too many attempts from this network. Wait a few minutes, then open the link from the email again.",
  renewed: "If that link can be renewed, we have emailed a new one.",
} as const;

export interface Heading {
  title: string;
  lede: string;
  ledeHidden: boolean;
  documentTitle: string;
}

export function headingFor(state: LinkState, purpose: string | undefined): Heading {
  if (!USABLE.includes(state)) {
    return { title: "Your emailed link.", lede: "", ledeHidden: true, documentTitle: "Your link · Feasibility.Earth" };
  }
  if (purpose === "signin") {
    return {
      title: "Sign in to Feasibility.Earth.",
      lede: "Your sign-in link. You do not need a password.",
      ledeHidden: false,
      documentTitle: "Sign in · Feasibility.Earth",
    };
  }
  return {
    title: "Confirm your email.",
    lede: "One click and you can follow your order. You do not need a password.",
    ledeHidden: false,
    documentTitle: "Confirm your email · Feasibility.Earth",
  };
}

/** Which state a check (or a 410 from redeem) leads to. */
export function stateFor(result: LinkCheck): LinkState {
  if (result.state === "valid" && result.purpose === "order_confirm") return "confirm";
  if (result.state === "valid" && result.purpose === "signin") return "signin";
  if (result.state === "used") return "used";
  if (result.state === "expired") return "expired";
  return "invalid";
}

export function useLinkFlow({ navigate = (url: string) => window.location.assign(url) } = {}) {
  const token = useRef("");
  const [state, setState] = useState<LinkState | null>(null);
  const [check, setCheck] = useState<LinkCheck>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [renewedMessage, setRenewedMessage] = useState("");

  const show = useCallback((result: LinkCheck) => {
    setCheck(result);
    setState(stateFor(result));
  }, []);

  useEffect(() => {
    token.current = new URLSearchParams(window.location.search).get("t") || "";
    if (window.location.search || window.location.hash) window.history.replaceState(null, "", "/link");
    if (!token.current) {
      setState("incomplete");
      return;
    }
    setState("loading");
    let cancelled = false;
    (async () => {
      try {
        const res = await postJson<LinkCheck>("/api/auth/link/check", { token: token.current });
        if (cancelled) return;
        if (!res.ok) {
          setState("invalid");
          if (res.status === 429) setError(LINK_MESSAGES.tooMany);
          return;
        }
        show(res.body);
      } catch {
        if (cancelled) return;
        setState("invalid");
        setError(LINK_MESSAGES.networkOnCheck);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [show]);

  const redeem = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await postJson<{ redirect?: string; email?: string; code?: string; state?: string; msg?: string }>(
        "/api/auth/link/redeem",
        { token: token.current },
      );
      if (res.ok && res.body.redirect) {
        if (res.body.email) {
          try {
            sessionStorage.setItem("fe_login_email", res.body.email);
          } catch {
            /* ignore */
          }
        }
        navigate(res.body.redirect);
        return;
      }
      if (res.status === 403 && res.body.code === "STAFF_PASSWORD_ONLY") setState("staff");
      else if (res.status === 410) {
        const gone = res.body.state || "invalid";
        show({ ...check, state: gone, signed_in_as_other: false, continue_url: null, renewable: gone === "expired" });
      } else setError(res.body.msg || LINK_MESSAGES.failed);
    } catch (err) {
      if (err instanceof ApiError) setError(LINK_MESSAGES.network);
      else throw err;
    }
    setBusy(false);
  }, [check, navigate, show]);

  const renew = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await postJson<{ msg?: string }>("/api/auth/link/renew", { token: token.current });
      if (res.ok) {
        setRenewedMessage(res.body.msg || LINK_MESSAGES.renewed);
        setState("renewed");
        setBusy(false);
        return;
      }
      setError(res.body.msg || LINK_MESSAGES.failed);
    } catch (err) {
      if (err instanceof ApiError) setError(LINK_MESSAGES.network);
      else throw err;
    }
    setBusy(false);
  }, []);

  return { state, check, error, busy, renewedMessage, redeem, renew };
}
