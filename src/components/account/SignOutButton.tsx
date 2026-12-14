"use client";

import { useState } from "react";
import { forgetKept } from "@/components/order/kept";
import { cx } from "@/lib/cx";

/**
 * "Sign out" (static/js/account.js): forgets every order answer kept in this browser (the next person at a shared
 * computer never finds them), signs out, and goes to the sign-in page with its signed-out note.
 */
export function SignOutButton({ className, fetcher = fetch }: { className?: string; fetcher?: typeof fetch }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={cx("order-link-button", className)}
      id="signOutBtn"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          forgetKept(window.localStorage, true);
        } catch {
          /* storage off: nothing kept */
        }
        try {
          await fetcher("/api/auth/logout", { method: "POST", credentials: "same-origin" });
        } catch {
          /* the sign-in page shows either way */
        }
        window.location.assign("/login?notice=signed_out");
      }}
    >
      Sign out
    </button>
  );
}
